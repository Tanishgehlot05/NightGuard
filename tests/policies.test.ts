import {afterEach,describe,expect,it,vi} from 'vitest';
import {verdict,html} from '../packages/report.js';
import {redact,flags,allowed} from '../packages/repair.js';
import {digest} from '../packages/repository.js';
import {options} from '../packages/config.js';
import {quality,scanArguments,scanQuality} from '../packages/quality.js';
import {draft} from '../packages/github.js';

const sha='1'.repeat(40),base='2'.repeat(40);
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
function responses(...items:unknown[]){
  const fetch=vi.fn(async()=>Response.json(items.shift()));
  vi.stubGlobal('fetch',fetch);
  return fetch;
}
describe('gate evidence',()=>{
  const analysis={analyses:[{revision:sha,key:'correct'}]};
  it('rejects stale and missing results',async()=>{
    responses(analysis);
    expect((await quality(base,'main','test')).gate).toBe('STALE');
    expect((await quality(sha,'main','test')).gate).toBe('UNAVAILABLE');
    expect(verdict([],'NONE',true)).toBe('INSUFFICIENT EVIDENCE');
  });
  it('binds by analysis ID and rechecks for a race',async()=>{
    const fetch=responses(analysis,{projectStatus:{status:'OK'}},{issues:[]},analysis);
    expect((await quality(sha,'main','test')).gate).toBe('OK');
    expect(fetch).toHaveBeenNthCalledWith(2,expect.stringContaining('analysisId=correct'),expect.anything());
    responses(analysis,{projectStatus:{status:'OK'}},{issues:[]},{analyses:[]});
    expect((await quality(sha,'main','test')).gate).toBe('STALE');
  });
  it('never averages away critical evidence',()=>{
    expect(verdict([{source:'replay',severity:'critical',title:'duplicate',evidence:'two orders'}],'OK',true)).toBe('BLOCKED');
    expect(verdict([],'OK',false)).toBe('INSUFFICIENT EVIDENCE');
    expect(verdict([],'ERROR',true)).toBe('BLOCKED');
  });
});
it('restricts repair tools and paths',()=>{
  expect(flags('repair')).toEqual(expect.arrayContaining(['--no-subagents','--ephemeral','fail-on-ask','--max-model-requests']));
  for(const name of ['src/../ci.js','.github/actions.yml','tests/test.js','src/test/foo.ts','src/.env'])expect(allowed([name],[name])).toBe(false);
  expect(allowed(['src/store.ts'],['src/store.ts'])).toBe(true);
  expect(redact('Bearer abc123 password=abc123')).not.toContain('abc123');
  expect(html('<script>')).not.toContain('<script>');
});
it('limits repair and parallel budgets',()=>{
  const config={stable:'main',candidate:'next',checks:['replay'],parallel:2,hours:6};
  expect(options.parse(config).attempts).toBe(3);
  for(const change of [{parallel:3},{attempts:4},{hours:-1},{stable:'--upload-pack'},{repository:'/tmp'}])expect(options.safeParse({...config,...change}).success).toBe(false);
});
it('survives JSONB key ordering without ignoring real changes',()=>{
  expect(digest({a:1,b:2})).toBe(digest({b:2,a:1}));
  expect(digest([1,2])).not.toBe(digest([2,1]));
});
it('reuses the exact open draft instead of posting twice',async()=>{
  vi.stubEnv('GITHUB_TOKEN','unit-test-only');
  const head='nightguard/abc-1';
  const pr={state:'open',head:{ref:head,sha},base:{ref:'main',sha:base},html_url:'https://github.com/Tanishgehlot05/NightGuard'};
  const fetch=responses({commit:{sha:base}},{commit:{sha}},[pr]);
  expect(await draft('owner/project','main',head,base,sha,true)).toBe(pr.html_url);
  expect(fetch).toHaveBeenCalledTimes(3);
  responses({commit:{sha}});
  await expect(draft('owner/project','main',head,base,sha,true)).rejects.toThrow('advanced');
});

it('requires explicit safe source paths and exact revision for local scans',async()=>{
  expect(scanArguments(sha,'target_project','org','src,index.js','test')).toContain('-Dsonar.scm.revision='+sha);
  expect(()=>scanArguments(sha,'target_project','org','../src','test')).toThrow();
  expect(()=>scanArguments('bad','target_project','org','src','test')).toThrow();
  vi.stubEnv('TARGET_SONAR_LOCAL_SCAN','0');
  expect(await scanQuality(sha,'/untrusted')).toEqual({gate:'UNAVAILABLE'});
});
