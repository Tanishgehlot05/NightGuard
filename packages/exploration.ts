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
