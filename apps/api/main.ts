import {balance} from '../../packages/subscription.js';
import Fastify from 'fastify';
import {timingSafeEqual} from 'node:crypto';
import {basename} from 'node:path';
import {z} from 'zod';
import {settings,options,validate} from '../../packages/config.js';
import {authorize,refs} from '../../packages/repository.js';
import {database,publicRun,fresh,enqueue} from '../../packages/journal.js';
import {html} from '../../packages/report.js';

const p=settings();
const root=await authorize(p);
const expected=Buffer.from(`Bearer ${z.string().min(32).parse(process.env.NIGHTGUARD_KEY)}`);
const db=await database();
const server=Fastify({logger:false,bodyLimit:8192});
server.addHook('onRequest',async(req,res)=>{
  res.header('cache-control','no-store');
  const value=Buffer.from(req.headers.authorization??'');
  if(value.length!==expected.length || !timingSafeEqual(value,expected)) return res.code(401).send({error:'Unauthorized'});
});
server.setErrorHandler((_err,_req,res)=>res.code(400).send({error:'Request rejected'}));
server.get('/api/repository',async()=>({budget:await balance(),advisors:process.env.OMEGA_TIRION==='1',attempts:p.attempts,parallel:p.parallel,name:basename(root),refs:await refs(root),checks:p.checks,repair:!!(p.attempts&&p.editable.length),sonar:!!process.env.TARGET_SONAR_PROJECT}));
server.get('/api/runs',async()=>{
  const rows=await db`select state from shifts order by updated desc limit 80`;
  return rows.map(x=>publicRun(x.state));
});
server.post('/api/runs',async(req,res)=>{
  const config=validate(options.parse(req.body),p);
  const available=await refs(root);
  if(![config.stable,config.candidate].every(x=>available.includes(x))) throw Error('Unknown reference');
  const r=fresh(config,p);
  await enqueue(db,r);
  return res.code(202).send({id:r.id});
});
server.get('/api/runs/:id/report.html',async(req,res)=>{
  const {id}=z.object({id:z.uuid()}).parse(req.params);
  const [row]=await db`select state->>'report' as report from shifts where id=${id}`;
  if(!row?.report) return res.code(404).send();
  return res.type('text/html').header('content-disposition','attachment; filename=report.html').send(html(row.report));
});
server.get('/api/events',async(req,res)=>{
  res.hijack();
  res.raw.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','X-Accel-Buffering':'no'});
  res.raw.write(': connected\n\n');
  let last='';
  const timer=setInterval(async()=>{
    try{
      const [row]=await db`select max(updated)::text as stamp from shifts`;
      res.raw.write(last!==row.stamp?'data: refresh\n\n':': alive\n\n');
      last=row.stamp;
    }catch{res.raw.end();}
  },2000);
  res.raw.on('close',()=>clearInterval(timer));
});
await server.listen({host:'127.0.0.1',port:4100});
