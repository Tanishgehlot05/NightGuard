import {describe,it,expect} from 'vitest';
import {batchProbes,explorationCapacity,requiredBatches} from '../packages/exploration.js';
import {probe,referenceProbe,findingProbe,compare} from '../packages/discovery.js';
import {nightMarkdown} from '../packages/report.js';
import type {Run} from '../packages/journal.js';
describe('bounded recurring numerical exploration',()=>{
 const p=probe.parse({file:'src/math.mjs',name:'calculate',min:-5,max:7});
 it('uses nonoverlapping batches and does not wrap around',()=>{
  expect([0,1,2,3].map(i=>batchProbes([p],5,i).map(v=>[v.min,v.max]))).toEqual([[[-5,-1]],[[0,4]],[[5,7]],[]]);
  expect(explorationCapacity([p],5)).toBe(3);
 });
 it('is deterministic for checkpoint replay and preserves arguments',()=>{
  expect(batchProbes([p],5,1)).toEqual(batchProbes([p],5,1));
  expect(batchProbes([p],5,1)[0]?.name).toBe('calculate');
  expect(()=>batchProbes([p],5,-1)).toThrow();
 });
 it('requires enough distinct batches for a full six-hour window',()=>{
  expect(requiredBatches(6)).toBe(25);
  expect(explorationCapacity([probe.parse({...p,min:0,max:9999})],200)).toBe(50);
 });
});

it('reports only completed observed comparisons, and never claims a short run met the deadline',()=>{
 const create=(id:string,index:number,status:string,inputs:number):Run=>({id,explorationBatch:index,status,chain:'chain',created:'2026-12-23T00:00:00.000Z',end:Date.now()+3600000,events:[],results:{differential:{inputs,findings:[]}}} as unknown as Run);
 const report=nightMarkdown([create('first',0,'COMPLETED',200),create('blocked',1,'FAILED',100)],create('next',2,'COMPLETED',30));
 expect(report).toContain('actual comparisons: 230');
 expect(report).toContain('full duration not established');
 expect(report).toContain('FAILED');
});

import {issueBacklog} from '../packages/issue-backlog.js';
it('supports an independent reference adapter and maps evidence to a named probe',()=>{
 const p=probe.parse({file:'src/cases.js',name:'harmonicMean',referenceName:'expectedHarmonicMean',repairFiles:['src/harmonic_mean.js'],min:0,max:1});
 expect(referenceProbe(p).name).toBe('expectedHarmonicMean');
 expect(findingProbe(compare(p,[1,2],[1,0])[0])).toBe('harmonicMean');
});
it('reads public issue titles as data and matches configured test domains',async()=>{
 const f=async()=>Response.json([{number:1,title:'harmonicMean underflows',state:'open'},{number:2,title:'documentation',state:'open'},{number:3,title:'Pull request',state:'open',pull_request:{}}]);
 const result=await issueBacklog('example/repo',['harmonicMean'],f);
 expect(result.issues).toHaveLength(2);
 expect(result.issues[0]?.matchedProbes).toEqual(['harmonicMean']);
});
