import {isDeepStrictEqual} from 'node:util';
import {z} from 'zod';
import type {Finding} from './checks/index.js';
export const probe=z.object({
  file:z.string().regex(/^src\/(?:[\w-]+\/)*[\w-]+\.[cm]?js$/),
  name:z.string().regex(/^[a-zA-Z_]\w*$/),
  min:z.number().int().min(-1000000).max(1000000),
  max:z.number().int().min(-1000000).max(1000000),
  args:z.array(z.union([z.string().max(80),z.number(),z.boolean(),z.null()])).max(4).default([])
}).strict().refine(p=>p.max>=p.min&&p.max-p.min<10000);
export type Probe=z.infer<typeof probe>;
// Only the isolated node process imports the target. Inputs are operator controlled.
export const script=`
const {file,name,min,max,args}=JSON.parse(process.argv[1])
const fn=(await import('./'+file))[name]
if(typeof fn!=='function')throw Error('Missing export')
const values=[]
for(let n=min;n<=max;n++){
  const v=await fn(n,...args)
  if(!['string','number','boolean'].includes(typeof v)&&v!==null)throw Error('Expected scalar')
  if(typeof v==='number'&&!Number.isFinite(v))throw Error('Non-finite result')
  values.push(v)
}
console.log(JSON.stringify(values))
`;
export function compare(p:Probe,reference:unknown[],actual:unknown[]):Finding[]{
  if([reference,actual].some(a=>a.length!==p.max-p.min+1))throw Error('Incomplete discovery');
  const differences=reference.flatMap((v,i)=>isDeepStrictEqual(v,actual[i])?[]:[i]);
  if(!differences.length)return [];
  const first=differences[0];
  return [{source:'Differential',severity:'error',title:p.name+' differs on '+differences.length+' inputs',evidence:JSON.stringify({file:p.file,args:[first+p.min,...p.args],expected:reference[first],actual:actual[first]}).slice(0,450)}];
}
