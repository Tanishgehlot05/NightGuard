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
  const {stable,candidate,files}=r.results.intelligence as {stable:string;candidate:string;files:string[]};
  const history=r.events.filter(e=>['RECOVERED','RETRYING','REJECTED','ESCALATED'].includes(e.status));
  const tasks=Object.keys(r.completed);
  return [`# NightGuard · ${original}`,'',`Run ${r.id} · ${r.started} → ${new Date().toISOString()}`,
    `Stable: ${stable} · Candidate: ${candidate} · ${files.length} changed paths`,
    `SonarQube: ${gate} · Proposed: ${proposed} · Merged: ${merged}`,'',
    '## First decision',findings.length?`Review ${safe(findings[0].title)} before deploying.`:'Inspect missing checks and quality evidence before promotion.',
    '## Findings',...findings.map(f=>`- ${f.severity} · ${safe(f.source)} · ${safe(f.title)} — ${safe(f.evidence)}`),
    '## Reproduction',`Configure the two revisions above and run pnpm shift with ${r.config.checks.join(', ')}. The stable incidents.json is the replay oracle.`,
    '## Evidence',...tasks.map(t=>`- ${t}: ${safe(JSON.stringify(r.results[t]))}`),
    `Tirion operations completed: ${tasks.filter(t=>t.startsWith('repair-')).length}. Token cost not measured.`,
    '## Recovery and escalation',...history.map(e=>`- ${e.time} · ${e.task} · ${e.status}`),
    'See summary.json for structured evidence, events.jsonl for the timeline. No changes merged.',''].join('\n');
}
export function html(text:string){
  const escaped=text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  return `<!doctype html><meta charset="utf-8"><title>NightGuard • Release review</title><style>body{background:#101822;color:#e5efff;max-width:84ch;margin:5vh auto;padding:1em}pre{font:16px/1.8 system-ui;white-space:pre-wrap;overflow-wrap:anywhere}pre:first-line{color:#62dfc1;font-size:1.6em}</style><pre>${escaped}</pre>`;
}
