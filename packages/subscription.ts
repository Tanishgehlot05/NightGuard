import {unlink,mkdir,readFile,writeFile,readdir,mkdtemp} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {Cooldown,recoverableError} from './cooldown.js';
import {z} from 'zod';
import {exec} from './repository.js';

export const model='gpt-5.6-luna';
export const route=['--build-provider-profile','chatgpt','--build-base-model',model,'--reasoning-effort','medium'];
export const repairLimit=6;
const day=()=>new Date().toISOString().slice(0,10);
const folder=()=> 'runs/budget/'+day();
export const limit=()=>z.coerce.number().int().min(0).max(200).parse(process.env.NIGHTGUARD_REQUEST_LIMIT??0);
export async function balance(dir=folder()){
  const names=await readdir(dir).catch((e)=>{if(e.code==='ENOENT')return [];throw e;});
  const receipts=await Promise.all(names.filter((n:string)=>n.endsWith('.json')).map(async(n:string)=>JSON.parse(await readFile(dir+'/'+n,'utf8'))));
  const sum=(key:string)=>receipts.reduce((s:number,x)=>s+x[key],0);
  return {date:day(),model,limit:limit(),reserved:names.filter((n:string)=>n.endsWith('.slot')).length,requests:sum('requests'),input:sum('input'),output:sum('output'),cached:sum('cached')};
}
// Reserve before dispatch. Failed or interrupted calls cannot refund their own allowance.
export async function reserve(count:number,dir=folder()){
  await mkdir(dir,{recursive:true,mode:0o700});
  const {reserved,limit:max}=await balance(dir);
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
    if(result.provider!=='openai_codex'||result.effective_model!==model||result.exit_code!==0||receipt.requests>count||result.usage.pricing_status[0]?.billing!=='subscription')throw Error('Unexpected Tirion route or result');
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

// Omega's transport is supplied in-process. No API server or API credentials are needed.
export const subscriptionFetch:typeof fetch=async(_url,init)=>{
  const body=JSON.parse(String(init?.body));
  if(body.model!==model)throw Error('Unsupported model request');
  const prompt='Do not use tools. Return one unquoted word as requested.\n'+JSON.stringify(body.messages);
  const record=await reserve(1);
  const cwd=await mkdtemp('artifacts/omega-');
  const {stdout}=await exec('tirion',[...route,'--ephemeral','--no-subagents','--no-memory-auto-save','--access','manual','--prompt-permission-mode','fail-on-ask','--max-model-requests','1','--timeout','60','--format','result-json','--prompt',prompt],{cwd,timeout:75000,env:{PATH:process.env.PATH,HOME:process.env.HOME}}).catch(record.failed);
  const answer=await record(stdout);
  if(answer.tools.calls!==0)throw Error('Unexpected advisory tool use');
  const usage=answer.usage.turn;
  const completion={id:answer.session_id,object:'chat.completion',created:Math.floor(Date.now()/1000),model,choices:[{index:0,message:{role:'assistant',content:answer.final_text},finish_reason:'stop'}],usage:{prompt_tokens:usage.input_tokens,completion_tokens:usage.output_tokens,total_tokens:usage.input_tokens+usage.output_tokens}};
  if(!body.stream)return Response.json(completion);
  const chunk={...completion,object:'chat.completion.chunk',choices:[{index:0,delta:completion.choices[0].message,finish_reason:'stop'}]};
  return new Response('data: '+JSON.stringify(chunk)+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
};
