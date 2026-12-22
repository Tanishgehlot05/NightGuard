import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash,randomUUID } from 'node:crypto';
import { mkdir, writeFile, rename, realpath, stat } from 'node:fs/promises';
import { dirname,resolve } from 'node:path';
import type {Operator} from './config.js';

export const digest=(data:unknown)=>createHash('sha256').update(JSON.stringify(data,(_key,value)=>value && typeof value==='object' && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort((a,b)=>a<b?-1:Number(a>b)).map(key=>[key,value[key]])) : value)).digest('hex');
export const exec=promisify(execFile);
export const cleanEnv={PATH:process.env.PATH,LANG:'C',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0'};
export async function git(cwd:string,...args:string[]) {
  const {stdout}=await exec('git',['-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false','--no-replace-objects',...args],{cwd,env:cleanEnv,timeout:30000,maxBuffer:5_000_000});
  return stdout.trimEnd();
}
export async function authorize(policy:Operator) {
  const root=await realpath(policy.repository);
  if (root===await realpath('.') || await git(root,'rev-parse','--show-toplevel')!==root || (await stat(root)).uid!==process.getuid?.()) throw Error('Expected a separate operator-owned repository');
  const github=process.env.TARGET_GITHUB;
  if(github && (!/^[\w.-]+\/[\w.-]+$/.test(github) || (await git(root,'remote','get-url','origin')).replace(/\.git$/,'')!==`https://github.com/${github}`)) throw Error('Unexpected GitHub origin');
  return root;
}
export async function refs(root:string){return (await git(root,'for-each-ref','--format=%(refname:short)','refs/heads','refs/tags','refs/remotes')).split('\n');}
export async function pin(root:string,ref:string){
  const sha=await git(root,'rev-parse','--verify','--end-of-options',`${ref}^{commit}`);
  if(!/^[a-f0-9]{40}$/.test(sha)) throw Error('Missing revision');
  return sha;
}
export async function snapshot(root:string,sha:string,dest:string){
  const tmp=dest+'-'+randomUUID();
  await mkdir(tmp,{recursive:true,mode:0o700});
  const entries=(await git(root,'ls-tree','-rlz',sha)).split('\0').filter(Boolean);
  let bytes=0;
  if(!entries.length || entries.length>1500) throw Error('Unsupported snapshot size');
  for(const entry of entries){
    const match=/^100(?:644|755) blob ([a-f0-9]{40}) +([0-9]+)\t([\w./-]+)$/.exec(entry);
    if(!match || match[3].split('/').some(x=>!x || x.startsWith('.') || x==='node_modules') || /\.(?:pem|key|p12)$/i.test(match[3])) {
      if(/^100644 blob [a-f0-9]{40} +\d+\t\.(?:gitignore|github\/[^\t]+)$/.test(entry)) continue;
      throw Error('Unsafe or unsupported snapshot entry');
    }
    bytes+=Number(match[2]);
    if(bytes>20000000) throw Error('Snapshot too large');
    const path=resolve(tmp,match[3]);
    await mkdir(dirname(path),{recursive:true});
    const blob=await exec('git',['--no-replace-objects','cat-file','blob',match[1]],{env:cleanEnv,cwd:root,encoding:'buffer',maxBuffer:5000000,timeout:10000});
    await writeFile(path,blob.stdout,{flag:'wx',mode:0o444});
  }
  // A non-root container may traverse the snapshot but cannot write to it.
  const {chmod}=await import('node:fs/promises');
  await chmod(tmp,0o755);
  await rename(tmp,dest);
}
