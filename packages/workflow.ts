import {readFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {compatibility,performance,type Finding} from './checks/index.js';
import {sourcePath,type Operator} from './config.js';
import {Journal,file} from './journal.js';
import {git,pin,snapshot,digest} from './repository.js';
import {Sandbox,cleanup,imageId} from './sandbox.js';
import {coordinate,type Task} from './omega.js';
import {github,quality,type Quality} from './quality.js';
import {repair,type Attempt} from './repair.js';
import {markdown,verdict} from './report.js';
import {batchProbes} from './exploration.js';

type Evidence=Awaited<ReturnType<Sandbox['investigate']>>;
type Intel={stable:string;candidate:string;files:string[];quality:Quality};
type Verify={status:string;reasons:string[];quality:Quality;findings:Finding[];sha:string};
const spec=async(path:string)=>JSON.parse(await readFile(`${path}/openapi.json`,'utf8'));
function diagnose(items:Finding[]){
  const findings=[...new Map(items.map(item=>[digest(item),item])).values()];
  const warnings=findings.filter(f=>f.severity==='warning').length;
  return {findings,warnings,errors:findings.length-warnings};
}
export async function workflow(j:Journal,p:Operator,root:string){
  const r=j.run, c=r.config, result=r.results;
  const probes=r.explorationBatch===undefined?p.probes:batchProbes(p.probes,p.exploration!.batchSize,r.explorationBatch);
  if(r.explorationBatch!==undefined&&!probes.length)throw Error('Exploration input space exhausted');
  const priorFindings=async()=>{
    if(r.explorationBatch===undefined)return new Set<string>();
    const rows=await j.db`select state->'results'->'diagnosis'->'findings' as findings from shifts where state->>'chain'=${r.chain} and state->>'status'='COMPLETED' and state->>'id'<> ${r.id} and state->'results'->'intelligence'->>'candidate'=${intel().candidate} and state->'results' ? 'repair-1'`;
    return new Set<string>(rows.flatMap(row=>(row.findings as Finding[]??[]).map(digest)));
  };
  await cleanup(r.id);
  r.image??=await imageId(p.image);
  const env=new Sandbox(r.id,r.image,p.entry,c);
  const dir=resolve('artifacts',r.id,randomUUID());
  await mkdir(dir,{recursive:true,mode:0o700});
  const base=dir+'/stable',target=dir+'/candidate';
  const intel=()=>result.intelligence as Intel;
  const baseline=()=>result.stable as Evidence;
  const candidate=()=>result.candidate as Evidence;
  const diagnosis=()=>result.diagnosis as ReturnType<typeof diagnose>;
  const materialize=async()=>{
    await snapshot(root,intel().stable,base);
    await snapshot(root,intel().candidate,target);
  };
  if(result.environment) await materialize();
  const targets=()=>intel().files.filter(x=>sourcePath.safeParse(x).success);
  const baselineTests=async()=>{
    const paths=(await git(root,'ls-tree','-r','--name-only',intel().stable,'--','tests/')).split('\n').filter(path=>/\.test\.[cm]?js$/.test(path));
    if(!paths.length) return false;
    const changed=(await git(root,'diff','--no-ext-diff','--name-only',intel().stable,intel().candidate,'--',...paths));
    return !changed;
  };
  const compare=async(path:string)=>c.checks.includes('compatibility')?compatibility(await spec(base),await spec(path)):[];
  const latency=(e:Evidence)=>c.checks.includes('resilience')?performance(baseline().latencies,e.latencies):[];
  const mutation=async(path:string)=>env.mutation(path,targets());
  const suite=async()=>{
    const order=(result.plan as {choice?:string}).choice==='candidate'?['candidate','stable']:['stable','candidate'];
    const execute=(name:string)=>j.operation(name,()=>env.investigate(name==='stable'?base:target,base));
    if(c.parallel===1){for(const name of order) await execute(name);}
    else {
      const done=await Promise.allSettled(order.map(execute));
      if(done.some(x=>x.status==='rejected')) throw Error('Investigation interrupted');
    }
    return {order,parallel:c.parallel};
  };
  const tasks:Task[]=[
    {id:'intelligence',execute:async()=>{
      const stable=await pin(root,c.stable),candidate=await pin(root,c.candidate);
      const files=(await git(root,'diff','--no-ext-diff','--no-textconv','--name-only',stable,candidate,'--')).split('\n').filter(Boolean);
      return {stable,candidate,files,count:files.length,caseName:r.historicalCase===undefined?undefined:p.history[r.historicalCase]?.name,quality:await quality(candidate),github:await github(root,candidate)};
    }},
    {id:'plan',execute:async()=>{
      const [prior]=await j.db`select state->>'id' as id,state->'results'->'diagnosis'->'errors' as errors from shifts where state->>'status'='COMPLETED' and state->>'policy'=${r.policy} and state->'results'->'intelligence'->>'candidate'=${intel().candidate} order by updated desc limit 1`;
      return {checks:c.checks,testsPreserved:await baselineTests(),targets:targets(),previous:prior,choice:prior?.errors?'candidate':'stable',qualityIssues:intel().quality.issues?.length};
    }},
    {id:'environment',execute:async()=>{await materialize();return {image:r.image,stable:intel().stable,candidate:intel().candidate};}},
    {id:'investigate',execute:suite},
    {id:'differential',enabled:()=>c.checks.includes('differential'),execute:async()=>({...await env.discover(target,base,probes),ranges:probes.map(({file,name,min,max})=>({file,name,min,max}))})},
    {id:'compatibility',enabled:()=>c.checks.includes('compatibility'),execute:async()=>({findings:await compare(target)})},
    {id:'mutation',enabled:()=>c.checks.includes('mutation'),execute:()=>mutation(target)},
    {id:'diagnosis',execute:async()=>diagnose([...candidate().findings,...latency(candidate()),...['compatibility','mutation','differential'].flatMap(k=>(result[k] as {findings:Finding[]}|undefined)?.findings??[])])},
    {id:'triage',execute:async()=>({choice:diagnosis().errors?'engineering':'quality'})}
  ];
  const validBaseline=()=>baseline().tests && !baseline().findings.length && (result.plan as {testsPreserved:boolean}).testsPreserved;
  const verify=(i:number)=>result[`verify-${i}`] as Verify|undefined;
  const attempt=(i:number)=>result[`repair-${i}`] as Attempt|undefined;
  for(let i=1;i<=c.attempts;i++){
    tasks.push({id:`repair-${i}`,enabled:()=>validBaseline() && diagnosis().errors>0 && (i===1||verify(i-1)?.status==='REJECTED'),execute:async()=>{
      const feedback=JSON.stringify({failures:verify(i-1)?.reasons,issues:(verify(i-1)?.quality??intel().quality).issues?.slice(0,5)});
      const previous=await priorFindings();
      const novel=diagnosis().findings.filter(f=>f.severity!=='warning'&&!previous.has(digest(f)));
      if(r.explorationBatch!==undefined&&!novel.length)return {status:'ALREADY_REVIEWED'};
      const permitted=p.editable.filter(x=>intel().files.includes(x));
      if(!permitted.length){await j.save(`repair-${i}`,'ESCALATED');return {status:'ESCALATED'};}
      const findings=verify(i-1)?.findings.length?verify(i-1)!.findings:r.explorationBatch===undefined?diagnosis().findings:novel;
      const proposal=await repair(root,target,intel().candidate,permitted,findings,feedback,r.created);
      if(proposal.status!=='PROPOSED') await j.save(`repair-${i}`,'ESCALATED');
      return {...proposal,path:`artifacts/${proposal.id}/proposal`};
    }});
    tasks.push({id:`verify-${i}`,enabled:()=>attempt(i)?.status==='PROPOSED',execute:async()=>{
      const patch=attempt(i)!;
      const sha=patch.sha!;
      const path=dir+`/check-${i}-${randomUUID()}`;
      await snapshot(root,sha,path);
      const checked=await env.investigate(path,base);
      const findings=[...checked.findings,...await compare(path),...latency(checked)];
      if(c.checks.includes('differential')) findings.push(...(await env.discover(path,base,probes)).findings);
      if(c.checks.includes('mutation')) findings.push(...(await mutation(path)).findings);
      const gate=await quality(sha,`nightguard/${r.id}-${i}`);
      const reasons=findings.map(f=>`${f.title}: ${f.evidence}`);
      if(gate.gate!=='OK') reasons.push(`SonarQube: ${gate.gate}`);
      const status=findings.length||gate.gate==='ERROR'?'REJECTED':reasons.length?'ESCALATED':'VERIFIED';
      if(status!=='VERIFIED') await j.save(`review-${i}`,status);
      return {status,sha,quality:gate,reasons,findings,latencies:checked.latencies,tests:checked.tests};
    }});
  }
  tasks.push({id:'decision',execute:async()=>{
    const gate=intel().quality.gate;
    const original=verdict(diagnosis().findings,gate,validBaseline()&&c.checks.includes('replay')&&c.checks.includes('compatibility'));
    const last=Array.from({length:c.attempts},(_,n)=>verify(n+1)).filter(Boolean).at(-1);
    const proposed=last?verdict(last.findings,last.quality.gate,last.status==='VERIFIED'):'NOT EVALUATED';
    return {original,gate,proposed,merged:'NOT EVALUATED',validBaseline:validBaseline(),humanReview:true};
  }},{id:'report',execute:async()=>{
    r.report=markdown(r);
    await file(r.id,'morning-report.md',r.report);
    return {artifact:'morning-report.md',digest:digest(r.report)};
  }});
  await coordinate(j,tasks);
  if(!result.report || !r.report) throw Error('Missing report');
}
