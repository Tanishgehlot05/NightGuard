import {unlink,mkdir,readFile,writeFile,readdir,mkdtemp,appendFile,rename} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {Cooldown,recoverableError} from './cooldown.js';
import {z} from 'zod';
import {exec} from './repository.js';

export const model='gpt-5.6-luna';
export const route=['--build-provider-profile','chatgpt','--build-base-model',model,'--reasoning-effort','medium'];
export const repairLimit=6;
const day=()=>new Date().toISOString().slice(0,10);
export type ProviderRoute={id:'gpt'|'gemini';provider:string;model:string;flags:string[];limit:number};
export const limit=()=>z.coerce.number().int().min(0).max(200).parse(process.env.NIGHTGUARD_REQUEST_LIMIT??0);
export const primaryRoute=():ProviderRoute=>({id:'gpt',provider:'openai_codex',model,flags:route,limit:limit()});
export function configuredRoutes():ProviderRoute[]{
  const routes=[primaryRoute()];
  if(process.env.NIGHTGUARD_GEMINI_FALLBACK==='1'){
    const gemini=z.enum(['gemini-3.8-flash','gemini-3.5-flash-lite']).parse(process.env.NIGHTGUARD_GEMINI_MODEL??'gemini-3.8-flash');
    const cap=z.coerce.number().int().min(0).max(100).parse(process.env.NIGHTGUARD_GEMINI_REQUEST_LIMIT??0);
    routes.push({id:'gemini',provider:'google',model:gemini,flags:['--build-provider-profile','google','--build-base-model',gemini],limit:cap});
  }
  return routes;
}
const folder=(selected:ProviderRoute=primaryRoute())=>'runs/budget/'+(selected.id==='gemini'?'gemini/':'')+day();
export async function balance(dir=folder(),selected=primaryRoute()){
  const names=await readdir(dir).catch((e)=>{if(e.code==='ENOENT')return [];throw e;});
  const receipts=await Promise.all(names.filter((n:string)=>n.endsWith('.json')).map(async(n:string)=>JSON.parse(await readFile(dir+'/'+n,'utf8'))));
  const sum=(key:string)=>receipts.reduce((s:number,x)=>s+x[key],0);
  return {date:day(),model:selected.model,limit:selected.limit,reserved:names.filter((n:string)=>n.endsWith('.slot')).length,requests:sum('requests'),input:sum('input'),output:sum('output'),cached:sum('cached')};
}
// Reserve before dispatch. Failed or interrupted calls cannot refund their own allowance.
export async function reserve(count:number,dir=folder(),selected=primaryRoute()){
  await mkdir(dir,{recursive:true,mode:0o700});
  const {reserved,limit:max}=await balance(dir,selected);
  if(count>max)throw Error('Configured request budget is below one invocation');
  if(reserved+count>max)throw new Cooldown('budget',Date.parse(day()+'T00:00:00Z')+86400000+15000);
  const id=randomUUID();
  for(let i=0;i<count;i++)await writeFile(dir+'/'+(reserved+i)+'.slot',id,{flag:'wx',mode:0o600});
  const record=async(raw:string)=>{
    const result=JSON.parse(raw);
    if(result.exit_code!==0){
      const wait=recoverableError({stdout:raw});
      if(wait){
        // Only return slots when Tirion confirms no model work happened.
        if(result.model_steps===0 && result.usage?.turn?.input_tokens===0 && result.usage?.turn?.output_tokens===0){
          for(let i=count-1;i>=0;i--){
            const slot=dir+'/'+(reserved+i)+'.slot';
            if(await readFile(slot,'utf8')===id)await unlink(slot);
          }
        }
        throw wait;
      }
    }
    const usage=result.usage.turn;
    const number=z.number().int().nonnegative();
    const receipt={time:new Date().toISOString(),model:result.effective_model,requests:number.parse(result.model_steps),input:number.parse(usage.input_tokens),output:number.parse(usage.output_tokens),cached:number.parse(usage.cached_input_tokens??0)};
    await writeFile(dir+'/'+id+'.json',JSON.stringify(receipt),{flag:'wx',mode:0o600});
    if(result.provider!==selected.provider||result.effective_model!==selected.model||result.exit_code!==0||receipt.requests>count||(selected.id==='gpt'&&result.usage.pricing_status[0]?.billing!=='subscription'))throw Error('Unexpected Tirion route or result');
    return result;
  };
  return Object.assign(record,{failed:async(error:unknown):Promise<never>=>{
    const wait=recoverableError(error);
    if(wait && error && typeof error==='object' && 'stdout' in error){
      try{
        const response=JSON.parse(String(error.stdout));
        if(response.exit_code!==0)await record(String(error.stdout));
      }catch(e){if(e instanceof Cooldown)throw e;}
    }
    throw wait??error;
  }});
}

// Provider cooldowns survive worker restart. Only usage limits allow a switch.
type Holds=Partial<Record<ProviderRoute['id'],number>>;
export function usableRoutes(routes:ProviderRoute[],holds:Holds,now=Date.now()){
  return routes.filter(r=>(holds[r.id]??0)<=now);
}
export function canFallback(error:unknown){
  return error instanceof Cooldown&&['subscription','budget'].includes(error.reason);
}
const holdsFile='runs/budget/provider-cooldowns.json';
async function readHolds():Promise<Holds>{
  const raw=await readFile(holdsFile,'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e;});
  return z.object({gpt:z.number().nonnegative().optional(),gemini:z.number().nonnegative().optional()}).strict().parse(JSON.parse(raw));
}
async function saveHolds(holds:Holds){
  await mkdir('runs/budget',{recursive:true,mode:0o700});
  const tmp=holdsFile+'.'+randomUUID();
  await writeFile(tmp,JSON.stringify(holds),{mode:0o600});await rename(tmp,holdsFile);
}
async function modelEvent(runId:string|undefined,event:Record<string,unknown>){
  if(!runId)return;
  if(!/^[a-f0-9-]{36}$/.test(runId))throw Error('Invalid run ID');
  await mkdir('runs/'+runId,{recursive:true,mode:0o700});
  await appendFile('runs/'+runId+'/model-usage.jsonl',JSON.stringify({time:new Date().toISOString(),...event})+'\n',{mode:0o600});
}
export async function canReserveRepair(count:number){
  for(const selected of configuredRoutes()){
    const b=await balance(folder(selected),selected);
    if(b.limit-b.reserved>=count)return true;
  }
  return false;
}
export async function routedTirion(count:number,invoke:(flags:string[])=>Promise<{stdout:string}>,runId?:string){
  const routes=configuredRoutes();
  // Keep single-provider behavior unchanged unless fallback was explicitly enabled.
  const holds=routes.length>1?await readHolds():{};
  let last:Cooldown|undefined;
  for(const selected of usableRoutes(routes,holds)){
    if(selected.limit<count){
      last=new Cooldown('budget',Date.parse(day()+'T00:00:00Z')+86400000+15000);
      if(routes.length===1)throw Error('Configured request budget is below one invocation');
      continue;
    }
    try{
      const record=await reserve(count,folder(selected),selected);
      await modelEvent(runId,{event:'MODEL_SELECTED',provider:selected.id,model:selected.model});
      const response=await invoke(selected.flags).catch(record.failed);
      const result=await record(response.stdout);
      const usage=result.usage.turn;
      await modelEvent(runId,{event:'MODEL_COMPLETED',provider:selected.id,model:selected.model,requests:result.model_steps,input:usage.input_tokens,output:usage.output_tokens});
      return result;
    }catch(error){
      // Do not fall back on policy, auth, unknown execution failures or connectivity loss.
      if(!canFallback(error)||routes.length===1)throw error;
      last=error as Cooldown;holds[selected.id]=last.until;
      await saveHolds(holds);
      await modelEvent(runId,{event:'PROVIDER_LIMIT',provider:selected.id,model:selected.model,reason:last.reason,until:last.until});
    }
  }
  const until=Math.min(...routes.map(r=>holds[r.id]??last?.until??Date.now()+60000));
  throw new Cooldown(last?.reason==='budget'?'budget':'subscription',Math.max(Date.now()+1000,until));
}
export async function modelUsageReport(ids:string[]){
  const events=(await Promise.all(ids.map(async id=>{
    const raw=await readFile('runs/'+id+'/model-usage.jsonl','utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});
    return raw.trim()?raw.trim().split('\n').map(line=>JSON.parse(line)):[];
  }))).flat();
  const entries=events.map(e=>`- ${e.time} · ${e.event} · ${e.provider}/${e.model}${e.requests!==undefined?` · ${e.requests} requests, ${e.input} input / ${e.output} output tokens`:''}${e.until?` · retry after ${new Date(e.until).toISOString()}`:''}`);
  return ['','## Model routing and usage',...(entries.length?entries:['- No recorded model requests.']),''].join('\n');
}

// Omega's transport is supplied in-process. No API server credentials are embedded.
export const subscriptionFetch=async(_url:Parameters<typeof fetch>[0],init?:RequestInit,runId?:string):Promise<Response>=>{
  const body=JSON.parse(String(init?.body));
  if(body.model!==model)throw Error('Unsupported model request');
  const prompt='Do not use tools. Return one unquoted word as requested.\n'+JSON.stringify(body.messages);
  const cwd=await mkdtemp('artifacts/omega-');
  const answer=await routedTirion(1,flags=>exec('tirion',[...flags,'--ephemeral','--no-subagents','--no-memory-auto-save','--access','manual','--prompt-permission-mode','fail-on-ask','--max-model-requests','1','--timeout','60','--format','result-json','--prompt',prompt],{cwd,timeout:75000,env:{PATH:process.env.PATH,HOME:process.env.HOME}}),runId);
  if(answer.tools.calls!==0)throw Error('Unexpected advisory tool use');
  const usage=answer.usage.turn;
  const completion={id:answer.session_id,object:'chat.completion',created:Math.floor(Date.now()/1000),model,choices:[{index:0,message:{role:'assistant',content:answer.final_text},finish_reason:'stop'}],usage:{prompt_tokens:usage.input_tokens,completion_tokens:usage.output_tokens,total_tokens:usage.input_tokens+usage.output_tokens}};
  if(!body.stream)return Response.json(completion);
  const chunk={...completion,object:'chat.completion.chunk',choices:[{index:0,delta:completion.choices[0].message,finish_reason:'stop'}]};
  return new Response('data: '+JSON.stringify(chunk)+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
};
