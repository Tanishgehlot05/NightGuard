import {AgentWorkflowRunner,OmegaRuntime,ToolRegistry,ProviderRegistry,agentStep,chatCompletionsModel,defineWorkflow,inputStep,outputStep,tool,toolStep} from '@future-agi/omega-core';
import {recoverableError,deadlineReached,DeadlineReached,type Cooldown} from './cooldown.js';
import {subscriptionFetch,model as subscriptionModel} from './subscription.js';
import {z} from 'zod';
import type {Journal} from './journal.js';
import {digest} from './repository.js';

export type Task={id:string;execute:()=>Promise<unknown>;enabled?:()=>boolean};
export async function coordinate(journal:Journal,tasks:Task[]){
  const r=journal.run;
  for(const [key,hash] of Object.entries(r.completed)){
    if(!Object.hasOwn(r.results,key)||digest(r.results[key])!==hash) throw Error('Operation checksum mismatch');
  }
  const tools=new ToolRegistry();
  const providers=new ProviderRegistry();
  const model=process.env.OMEGA_TIRION==='1' && (r.chain===r.id||r.historicalCase!==undefined)?subscriptionModel:undefined;
  const agents=model?[
    {id:'prioritizer',name:'Release planner',model,tools:[],instructions:'Choose which investigation should run first. Answer only stable or candidate. Favor stable if the change surface is large.'},
    {id:'reviewer',name:'Independent risk reviewer',model,tools:[],instructions:'From the counts of failures and warnings choose an escalation route. Answer only engineering, product, or quality. You do not approve a release.'}
  ]:[];
  let waiting:Cooldown|DeadlineReached|undefined;
  async function guarded<T>(call:()=>Promise<T>){
    if(waiting)throw waiting;
    if(deadlineReached(r)){waiting=new DeadlineReached();throw waiting;}
    try{return await call();}catch(error){waiting=waiting??recoverableError(error);throw waiting??error;}
  }
  if(model) providers.register(chatCompletionsModel({id:model,model,baseUrl:'https://tirion.invalid/v1',fetch:(url,init)=>guarded(()=>subscriptionFetch(url,init,r.id))}));
  const steps:Array<ReturnType<typeof inputStep>|ReturnType<typeof agentStep>|ReturnType<typeof toolStep>|ReturnType<typeof outputStep>>=[inputStep()];
  for(const task of tasks){
    const name=task.id.replaceAll('-','_');
    const advisor=model && (name==='plan'||name==='triage');
    if(advisor){
      const plan=name==='plan';
      steps.push(agentStep(`${name}_agent`,agents[plan?0:1],{input:plan?'Changed files: {{nodes.intelligence.content.count}}.':'Failures: {{nodes.diagnosis.content.errors}}, warnings: {{nodes.diagnosis.content.warnings}}.'}));
    }
    tools.register(tool({name,description:`Run NightGuard ${name} with the pinned shift inputs`,inputSchema:{type:'object'},execute:async(args):Promise<Record<string,string|number|boolean>>=>{
      if(task.enabled && !task.enabled()) return {applicable:false};
      await journal.operation(task.id,async()=>{
        const output=await guarded(task.execute);
        if(!advisor) return output;
        const choice=z.object({choice:z.string()}).parse(args).choice.trim().toLowerCase();
        const accepted=name==='plan'?z.enum(['stable','candidate']):z.enum(['engineering','quality','product']);
        return {...Object(output),choice:accepted.parse(choice)};
      });
      const result=r.results[task.id];
      if(name==='intelligence'||name==='diagnosis'){
        const {count,errors,warnings}=result as Record<string,number>;
        return name==='intelligence'?{count}:{errors,warnings};
      }
      return {task:name,checksum:r.completed[task.id]};
    }}));
    steps.push(toolStep(name,name,{arguments:advisor?{choice:`{{nodes.${name}_agent.content}}`}:{},failOnError:true}));
  }
  steps.push(outputStep('final'));
  const workflow=defineWorkflow({id:'nightguard',name:'Overnight release rehearsal',steps}).workflow;
  const runtime=new OmegaRuntime({tools,providers});
  const runner=new AgentWorkflowRunner({runtime,agents,onEvent:async event=>{
    if(event.kind!=='workflow.checkpointed' || !event.checkpoint || event.checkpoint.phase==='failed') return;
    r.checkpoint=event.checkpoint;
    await journal.save(`omega:${r.checkpoint.superstep}`,'CHECKPOINTED');
  }});
  const input={input:{shift:r.id}};
  const result=await guarded(()=>r.checkpoint?runner.resume(workflow,input,{checkpoint:r.checkpoint}):runner.run(workflow,input));
  if(waiting)throw waiting;
  if(result.status!=='succeeded') throw Error('Incomplete Omega workflow: '+result.status);
}
