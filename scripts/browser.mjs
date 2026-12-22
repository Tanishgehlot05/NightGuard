import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const key=process.env.NIGHTGUARD_KEY;
if(!key || key.length<32) throw Error('Operator key required');
const origin='http://127.0.0.1:3000';
const endpoint=origin+'/api/runs';
assert.equal((await fetch(endpoint,{redirect:'error'})).status,401);
const response=await fetch(endpoint,{headers:{Authorization:`Bearer ${key}`},redirect:'error'});
assert.equal(response.status,200);
const runs=await response.json();
const run=runs.find(r=>r.status==='COMPLETED'&&r.report);
assert.ok(run,'Start with a real completed shift');
const browser=await chromium.launch();
try{
  for(const width of [1440,390]){
    const page=await browser.newPage({viewport:{width,height:900}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.name));
    await page.goto(origin);
    await page.getByLabel('Operator key').fill(key);
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await page.getByLabel('Shift',{exact:true}).selectOption(run.id);
    await page.getByText(run.results.decision.original,{exact:true}).first().waitFor();
    await page.getByRole('button',{name:'Morning report',exact:true}).click();
    assert.equal(await page.locator('main pre').textContent(),run.report);
    await page.getByRole('button',{name:'Start night shift',exact:true}).click();
    await page.getByRole('dialog').waitFor();
    await page.getByRole('button',{name:'Close',exact:true}).click();
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await browser.close();}
