import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';

// Fingerprint compiled inputs, not a mutable branch name or the operator's secrets.
export async function buildId(){
  const hash=createHash('sha256').update(process.version);
  async function include(file:string){
    const content=await readFile(file);
    hash.update(JSON.stringify([file,content.length])).update(content);
  }
  for(const file of ['pnpm-lock.yaml','package.json','packages/probe.mjs']) await include(file);
  for(const folder of ['dist/apps/worker','dist/packages']){
    const paths=await readdir(folder,{recursive:true});
    for(const name of paths.filter(name=>name.endsWith('.js')).sort()) await include(join(folder,name));
  }
  return hash.digest('hex');
}
