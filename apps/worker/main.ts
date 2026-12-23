import {Cooldown,hold,resumeClock,uncertainRepair} from '../../packages/cooldown.js';
import {setTimeout as pause} from 'node:timers/promises';
import {database,enqueue,fresh,Journal,now,policyId,type Run} from '../../packages/journal.js';
import {defaults,settings,validate} from '../../packages/config.js';
import {authorize} from '../../packages/repository.js';
import {workflow} from '../../packages/workflow.js';
import {cleanup} from '../../packages/sandbox.js';
import {html} from '../../packages/report.js';
import {buildId} from '../../packages/build.js';
import {file} from '../../packages/journal.js';

// Keep the operator’s umask. Private artifacts use explicit file modes.
const build=await buildId();
const policy=settings();
const root=await authorize(policy);
const db=await database();
async function execute(r:Run){
  const journal=new Journal(db,r);
  if((r.build && r.build!==build) || await buildId()!==build){
    r.status='ESCALATED';
    await journal.save('build-mismatch','ESCALATED',null);
    return;
  }
  r.build=build;
  const interrupted=r.status==='RUNNING'||!!r.wait;
  resumeClock(r);
  r.started??=now();
  r.end??=Date.parse(r.started)+r.config.hours*3600000;
  r.status='RUNNING';
  await journal.save('shift',interrupted?'RECOVERED':'RUNNING');
  try{
    if(policyId(policy)!==r.policy) throw Error('Policy changed');
    validate(r.config,policy);
    await workflow(journal,policy,root);
    await cleanup(r.id);
    await file(r.id,'report.html',html(r.report!));
    r.status='COMPLETED';
    // Each monitoring sample is a separate pinned rehearsal; never repeat model repairs on a timer.
    const start=new Date(Math.min(r.end,Date.now()+15*60000)).toISOString();
    const next=r.end>Date.now()?fresh({...r.config,attempts:0,start},policy,r):undefined;
    await journal.save('shift','COMPLETED',null,next);
  }catch(error){
    await cleanup(r.id).catch(()=>undefined);
    if(error instanceof Cooldown){
      hold(r,error);
      const due=new Date(error.until).toISOString();
      const pending=r.events.findLast(e=>e.task.startsWith('repair-')&&e.status==='RUNNING'&&!r.completed[e.task]);
      await journal.save(pending?.task??'subscription','QUOTA_STOP',due);
      console.log(JSON.stringify({id:r.id,status:r.status,reason:error.reason,due}));
      return;
    }
    const uncertain=uncertainRepair(r);
    r.status=uncertain?'ESCALATED':++r.retry<=2?'RETRYING':'FAILED';
    await journal.save('shift',r.status,r.status==='RETRYING'?new Date(Date.now()+30000*r.retry).toISOString():null);
  }
  console.log(JSON.stringify({id:r.id,status:r.status,time:now()}));
}
async function tick(id?:string){
  return db.begin(async tx=>{
    const [lock]=await tx`select pg_try_advisory_xact_lock(72645601) as acquired`;
    if(!lock.acquired) return false;
    const [row]=id?await tx`select state from shifts where id=${id} and due<=now()`:
      await tx`select state from shifts where due<=now() order by due limit 1`;
    if(!row) return false;
    const run:Run=row.state;
    if(uncertainRepair(run)){
      run.status='ESCALATED';
      await new Journal(db,run).save('uncertain-worker','ESCALATED',null);
      return true;
    }
    await execute(run);
    return true;
  });
}
try{
  const [command,id]=process.argv.slice(2);
  if(command==='start'){
    const config=defaults(policy);
    if(process.argv.includes('--night')) config.hours=6;
    const run=fresh(validate(config,policy),policy);
    await enqueue(db,run);
    console.log(JSON.stringify({id:run.id,status:'PENDING'}));
  }else if(command==='once' && id){
    if(!await tick(id)) throw Error('Run not due or worker busy');
  }else{
    let stop=false;
    process.once('SIGTERM',()=>{stop=true;});
    process.once('SIGINT',()=>{stop=true;});
    while(!stop){
      if(!await tick()) await pause(2000);
    }
  }
}finally{await db.end();}
