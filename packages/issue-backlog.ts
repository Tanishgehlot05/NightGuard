import {z} from 'zod';
import {networkError} from './cooldown.js';
const issue=z.object({number:z.number().int().positive(),title:z.string().max(1024),state:z.literal('open'),pull_request:z.unknown().optional()});
export async function issueBacklog(repo:string|undefined,names:string[],fetcher:typeof fetch=fetch){
  if(!repo)return {status:'NOT CONFIGURED',issues:[]};
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo))throw Error('Invalid issue repository');
  try{
    const response=await fetcher(`https://api.github.com/repos/${repo}/issues?state=open&per_page=50`,{signal:AbortSignal.timeout(10000),redirect:'error',headers:{Accept:'application/vnd.github+json'}});
    if(!response.ok)return {status:'UNAVAILABLE',issues:[]};
    const issues=z.array(issue).max(50).parse(await response.json()).filter(item=>!item.pull_request).map(item=>({
      number:item.number,title:item.title,matchedProbes:names.filter(name=>item.title.toLowerCase().includes(name.toLowerCase()))
    }));
    return {status:'READ',issues};
  }catch(error){const wait=networkError(error);if(wait)throw wait;return {status:'UNAVAILABLE',issues:[]};}
}

export function prioritizeProbes<T extends {name:string}>(probes:T[],backlog:unknown):T[]{
  const data=backlog as {issues?:{matchedProbes:string[]}[]}|undefined;
  const matched=new Set(data?.issues?.flatMap(item=>item.matchedProbes)??[]);
  return [...probes].sort((a,b)=>Number(matched.has(b.name))-Number(matched.has(a.name)));
}
