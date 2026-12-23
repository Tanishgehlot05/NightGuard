import type {Finding} from './checks/index.js';
import type {Gate} from './quality.js';
import type {Run} from './journal.js';
import {redact} from './repair.js';

export function verdict(findings:Finding[],gate:Gate,complete:boolean){
  if(findings.some(f=>f.severity==='critical') || gate==='ERROR') return 'BLOCKED';
  if(findings.some(f=>f.severity==='error') || gate==='WARN') return 'HOLD';
  if(!complete || gate!=='OK') return 'INSUFFICIENT EVIDENCE';
  return findings.length?'READY WITH WARNINGS':'READY';
}
export function safe(value:string){return redact(value).replace(/[<>`\[\]!*_\\]/g,' ');}
export function markdown(r:Run){
  const {findings}=r.results.diagnosis as {findings:Finding[]};
  const {original,proposed,merged,gate}=r.results.decision as Record<string,string>;
  const {stable,candidate,files,caseName}=r.results.intelligence as {stable:string;candidate:string;files:string[];caseName?:string};
  const history=r.events.filter(e=>['RECOVERED','RETRYING','REJECTED','ESCALATED'].includes(e.status));
  const tasks=Object.keys(r.completed);
  return [`# NightGuard · ${original}`,'',`Run ${r.id} · ${r.started} → ${new Date().toISOString()}`,
    ...(r.explorationBatch!==undefined?[`Exploration batch: ${r.explorationBatch+1} · compared ${(r.results.differential as {inputs?:number}|undefined)?.inputs??0} fresh input cases`]:[]),
    ...(caseName?[`Historical case: ${safe(caseName)} · Chain: ${r.chain}`]:[]),
    `Stable: ${stable} · Candidate: ${candidate} · ${files.length} changed paths`,
    `SonarQube: ${gate} · Proposed: ${proposed} · Merged: ${merged}`,'',
    '## First decision',findings.length?`Review ${safe(findings[0].title)} before deploying.`:'Inspect missing checks and quality evidence before promotion.',
    '## Findings',...findings.map(f=>`- ${f.severity} · ${safe(f.source)} · ${safe(f.title)} — ${safe(f.evidence)}`),
    '## Reproduction',`Configure the two revisions above and run pnpm shift with ${r.config.checks.join(', ')}. Use the same operator policy and pinned tests.`,
    '## Evidence',...tasks.map(t=>`- ${t}: ${safe(JSON.stringify(r.results[t]))}`),
    `Tirion operations completed: ${tasks.filter(t=>t.startsWith('repair-')).length}. Token cost not measured.`,
    '## Recovery and escalation',...history.map(e=>`- ${e.time} · ${e.task} · ${e.status}`),
    'See summary.json for structured evidence, events.jsonl for the timeline. No changes merged.',''].join('\n');
}
// Aggregates real completed cycles rather than estimating count from the timer.
export function nightMarkdown(runs:Run[],current:Run,nextDue?:string){
  const ordered=[...runs.filter(run=>run.id!==current.id),current].sort((a,b)=>(a.explorationBatch??0)-(b.explorationBatch??0));
  const completed=ordered.filter(run=>run.status==='COMPLETED');
  const total=completed.reduce((sum,run)=>sum+((run.results.differential as {inputs?:number}|undefined)?.inputs??0),0);
  const rows=ordered.map(run=>{
    const checked=run.results.differential as {inputs?:number;findings?:Finding[]}|undefined;
    const decision=run.results.decision as {original?:string;proposed?:string;gate?:string}|undefined;
    const proposed=Object.entries(run.results).filter(([key,value])=>key.startsWith('repair-')&&(value as {status?:string}).status==='PROPOSED').length;
    return `- Batch ${(run.explorationBatch??0)+1} · ${run.status} · ${checked?.inputs??0} comparisons · ${checked?.findings?.length??0} differing functions · ${proposed} proposals · gate ${decision?.gate??'NOT EVALUATED'} · run ${run.id}`;
  });
  const status=nextDue?`Next batch scheduled: ${nextDue}`:current.config?.hours===0?'Single-batch preflight; no six-hour claim.':current.end!==undefined&&Date.now()>=current.end?'Fixed monitoring window elapsed; incomplete work was not counted as completed.':'No later batch scheduled; full duration not established.';
  const details=ordered.flatMap(run=>{
    const diagnosis=run.results.diagnosis as {findings?:Finding[]}|undefined;
    return (diagnosis?.findings??[]).map(f=>`- Batch ${(run.explorationBatch??0)+1}: ${safe(f.title)} — ${safe(f.evidence)}`);
  });
  const proposals=ordered.flatMap(run=>Object.entries(run.results).filter(([key])=>key.startsWith('repair-')||key.startsWith('verify-')).map(([key,value])=>{
    const outcome=value as {status?:string;sha?:string;reasons?:string[];functionalFix?:boolean};
    return `- Batch ${(run.explorationBatch??0)+1} · ${key}: ${safe(outcome.status??'unknown')}${outcome.functionalFix?' · selected functional fix passed':''}${outcome.sha?' · '+safe(outcome.sha):''}${outcome.reasons?.length?' — '+safe(outcome.reasons.join('; ')):''}`;
  }));
  const reported=ordered.flatMap(run=>{const backlog=run.results['issue-backlog'] as {issues?:{number:number;title:string;matchedProbes:string[]}[]}|undefined;return backlog?.issues?.filter(item=>item.matchedProbes.length).map(item=>`- #${item.number}: ${safe(item.title)} (matched configured test domains; not automatically confirmed)`)??[];});
  const recovery=ordered.flatMap(run=>run.events.filter(e=>['RECOVERED','RETRYING','QUOTA_STOP','NETWORK_STOP','NETWORK_WAIT','DEADLINE_REACHED','ESCALATED'].includes(e.status)).map(e=>`- ${e.time} · ${e.task} · ${e.status}`));
  return ['# NightGuard · Numerical exploration handover','',`Chain: ${current.chain}`,`Start: ${ordered[0]?.started??ordered[0]?.created??'unknown'}`,`Last recorded: ${current.events.at(-1)?.time??current.created}`,`Completed batches: ${completed.length} · actual comparisons: ${total}`,status,'','## Batch results',...rows,'','## Reported issues matching test domains',...(reported.length?[...new Set(reported)]:['- No matched open issue recorded.']),'','## Findings',...(details.length?details:['- No findings recorded.']),'','## Repair and verification',...(proposals.length?proposals:['- No repair was attempted.']),'','## Recovery and escalation',...(recovery.length?recovery:['- No recovery or escalation recorded.']),'','Each report is in runs/<run-id>/morning-report.md. Proposals are local and nothing was merged. A scheduled window is not proof of uninterrupted execution.',''].join('\n');
}
export function html(text:string){
  const escaped=text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  return `<!doctype html><meta charset="utf-8"><title>NightGuard • Release review</title><style>body{background:#101822;color:#e5efff;max-width:84ch;margin:5vh auto;padding:1em}pre{font:16px/1.8 system-ui;white-space:pre-wrap;overflow-wrap:anywhere}pre:first-line{color:#62dfc1;font-size:1.6em}</style><pre>${escaped}</pre>`;
}
