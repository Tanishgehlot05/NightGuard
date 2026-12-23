import {z} from 'zod';
import {networkError} from './cooldown.js';
import {exec,git} from './repository.js';
import {resolve,isAbsolute} from 'node:path';
import {readFile,stat} from 'node:fs/promises';
export type Gate='OK'|'ERROR'|'WARN'|'NONE'|'STALE'|'UNAVAILABLE';
export type Quality={gate:Gate;analysis?:string;issues?:{rule:string;severity:string;line?:number}[]};
const analyses=z.object({analyses:z.array(z.object({key:z.string().min(1),revision:z.string().optional()}))});
const result=z.object({projectStatus:z.object({status:z.enum(['OK','ERROR','WARN','NONE'])})});
const issues=z.object({issues:z.array(z.object({rule:z.string(),severity:z.string(),line:z.number().optional()}))});
export async function quality(sha:string,branch=process.env.TARGET_SONAR_BRANCH,project=process.env.TARGET_SONAR_PROJECT):Promise<Quality>{
  if(!project || !branch || !/^[a-f0-9]{40}$/.test(sha)) return {gate:'UNAVAILABLE'};
  async function query(endpoint:string,params:Record<string,string>){
    const token=process.env.SONAR_TOKEN;
    const response=await fetch(`https://sonarcloud.io/api/${endpoint}?${new URLSearchParams(params)}`,{headers:token?{Authorization:`Bearer ${token}`}:{},redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!response.ok) throw Error('Sonar unavailable');
    return response.json();
  }
  try{
    const latest=async()=>analyses.parse(await query('project_analyses/search',{project,branch,ps:'1'})).analyses[0];
    const item=await latest();
    if(item?.revision!==sha) return {gate:'STALE'};
    const gate=result.parse(await query('qualitygates/project_status',{analysisId:item.key})).projectStatus.status;
    const open=await query('issues/search',{componentKeys:project,branch,resolved:'false',ps:'50'}).then(x=>issues.parse(x).issues).catch(error=>{const wait=networkError(error);if(wait)throw wait;return undefined;});
    if((await latest())?.key!==item.key) return {gate:'STALE'};
    return {gate,analysis:item.key,issues:open};
  }catch(error){const wait=networkError(error);if(wait)throw wait;return {gate:'UNAVAILABLE'};}
}
// Optional private, unbound target project: scan only the operator-approved snapshot.
// Free Cloud supports main-branch analysis, so record each isolated revision there.
export function localScanEnabled(){return process.env.TARGET_SONAR_LOCAL_SCAN==='1';}
export function scanArguments(sha:string,project:string,organization:string,sources:string,tests:string){
  if(!/^[a-f0-9]{40}$/.test(sha)||!/^[-\w.:]+$/.test(project)||!/^[-\w]+$/.test(organization))throw Error('Invalid target scan identity');
  const valid=(paths:string)=>paths.split(',').every(path=>/^[\w.-]+(?:\/[\w.-]+)*$/.test(path)&&!path.split('/').some(part=>part==='.'||part==='..'||part.startsWith('.')));
  if(!valid(sources)||!valid(tests))throw Error('Invalid explicit scan paths');
  return ['-Dsonar.host.url=https://sonarcloud.io',`-Dsonar.projectKey=${project}`,`-Dsonar.organization=${organization}`,`-Dsonar.scm.revision=${sha}`,`-Dsonar.sources=${sources}`,`-Dsonar.tests=${tests}`,'-Dsonar.qualitygate.wait=true','-Dsonar.qualitygate.timeout=180'];
}
export async function scanQuality(sha:string,path:string,root?:string):Promise<Quality>{
  const project=process.env.TARGET_SONAR_PROJECT,organization=process.env.TARGET_SONAR_ORGANIZATION,scanner=process.env.TARGET_SONAR_SCANNER,token=process.env.SONAR_TOKEN,branch=process.env.TARGET_SONAR_BRANCH;
  if(!localScanEnabled()||!project||!organization||!scanner||!isAbsolute(scanner)||!token||project===process.env.SONAR_PROJECT_KEY||!root||!branch||!/^[-\w.]+$/.test(branch))return {gate:'UNAVAILABLE'};
  try{
    // Refuse to scan another repository into the NightGuard project.
    const own=(await readFile(resolve('sonar-project.properties'),'utf8')).match(/^sonar\.projectKey=(.+)$/m)?.[1].trim();
    if(!own||own.toLowerCase()===project.toLowerCase())return {gate:'UNAVAILABLE'};
    // Do not load configuration controlled by the target repository.
    if(await stat(resolve(path,'sonar-project.properties')).then(()=>true,()=>false))return {gate:'UNAVAILABLE'};
    const args=scanArguments(sha,project,organization,process.env.TARGET_SONAR_SOURCES??'',process.env.TARGET_SONAR_TESTS??'');
    const branches=await fetch(`https://sonarcloud.io/api/project_branches/list?${new URLSearchParams({project})}`,{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!branches.ok||!(await branches.json()).branches?.some((b:{name:string;isMain:boolean})=>b.isMain&&b.name===branch))return {gate:'UNAVAILABLE'};
    // A real isolated git checkout is needed so the scanner does not apply the parent project's artifact exclusions.
    const checkout=path+'-sonar-repo';
    await git(root,'clone','--shared','--no-checkout','--',root,checkout);
    await git(checkout,'checkout','-B',branch,sha);
    if(await git(checkout,'rev-parse','HEAD')!==sha)return {gate:'UNAVAILABLE'};
    if(await stat(resolve(checkout,'sonar-project.properties')).then(()=>true,()=>false))return {gate:'UNAVAILABLE'};
    const home=resolve('artifacts','sonar-cache');
    try{
      await exec(scanner,args,{cwd:checkout,env:{PATH:process.env.PATH,HOME:process.env.HOME,SONAR_TOKEN:token,SONAR_USER_HOME:home},timeout:360000,maxBuffer:4000000});
    }catch(error){
      const wait=networkError(error);if(wait)throw wait;
      // Scanner returns nonzero when the actual gate fails; never turn another failure into success.
      const failed=await quality(sha,branch,project);return failed.gate==='ERROR'?failed:{gate:'UNAVAILABLE'};
    }
    return await quality(sha,branch,project);
  }catch(error){const wait=networkError(error);if(wait)throw wait;return {gate:'UNAVAILABLE'};}
}
export async function github(root:string,sha:string){
  const repo=process.env.TARGET_GITHUB;
  const token=process.env.GITHUB_TOKEN;
  if(!repo || !token) return {status:'LOCAL'};
  const response=await fetch(`https://api.github.com/repos/${repo}/commits/${sha}`,{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!root || !response.ok || z.object({sha:z.string()}).parse(await response.json()).sha!==sha) throw Error('GitHub revision unavailable');
  return {status:'CONFIRMED',repo,sha};
}
