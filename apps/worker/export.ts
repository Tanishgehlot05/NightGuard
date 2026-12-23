import {mkdir,writeFile} from 'node:fs/promises';
import {z} from 'zod';
import {database,type Run} from '../../packages/journal.js';
const id=z.uuid().parse(process.argv[2]);
const db=await database();
try{
  const rows=await db`select state from shifts where state->>'chain'=${id} order by updated`;
  if(!rows.length) throw Error('Unknown shift');
  await mkdir('submission',{recursive:true});
  const evidence=rows.map(row=>row.state as Run).map(r=>({id:r.id,started:r.started,created:r.created,status:r.status,explorationBatch:r.explorationBatch,differential:r.results.differential,events:r.events,decision:r.results.decision,hashes:r.completed,image:r.image,build:r.build}));
  await writeFile(`submission/${id}.json`,JSON.stringify(evidence,null,2));
}finally{await db.end();}
