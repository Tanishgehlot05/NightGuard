import type {Probe} from './discovery.js';

export const explorationInterval = 15 * 60_000;

// A batch has disjoint, deterministic integer ranges. Its index is durable.
export function batchProbes(probes:Probe[],size:number,index:number):Probe[]{
  if(!Number.isSafeInteger(index)||index<0||!Number.isSafeInteger(size)||size<1) throw Error('Invalid exploration batch');
  return probes.flatMap(probe=>{
    const min=probe.min+index*size;
    return min>probe.max?[]:[{...probe,min,max:Math.min(probe.max,min+size-1)}];
  });
}

export function explorationCapacity(probes:Probe[],size:number){
  return Math.max(0,...probes.map(p=>Math.ceil((p.max-p.min+1)/size)));
}

export function requiredBatches(hours:number){
  return Math.ceil(hours*3600000/explorationInterval)+1;
}

// Unexpected failures after a preserved valid baseline and an already-produced
// proposal may leave the batch unverified, but should not strand the whole window.
// No candidate from a failed verification is ever promoted.
export function verificationFailureCanContinue(run:import('./journal.js').Run,now=Date.now()){
  if(run.explorationBatch===undefined||run.end===undefined||run.end<=now||run.status!=='FAILED')return false;
  const last=run.events.findLast(e=>e.status==='FAILED'&&e.task!=='shift');
  const tests=run.results.stable as {tests?:boolean;findings?:unknown[]}|undefined;
  const plan=run.results.plan as {testsPreserved?:boolean}|undefined;
  return !!last?.task.match(/^verify-[1-3]$/)&&tests?.tests===true&&tests.findings?.length===0&&plan?.testsPreserved===true&&!!run.completed.intelligence;
}
