import {it,expect,vi,afterEach} from 'vitest';
import {Cooldown,quotaError,hold,resumeClock,uncertainRepair} from '../packages/cooldown.js';
import {fresh,Journal,type DB} from '../packages/journal.js';
import {operator,defaults} from '../packages/config.js';
import {coordinate} from '../packages/omega.js';
import {route,subscriptionFetch} from '../packages/subscription.js';
vi.mock('../packages/subscription.js',async importOriginal=>({...await importOriginal<typeof import('../packages/subscription.js')>(),subscriptionFetch:vi.fn()}));
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks();});
const p=operator.parse({repository:'fixture',stable:'main',candidate:'next',image:'node',entry:'server.mjs',editable:[],hours:6,checks:['unit'],parallel:1});
function journal(run=fresh(defaults(p),p)){
 const j=new Journal({} as DB,run);
 vi.spyOn(j,'save').mockImplementation(async(task,status)=>{run.events.push({task,status,time:new Date().toISOString(),attempt:1});});
 return j;
}
it('uses medium and parses provider times without treating arbitrary failures as quota',()=>{
 expect(route.slice(-2)).toEqual(['--reasoning-effort','medium']);
 expect(quotaError({stderr:'Usage limit reached, try again in 2 hours 15 minutes'},0)?.until).toBe(8115000);
 expect(quotaError({stdout:'{"error":{"code":"usage_limit_reached","resets_at":1800000000}}'},1799999900000)?.until).toBe(1800000015000);
 expect(quotaError({stderr:'HTTP 429 retry-after: 120'},0)?.until).toBe(135000);
 expect(quotaError({stderr:'rate_limit_exceeded'},0)?.until).toBe(900000);
 expect(quotaError({stderr:'Authentication failed'})).toBeUndefined();
});
it('resumes an interrupted repair at its checkpoint without repeating prior work',async()=>{
 vi.stubEnv('OMEGA_TIRION','0');
 const j=journal(), r=j.run;
 const before=vi.fn(async()=>({count:1}));
 const repair=vi.fn().mockRejectedValueOnce(new Cooldown('subscription',10000)).mockResolvedValue({status:'PROPOSED'});
 const tasks=[{id:'intelligence',execute:before},{id:'repair-1',execute:repair}];
 await expect(coordinate(j,tasks)).rejects.toBeInstanceOf(Cooldown);
 expect(uncertainRepair(r)).toBe(true);
 r.end=20000;
 hold(r,new Cooldown('subscription',10000),1000);
 await j.save('repair-1','QUOTA_STOP');
 const copy=journal(structuredClone(r));
 expect(uncertainRepair(copy.run)).toBe(false);
 resumeClock(copy.run,10000);
 expect(copy.run.end).toBe(29000);
 await coordinate(copy,tasks);
 expect(before).toHaveBeenCalledTimes(1);
 expect(repair).toHaveBeenCalledTimes(2);
 expect(copy.run.results['repair-1']).toEqual({status:'PROPOSED'});
});
it('restores a real Omega agent step after a simulated subscription rejection',async()=>{
 vi.stubEnv('OMEGA_TIRION','1');
 const j=journal(),first=vi.fn(async()=>({count:1}));
 const tasks=[{id:'intelligence',execute:first},{id:'plan',execute:async()=>({})}];
 const fetch=vi.mocked(subscriptionFetch);
 fetch.mockRejectedValueOnce({stderr:'usage_limit_reached'});
 await expect(coordinate(j,tasks)).rejects.toBeInstanceOf(Cooldown);
 expect(fetch).toHaveBeenCalledTimes(1);
 const chunk={id:'test',model:'gpt-5.6-luna',object:'chat.completion.chunk',choices:[{index:0,delta:{role:'assistant',content:'stable'},finish_reason:'stop'}]};
 fetch.mockResolvedValueOnce(new Response('data: '+JSON.stringify(chunk)+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}}));
 const copy=journal(structuredClone(j.run));
 await coordinate(copy,tasks);
 expect(copy.run.results.plan).toEqual({choice:'stable'});
 expect(first).toHaveBeenCalledTimes(1);
});
