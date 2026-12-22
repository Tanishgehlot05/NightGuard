import {expect,it,vi} from 'vitest';
import {coordinate} from '../packages/omega.js';
import {fresh,Journal,type DB} from '../packages/journal.js';
import {defaults,operator} from '../packages/config.js';

it('resumes real Omega work from its checkpoint in a new runner',async()=>{
  vi.stubEnv('OMEGA_TIRION','');
  const p=operator.parse({repository:'example',stable:'main',candidate:'next',image:'node',entry:'server.mjs',editable:[],hours:0,checks:['replay'],parallel:1});
  const r=fresh(defaults(p),p);
  const journal=new Journal({} as DB,r);
  vi.spyOn(journal,'save').mockResolvedValue(undefined);
  const first=vi.fn(async()=>({count:1}));
  const second=vi.fn().mockRejectedValueOnce(Error('interrupted')).mockResolvedValue({recovered:true});
  const tasks=[{id:'intelligence',execute:first},{id:'investigate',execute:second}];
  try{
    await expect(coordinate(journal,tasks)).rejects.toThrow();
    expect(r.checkpoint?.completedNodeIds).toContain('intelligence');
    const copy=new Journal({} as DB,structuredClone(r));
    vi.spyOn(copy,'save').mockResolvedValue(undefined);
    await coordinate(copy,tasks);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(2);
    expect(copy.run.results.investigate).toEqual({recovered:true});
  }finally{vi.unstubAllEnvs();}
});
