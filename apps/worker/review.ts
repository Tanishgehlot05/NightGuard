import {z} from 'zod';
import {settings} from '../../packages/config.js';
import {authorize,digest} from '../../packages/repository.js';
import {database,Journal,policyId,type Run} from '../../packages/journal.js';
import {draft} from '../../packages/github.js';
import {quality} from '../../packages/quality.js';
import {markdown,html} from '../../packages/report.js';
import {file} from '../../packages/journal.js';

const id=z.uuid().parse(process.argv[2]);
const attempt=z.coerce.number().int().min(1).max(3).parse(process.argv[3]);
const policy=settings();
await authorize(policy);
const db=await database();
try{
  await db.begin(async tx=>{
    await tx`select pg_advisory_xact_lock(72645601)`;
    const [row]=await tx`select state from shifts where id=${id}`;
    const run:Run=row.state;
    if(run.status!=='COMPLETED'||run.policy!==policyId(policy)) throw Error('Unfinished or policy changed');
    const {candidate}=z.object({candidate:z.string().regex(/^[0-9a-f]{40}$/)}).parse(run.results.intelligence);
    const {sha}=z.object({sha:z.string().regex(/^[0-9a-f]{40}$/),tests:z.literal(true),findings:z.array(z.unknown()).max(0)}).parse(run.results[`verify-${attempt}`]);
    const head=`nightguard/${id}-${attempt}`;
    const url=await draft(process.env.TARGET_GITHUB??'',run.config.candidate,head,candidate,sha,process.argv[4]===`--create=${sha}`);
    const analysis=await quality(sha,head);
    const status=analysis.gate==='OK'?'VERIFIED':analysis.gate==='ERROR'?'REJECTED':'ESCALATED';
    run.results[`pr-${attempt}`]={url,sha,head,analysis,status};
    const complete=run.config.checks.includes('replay')&&run.config.checks.includes('compatibility');
    const proposed=status==='VERIFIED'&&complete?'READY':status==='REJECTED'?'BLOCKED':'INSUFFICIENT EVIDENCE';
    run.results.decision={...Object(run.results.decision),proposed};
    run.report=markdown(run)+`\nReview: ${url??'No pull request'} · ${sha} · ${analysis.gate}\n`;
    run.results.report={artifact:'morning-report.md',digest:digest(run.report)};
    for(const task of ['report','decision']){
      run.completed[task]=digest(run.results[task]);
      if(run.operations?.[task]) run.operations[task].checksum=run.completed[task];
    }
    await new Journal(db,run).save(`pr-${attempt}`,status,null);
    await file(id,'report.html',html(run.report));
    console.log(JSON.stringify({head,sha,url,gate:analysis.gate}));
  });
}finally{await db.end();}
