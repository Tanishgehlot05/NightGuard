import {Cooldown,hold,resumeClock,uncertainRepair,deadlineReached,nextRetry,networkAvailable,DeadlineReached} from '../../packages/cooldown.js';
import {setTimeout as pause} from 'node:timers/promises';
import {database,enqueue,fresh,Journal,now,policyId,type Run} from '../../packages/journal.js';
import {defaults,settings,validate} from '../../packages/config.js';
import {authorize} from '../../packages/repository.js';
import {workflow} from '../../packages/workflow.js';
import {cleanup} from '../../packages/sandbox.js';
import {html,nightMarkdown} from '../../packages/report.js';
import {modelUsageReport} from '../../packages/subscription.js';
import {buildId} from '../../packages/build.js';
import {file} from '../../packages/journal.js';
import {statfs} from 'node:fs/promises';
import {batchProbes,explorationCapacity,explorationInterval,requiredBatches,verificationFailureCanContinue} from '../../packages/exploration.js';

// Keep the operator’s umask. Private artifacts use explicit file modes.
const build=await buildId();
const policy=settings();
const root=await authorize(policy);
const db=await database();
function historyRun(index:number,parent?:Run){
  const item=policy.history[index];
  if(!item)return;
  const config={...defaults(policy),stable:item.stable,candidate:item.candidate,hours:0,start:now()};
  const run=fresh(validate(config,policy),policy,parent);
  run.historicalCase=index;
  return run;
}
async function updateNight(r:Run,journal:Journal,nextDue?:string){
  if(r.explorationBatch===undefined)return;
  try{
    const previous=await db`select state from shifts where state->>'chain'=${r.chain} and state->>'id'<>${r.id}`;
    const earlier=previous.map(row=>row.state as Run);
    await file(r.chain,'night-report.md',nightMarkdown(earlier,r,nextDue)+await modelUsageReport([...earlier.map(run=>run.id),r.id]));
  }catch{await journal.save('night-report','ESCALATED',null);}
}
async function expire(r:Run,journal:Journal){
  r.status='WINDOW_ENDED';
  await journal.save('shift','DEADLINE_REACHED',null);
  await updateNight(r,journal);
}
async function execute(r:Run){
  const journal=new Journal(db,r);
  if((r.build && r.build!==build) || await buildId()!==build){
    r.status='ESCALATED';
    await journal.save('build-mismatch','ESCALATED',null);
    return;
  }
  r.build=build;
  const interrupted=r.status==='RUNNING'||!!r.wait;
  r.started??=now();
  r.end??=Date.parse(r.started)+r.config.hours*3600000;
  if(deadlineReached(r)){await expire(r,journal);return;}
  if(r.wait?.reason==='network'&&!await networkAvailable()){
    hold(r,new Cooldown('network',Date.now()+60000));
    if(deadlineReached(r)){await expire(r,journal);return;}
    const due=new Date(r.wait!.until).toISOString();
    await journal.save('network','NETWORK_WAIT',due);
    return;
  }
  resumeClock(r);
  r.status='RUNNING';
  await journal.save('shift',interrupted?'RECOVERED':'RUNNING');
  try{
    if(policyId(policy)!==r.policy) throw Error('Policy changed');
    validate(r.config,policy);
    await workflow(journal,policy,root);
    await cleanup(r.id);
    await file(r.id,'report.html',html(r.report!));
    r.status='COMPLETED';
    // Legacy monitoring stays deterministic; exploration retains conditional repair eligibility.
    const start=new Date(Math.min(r.end,Date.now()+explorationInterval)).toISOString();
    let next:Run|undefined;
    if(r.historicalCase!==undefined) next=historyRun(r.historicalCase+1,r);
    else if(r.end>Date.now()){
      if(r.explorationBatch===undefined) next=fresh({...r.config,attempts:0,start},policy,r);
      else if(policy.exploration && batchProbes(policy.probes,policy.exploration.batchSize,r.explorationBatch+1).length){
        const intel=r.results.intelligence as {stable:string;candidate:string};
        const verified=Object.entries(r.results).filter(([key,value])=>key.startsWith('verify-')&&(value as {status?:string}).status==='VERIFIED').at(-1)?.[1] as {sha?:string}|undefined;
        next=fresh({...r.config,stable:intel.stable,candidate:verified?.sha??intel.candidate,start},policy,r);
        next.explorationBatch=r.explorationBatch+1;
      }else await journal.save('exploration-exhausted','ESCALATED',null);
    }
    await journal.save('shift','COMPLETED',null,next);
    await updateNight(r,journal,next?.config.start);
  }catch(error){
    const clean=await cleanup(r.id).then(()=>true,()=>false);
    if(error instanceof DeadlineReached||deadlineReached(r)){await expire(r,journal);return;}
    if(error instanceof Cooldown){
      hold(r,error);
      const due=new Date(r.wait!.until).toISOString();
      const pending=r.events.findLast(e=>e.task.startsWith('repair-')&&e.status==='RUNNING'&&!r.completed[e.task]);
      await journal.save(pending?.task??error.reason,error.reason==='network'?'NETWORK_STOP':'QUOTA_STOP',due);
      console.log(JSON.stringify({id:r.id,status:r.status,reason:error.reason,due}));
      return;
    }
    const uncertain=uncertainRepair(r);
    r.status=uncertain?'ESCALATED':++r.retry<=2?'RETRYING':'FAILED';
    let next:Run|undefined;
    if(!uncertain&&clean&&verificationFailureCanContinue(r)&&policy.exploration&&batchProbes(policy.probes,policy.exploration.batchSize,r.explorationBatch!+1).length){
      const disk=await statfs('/');
      if(disk.bavail*disk.bsize>=800000000){
        const intel=r.results.intelligence as {stable:string;candidate:string};
        const start=new Date(Math.min(r.end!,Date.now()+explorationInterval)).toISOString();
        next=fresh({...r.config,stable:intel.stable,candidate:intel.candidate,start},policy,r);next.explorationBatch=r.explorationBatch!+1;
      }
    }
    if(r.status==='FAILED'||r.status==='ESCALATED'){
      const stage=r.events.findLast(e=>e.status==='FAILED'&&e.task!=='shift')?.task??'workflow';
      r.report=['# NightGuard · INCOMPLETE VERIFICATION',`Run ${r.id} · ${r.created}`,`Status: ${r.status}; last failed stage: ${stage}.`, 'No failed or unverified proposal was promoted.',next?'Next independent exploration batch scheduled; previous candidate retained.':'No further batch scheduled; full duration not established.','See summary.json and events.jsonl for actual partial evidence.'].join('\n');
      await file(r.id,'report.html',html(r.report));
    }
    await journal.save('shift',r.status,r.status==='RETRYING'?new Date(nextRetry(r,Date.now()+30000*r.retry)).toISOString():null,next);
    if(r.status==='FAILED'||r.status==='ESCALATED')await updateNight(r,journal,next?.config.start);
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
    const history=process.argv.includes('--history');
    const night=process.argv.includes('--night');
    const explore=process.argv.includes('--explore');
    if(explore&&(history||!policy.exploration||policy.history.length||!policy.checks.includes('differential')||(!night&&policy.hours!==0)))throw Error('Exploration requires an approved differential policy and no historical backlog; use --night for recurring operation');
    if(explore&&night&&explorationCapacity(policy.probes,policy.exploration!.batchSize)<requiredBatches(6))throw Error('Insufficient distinct approved inputs for the monitoring window');
    if(night&&policy.history.length)throw Error('Use --history for a historical backlog or omit both flags for one case');
    const config=defaults(policy);
    if(night)config.hours=6;
    const run=history?historyRun(0):fresh(validate(config,policy),policy);
    if(!run)throw Error('No historical cases configured');
    if(explore) run.explorationBatch=0;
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
