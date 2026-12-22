import {fork} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {database,enqueue,fresh} from '../dist/packages/journal.js';
import {defaults,settings} from '../dist/packages/config.js';
const p=settings();
const db=await database();
const r=fresh({...defaults(p),hours:0,attempts:0,start:new Date().toISOString()},p);
const task=process.argv[2]??'candidate';
const launch=()=>fork('dist/apps/worker/main.js',['once',r.id],{stdio:['ignore','inherit','inherit','ipc'],timeout:1200000});
const load=async()=>(await db`select state from shifts where id=${r.id}`)[0].state;
try{
  await enqueue(db,r);
  const queued=await load();
  assert.equal(queued.id,r.id,'Expected a JSONB run object');
  assert.equal(queued.version,0);
  const child=launch();
  child.on('message',event=>{if(event.task===task && event.id===r.id) child.kill('SIGKILL');});
  const [,signal]=await once(child,'exit');
  assert.equal(signal,'SIGKILL');
  const before=await load();
  assert.ok(before.checkpoint?.id);
  assert.ok(before.events.some(e=>e.task===task && e.status==='RUNNING'));
  const [code]=await once(launch(),'exit');
  assert.equal(code,0);
  const after=await load();
  assert.equal(after.status,'COMPLETED');
  assert.ok(after.report);
  assert.ok(after.events.some(e=>e.status==='RECOVERED' && e.checkpoint===before.checkpoint.id));
  for(const [name,hash] of Object.entries(before.completed)){
    assert.equal(after.completed[name],hash);
    assert.equal(after.events.filter(e=>e.task===name && e.status==='RUNNING').length,1);
  }
  console.log(JSON.stringify({id:r.id,signal,restored:before.checkpoint.id,retained:Object.keys(before.completed)}));
}finally{await db.end();}
