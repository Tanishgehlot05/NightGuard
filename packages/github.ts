import {z} from 'zod';

const pull=z.object({html_url:z.url(),state:z.string(),head:z.object({sha:z.string(),ref:z.string()}),base:z.object({sha:z.string(),ref:z.string()})});
export async function draft(repo:string,base:string,head:string,original:string,proposal:string,create:boolean){
  if(!process.env.GITHUB_TOKEN || !/^[\w-]+\/[\w.-]+$/.test(repo) || !/^nightguard\/[a-f0-9-]+$/.test(head)) throw Error('Missing authorization');
  const api=async(path:string,body?:object)=>{
    const res=await fetch(`https://api.github.com/repos/${repo}/${path}`,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:`Bearer ${process.env.GITHUB_TOKEN}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    if(!res.ok) throw Error(`GitHub ${res.status}`);
    return res.json();
  };
  for(const [ref,sha] of [[base,original],[head,proposal]]){
    const branch=z.object({commit:z.object({sha:z.string()})}).parse(await api(`branches/${encodeURIComponent(ref)}`));
    if(branch.commit.sha!==sha) throw Error('Branch advanced; rehearse again');
  }
  const query=new URLSearchParams({state:'all',head:`${repo.split('/')[0]}:${head}`,base});
  const existing=z.array(pull).parse(await api(`pulls?${query}`));
  if(existing.length>1) throw Error('Ambiguous history');
  if(!existing.length&&!create) return null;
  const pr=existing[0]??pull.parse(await api('pulls',{draft:true,base,head,title:'NightGuard: restore release contract',body:`Local rehearsal of ${proposal} against ${original} passed the selected checks. Require independent review and a commit-bound SonarQube gate before merge.`}));
  if(pr.head.sha!==proposal||pr.base.sha!==original||pr.head.ref!==head||pr.base.ref!==base||pr.state!=='open') throw Error('Prior pull request not reusable; review manually');
  return pr.html_url;
}
