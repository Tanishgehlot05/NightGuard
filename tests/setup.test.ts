import {it,expect,vi} from 'vitest';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {compare,probe} from '../packages/discovery.js';
import {balance,reserve,model} from '../packages/subscription.js';
it('bounds discovery and preserves the first divergence',()=>{
 const p=probe.parse({file:'src/a.js',name:'price',min:4,max:5});
 expect(compare(p,[4,5],[4,6])[0].evidence).toContain('"args":[5]');
 expect(compare(p,[4,5],[4,5])).toEqual([]);
 expect(()=>compare(p,[],[])).toThrow();
 expect(probe.safeParse({...p,file:'../a.js'}).success).toBe(false);
 expect(probe.safeParse({...p,max:20000}).success).toBe(false);
});
it('charges abandoned reservations and records only actual usage',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ng-test-'));
 vi.stubEnv('NIGHTGUARD_REQUEST_LIMIT','3');
 try{
   const record=await reserve(1,dir);
   await record(JSON.stringify({effective_model:model,model_steps:1,provider:'openai_codex',exit_code:0,usage:{turn:{input_tokens:5,output_tokens:1},pricing_status:[{billing:'subscription'}]}}));
   await reserve(2,dir);
   await expect(reserve(1,dir)).rejects.toThrow('budget');
   expect(await balance(dir)).toMatchObject({requests:1,reserved:3,input:5,output:1});
 }finally{vi.unstubAllEnvs();await rm(dir,{recursive:true});}
});
it('releases a confirmed zero-work quota refusal without charging another repair',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ng-zero-'));
 vi.stubEnv('NIGHTGUARD_REQUEST_LIMIT','6');
 try{
  const call=await reserve(6,dir);
  await expect(call.failed({stdout:JSON.stringify({exit_code:1,error:'usage_limit_reached',model_steps:0,usage:{turn:{input_tokens:0,output_tokens:0}}})})).rejects.toThrow('subscription');
  expect((await balance(dir)).reserved).toBe(0);
 }finally{vi.unstubAllEnvs();await rm(dir,{recursive:true});}
});

import {configuredRoutes,usableRoutes,canFallback} from '../packages/subscription.js';
import {Cooldown} from '../packages/cooldown.js';
it('uses GPT first, temporarily switches on quota and returns to GPT after reset',()=>{
 vi.stubEnv('NIGHTGUARD_REQUEST_LIMIT','24');vi.stubEnv('NIGHTGUARD_GEMINI_FALLBACK','1');vi.stubEnv('NIGHTGUARD_GEMINI_REQUEST_LIMIT','12');
 try{
  const routes=configuredRoutes();expect(routes.map(x=>x.id)).toEqual(['gpt','gemini']);
  expect(usableRoutes(routes,{gpt:1000},500).map(x=>x.id)).toEqual(['gemini']);
  expect(usableRoutes(routes,{gpt:1000},1000).map(x=>x.id)).toEqual(['gpt','gemini']);
  expect(canFallback(new Cooldown('subscription',1000))).toBe(true);
  expect(canFallback(new Cooldown('network',1000))).toBe(false);
  expect(canFallback(new Error('safety restriction'))).toBe(false);
 }finally{vi.unstubAllEnvs();}
});
