import {z} from 'zod';
import {networkError} from './cooldown.js';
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
export async function github(root:string,sha:string){
  const repo=process.env.TARGET_GITHUB;
  const token=process.env.GITHUB_TOKEN;
  if(!repo || !token) return {status:'LOCAL'};
  const response=await fetch(`https://api.github.com/repos/${repo}/commits/${sha}`,{headers:{Authorization:`Bearer ${token}`},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!root || !response.ok || z.object({sha:z.string()}).parse(await response.json()).sha!==sha) throw Error('GitHub revision unavailable');
  return {status:'CONFIRMED',repo,sha};
}
