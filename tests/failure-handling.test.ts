import {describe,expect,it} from 'vitest';
import {attachedResult,testFailureEvidence} from '../packages/sandbox.js';
import {verificationFailureCanContinue} from '../packages/exploration.js';
import type {Run} from '../packages/journal.js';
const exited={Status:'exited',OOMKilled:false,Error:'',ExitCode:1};
describe('failed numeric proposals are evidence, not worker crashes',()=>{
  it('retains test output and nonzero code from a normally exited container',()=>{
    expect(attachedResult('',{code:1,stdout:'not ok 3 - zero-length array corner case\n# fail 1'},exited)).toEqual({output:'not ok 3 - zero-length array corner case\n# fail 1',code:1});
    expect(attachedResult('ok 1',undefined,{...exited,ExitCode:0})).toEqual({output:'ok 1',code:0});
  });
  it('retains the nested failed test contract and assertion diagnostics',()=>{
    expect(testFailureEvidence('    not ok 3 - zero-length array corner case\n      error: Missing expected exception\nnot ok 77 - standardDeviation',1)).toContain('zero-length array corner case');
    expect(testFailureEvidence('    not ok 3 - zero-length array corner case\n      error: Missing expected exception',1)).toContain('Missing expected exception');
  });
  it('never categorizes a timeout, OOM, daemon error, or mismatched exit as a test failure',()=>{
    expect(()=>attachedResult('',{code:'ETIMEDOUT'},exited)).toThrow();
    expect(()=>attachedResult('',{code:137,stdout:''},{...exited,ExitCode:137,OOMKilled:true})).toThrow();
    expect(()=>attachedResult('',{code:125,stdout:''},{...exited,Error:'daemon failure'})).toThrow();
    expect(()=>attachedResult('',{code:125,stdout:''},exited)).toThrow();
  });
  it('allows a new independent batch only for terminal verification failure after a valid baseline',()=>{
    const good={status:'FAILED',explorationBatch:1,end:2000,events:[{task:'verify-1',status:'FAILED'},{task:'shift',status:'FAILED'}],results:{stable:{tests:true,findings:[]},plan:{testsPreserved:true}},completed:{intelligence:'hash'}} as unknown as Run;
    expect(verificationFailureCanContinue(good,1000)).toBe(true);
    expect(verificationFailureCanContinue(good,2000)).toBe(false);
    expect(verificationFailureCanContinue({...good,explorationBatch:undefined},1000)).toBe(false);
    expect(verificationFailureCanContinue({...good,results:{...good.results,stable:{tests:false,findings:[]}}},1000)).toBe(false);
    expect(verificationFailureCanContinue({...good,events:[{task:'repair-1',status:'FAILED',attempt:1,time:'now'}]},1000)).toBe(false);
  });
});
