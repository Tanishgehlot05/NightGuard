import postgres from 'postgres';
import {randomUUID} from 'node:crypto';
import {mkdir,rename,writeFile} from 'node:fs/promises';
import type {AgentWorkflowRunner} from '@future-agi/omega-core';
import type {Options,Operator} from './config.js';
import {digest} from './repository.js';

export type Checkpoint=Parameters<AgentWorkflowRunner['resume']>[2]['checkpoint'];
export interface Event {time:string;task:string;status:string;attempt:number;checkpoint?:string}
export interface Run {
  id:string; created:string; config:Options; status:string; events:Event[];
  results:Record<string,unknown>; report?:string; checkpoint?:Checkpoint;
  historicalCase?:number; explorationBatch?:number;
  wait?:{since:number;until:number;reason:'subscription'|'budget'|'network'};
  build?:string; policy:string; version:number; chain:string; end?:number; retry:number;
  completed:Record<string,string>; image?:string; started?:string;
  operations?:Record<string,{id:string;fingerprint:string;target?:string;artifact:string;checksum:string}>;
}
export function policyId(p:Operator){
  return digest([p.repository,p.probes,p.image,p.entry,p.editable,p.checks,p.attempts,p.parallel,...(p.history.length?[p.history]:[]),...(p.exploration?[p.exploration]:[]),...(p.issuesRepo?[p.issuesRepo]:[]),process.env.OMEGA_TIRION,process.env.NIGHTGUARD_REQUEST_LIMIT,...(process.env.NIGHTGUARD_GEMINI_FALLBACK==='1'?[process.env.NIGHTGUARD_GEMINI_FALLBACK,process.env.NIGHTGUARD_GEMINI_MODEL,process.env.NIGHTGUARD_GEMINI_REQUEST_LIMIT]:[]),process.env.TARGET_GITHUB,process.env.TARGET_SONAR_PROJECT,process.env.TARGET_SONAR_BRANCH]);
}
export function publicRun(run:Run){
  const {id,created,config,status,events,results,report,chain}=run;
  return {id,created,config,status,events,results,report,chain,historicalCase:run.historicalCase,explorationBatch:run.explorationBatch,wait:run.wait,operations:run.operations,build:run.build};
}
export const now=()=>new Date().toISOString();
export function fresh(config:Options,p:Operator,parent?:Run):Run {
  const id=randomUUID();
  return {id,created:now(),config,status:'PENDING',events:[],results:{},version:0,policy:policyId(p),chain:parent?.chain??id,end:parent?.end,retry:0,completed:{},image:parent?.image,build:parent?.build};
}
export async function database(){
  if(!process.env.PG_PASSWORD) throw Error('Set PG_PASSWORD');
  const sql=postgres({host:'127.0.0.1',port:55432,database:'guard',username:'guard',password:process.env.PG_PASSWORD,max:2,connect_timeout:5});
  await sql`create table if not exists shifts(id uuid primary key, state jsonb not null, due timestamptz, updated timestamptz default now())`;
  return sql;
}
export type DB=Awaited<ReturnType<typeof database>>;
// Bind serialized state as text: postgres.js otherwise JSON-encodes the string again.
export async function enqueue(sql:DB,r:Run){
  await sql`insert into shifts(id,state,due) values(${r.id},${JSON.stringify(r)}::text::jsonb,${r.config.start}) on conflict(id) do nothing`;
}
export async function file(id:string,name:string,value:string){
  const dir=`runs/${id}`;
  await mkdir(dir,{recursive:true,mode:0o700});
  const tmp=`${dir}/${name}.${randomUUID()}`;
  await writeFile(tmp,value,{mode:0o600});
  await rename(tmp,`${dir}/${name}`);
}
export async function project(r:Run){
  const json=(value:unknown)=>JSON.stringify(value,null,2)+'\n';
  await file(r.id,'events.jsonl',r.events.map(e=>JSON.stringify({run:r.id,...e})+'\n').join(''));
  await file(r.id,'checkpoints.json',json(r.events.filter(e=>e.status==='CHECKPOINTED')));
  await file(r.id,'recovery.json',json(r.events.filter(e=>['RECOVERED','RETRYING','SKIPPED'].includes(e.status))));
  await file(r.id,'summary.json',json(publicRun(r)));
  if(r.report) await file(r.id,'morning-report.md',r.report);
}
export class Journal {
  constructor(readonly db:DB,readonly run:Run){}
  private queue:Promise<void>=Promise.resolve();
  save(task:string,status:string,due:string|null=now(),next?:Run){
    this.queue=this.queue.then(()=>this.persist(task,status,due,next));
    return this.queue;
  }
  private async persist(task:string,status:string,due:string|null,next?:Run){
    const r=this.run;
    const attempt=r.events.filter(e=>e.task===task && e.status==='RUNNING').length+Number(status==='RUNNING');
    r.events.push({time:now(),task,status,attempt,checkpoint:r.checkpoint?.id});
    const revision=r.version++;
    await this.db.begin(async tx=>{
      const updated=await tx`update shifts set state=${JSON.stringify(r)}::text::jsonb,due=${due},updated=clock_timestamp() where id=${r.id} and (state->>'version')::int=${revision} returning id`;
      if(!updated.length) throw Error('Concurrent update');
      if(next) await tx`insert into shifts(id,state,due) values(${next.id},${JSON.stringify(next)}::text::jsonb,${next.config.start})`;
    });
    await project(r);
  }
  async operation(task:string,fn:()=>Promise<unknown>){
    const r=this.run;
    if(Object.hasOwn(r.completed,task)){
      if(digest(r.results[task])!==r.completed[task]) throw Error('Changed operation');
      await this.save(task,'SKIPPED');
      return;
    }
    await this.save(task,'RUNNING');
    process.send?.({task,id:r.id});
    try {
      const result=await fn();
      r.results[task]=JSON.parse(JSON.stringify(result));
      r.completed[task]=digest(r.results[task]);
      const intel=r.results.intelligence as {stable?:string;candidate?:string}|undefined;
      const target=task==='stable'?intel?.stable:intel?.candidate;
      const fingerprint=digest([r.policy,r.config,r.image,target,intel?.stable]);
      r.operations??={};
      r.operations[task]={id:digest([r.id,task,fingerprint]),fingerprint,target,artifact:`summary.json#/results/${task}`,checksum:r.completed[task]};
      await this.save(task,'COMPLETED');
    } catch(error){
      await this.save(task,'FAILED');
      throw error;
    }
  }
}
