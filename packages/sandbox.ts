import {compare,script,referenceProbe,type Probe} from './discovery.js';
import {statfs} from 'node:fs/promises';
import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
import {exec} from './repository.js';
import {replay,mutations,type Finding} from './checks/index.js';
import type {Options} from './config.js';

export async function docker(args:string[],timeout=20000){
  const {stdout}=await exec('docker',args,{timeout,maxBuffer:8_000_000});
  return stdout.trim();
}
export async function imageId(name:string){
  const id=await docker(['image','inspect','--format','{{.Id}}',name]);
  if(!/^sha256:[0-9a-f]{64}$/.test(id)) throw Error('Image unavailable');
  return id;
}
export async function cleanup(id:string){
  const ids=await docker(['ps','-aq','--filter',`label=nightguard.run=${id}`]);
  if(ids) await docker(['rm','-f',...ids.split('\n')]);
}
// Docker attach deliberately returns the container's nonzero exit status. Preserve
// normal test failures as evidence; never misclassify a daemon failure or OOM.
export function attachedResult(output:string,error:unknown,state:{Status:string;OOMKilled:boolean;Error:string;ExitCode:number}){
  if(state.Status!=='exited'||state.OOMKilled||state.Error||!Number.isInteger(state.ExitCode))throw Error('Invalid test environment');
  if(error!==undefined){
    const failure=error as {code?:unknown;stdout?:unknown};
    if(typeof failure.code!=='number'||failure.code===0||failure.code!==state.ExitCode||typeof failure.stdout!=='string')throw error;
    output=failure.stdout.trim();
  }
  return {output,code:state.ExitCode};
}
export function testFailureEvidence(output:string,code:number){
  const lines=output.split('\n').map(line=>line.trim());
  const failures=lines.filter(line=>/^not ok\b/.test(line)).slice(0,5);
  const diagnostics=lines.filter(line=>/^# Upstream: (Test number|Expected:|Actual:)/.test(line)||/^(?:error|expected|actual|operator):/.test(line)).slice(0,6).map(line=>line.replace('# Upstream: ',''));
  return [...failures,...diagnostics].join(' ').slice(0,400)||`Test suite exited ${code}`;
}
class ProbeResultError extends Error {}
export class Sandbox {
  constructor(readonly id:string,readonly image:string,readonly entry:string,readonly config:Options){}
  private async run<T>(path:string,command:string[],fn:(container:string)=>Promise<T>){
    const disk=await statfs('/');
    if(disk.bavail*disk.bsize<800000000)throw Error('Low root disk space');
    const container=await docker(['create','--label',`nightguard.run=${this.id}`,'--network=none','--read-only','--tmpfs','/tmp:rw,nosuid,nodev,size=256m,mode=1777','--user','1000:1000','--pids-limit=96','--memory=512m','--cpus=1','--security-opt=no-new-privileges','--cap-drop=ALL','--log-opt','max-size=1m','--mount',`type=bind,src=${resolve(path)},dst=/app,readonly`,'-w','/app','--entrypoint','node',this.image,...command]);
    try {return await fn(container);} finally {await docker(['rm','-f',container]);}
  }
  private async once(path:string,command:string[],timeout:number){
    return this.run(path,command,async id=>{
      let output='',failure:unknown;
      try{output=await docker(['start','-a',id],timeout);}catch(error){
        if(!error||typeof error!=='object'||!('code' in error)||typeof error.code!=='number')throw error;
        failure=error;
      }
      const state=JSON.parse(await docker(['inspect','-f','{{json .State}}',id]));
      return attachedResult(output,failure,state);
    });
  }
  async mutation(path:string,files:string[]){
    if(!files.length) throw Error('No changed mutation targets');
    const result=await this.once(path,['/opt/guard/mutate.mjs',...files],600000);
    if(result.code!==0) throw Error('Stryker did not finish');
    const report=JSON.parse(result.output);
    const findings=mutations(report);
    const count=Object.values<{mutants:unknown[]}>(report.files).reduce((n,f)=>n+f.mutants.length,0);
    if(!count) throw Error('No mutation results');
    return {count,findings};
  }
  async discover(path:string,base:string,probes:Probe[]){
    const findings:Finding[]=[];let inputs=0,attemptedInputs=0;
    for(const p of probes){
      const run=async(dir:string,probe:Probe=p)=>{
        const out=await this.once(dir,['--input-type=module','-e',script,'--',JSON.stringify(probe)],30000);
        if(out.code!==0)throw new ProbeResultError('Probe process exited '+out.code);
        let values:unknown;try{values=JSON.parse(out.output);}catch{throw new ProbeResultError('Invalid probe JSON');}
        if(!Array.isArray(values)||values.length!==probe.max-probe.min+1)throw new ProbeResultError('Incomplete probe output');
        return values;
      };
      const reference=referenceProbe(p);
      const expected=await run(base,reference);
      if(compare(p,expected,await run(base,reference)).length)throw Error('Unstable reference');
      attemptedInputs+=p.max-p.min+1;
      try{findings.push(...compare(p,expected,await run(path)));inputs+=p.max-p.min+1;}
      catch(error){if(!(error instanceof ProbeResultError))throw error;
        findings.push({source:'Differential',severity:'error',title:p.name+' probe failed',evidence:JSON.stringify({file:p.file,probe:p.name,args:[p.min,...p.args],error:error.message,repairFiles:p.repairFiles}).slice(0,450)});
      }
    }
    return {findings,inputs,attemptedInputs};
  }
  async testSuite(path:string){
    const suite=(await readdir(`${path}/tests`)).filter(name=>/\.test\.[cm]?js$/.test(name)).sort().map(name=>`tests/${name}`);
    if(!suite.length) throw Error('No baseline test files');
    const test=await this.once(path,['--test','--test-reporter=tap',...suite],120000);
    return {...test,passed:test.code===0 && /^# pass [1-9]/m.test(test.output)};
  }
  async investigate(path:string,baseline:string){
    const test=await this.testSuite(path);
    const tests=test.passed;
    const findings:Finding[]=tests?[]:[{source:'node:test',title:'Node suite failed or empty',severity:'error',evidence:testFailureEvidence(test.output,test.code)}];
    const latencies:number[]=[];
    if(this.config.checks.includes('replay')||this.config.checks.includes('resilience')){
      const incidents=JSON.parse(await readFile(`${baseline}/incidents.json`,'utf8'));
      const probe=await readFile('packages/probe.mjs','utf8');
      await this.run(path,[this.entry],async id=>{
        await docker(['start',id]);
        const request=async(method:string,route:string,body?:unknown)=>JSON.parse(await docker(['exec',id,'node','--input-type=module','-e',probe,'--',method,route,JSON.stringify(body)??''],8000));
        for(let i=0;i<10;i++){
          try {await request('GET','/'); break;} catch {if(i===9) throw Error('Health probe failed');await pause(200);}
        }
        const result=await replay(incidents,request);
        if(!result.latencies.length) throw Error('No incident evidence');
        findings.push(...result.findings);
        latencies.push(...result.latencies);
      });
    }
    return {tests,findings,latencies};
  }
}
