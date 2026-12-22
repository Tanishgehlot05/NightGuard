// Executed by docker exec inside a network-disabled application container.
const [method,path,data]=process.argv.slice(1);
const url=new URL(path,'http://127.0.0.1:3000');
if(url.origin!=='http://127.0.0.1:3000') throw Error('Non-local request');
const start=performance.now();
const response=await fetch(url,{method,body:data||undefined,headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(4000)});
const body=await response.text();
console.log(JSON.stringify({ms:performance.now()-start,status:response.status,body:body?JSON.parse(body):null}));
