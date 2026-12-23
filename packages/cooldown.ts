import type {Run} from './journal.js';

export class Cooldown extends Error {
  constructor(readonly reason:'subscription'|'budget'|'network',readonly until:number){
    super(reason+' unavailable until '+new Date(until).toISOString());
  }
}

// Read provider diagnostics only. Never parse the echoed CLI command or a successful model reply.
export function quotaError(error:unknown,now=Date.now()){
  if(error instanceof Cooldown)return error;
  if(!error||typeof error!=='object')return;
  const e=error as {stdout?:unknown;stderr?:unknown;code?:unknown};
  let info=String(e.stderr??'');
  try{
    const r=JSON.parse(String(e.stdout));
    info+=' '+JSON.stringify([r.error,r.outcome,r.stop_reason,r.exit_classification,r.message,r.exit_code?r.final_text:null]);
  }catch{info+=' '+String(e.stdout??'').slice(-4000);}
  if(/safety|policy violation|content flagged|authentication failed|unauthorized|forbidden/i.test(info))return;
  if(!/usage[_ -]limit|rate[_ -]limit|quota[_ -](exceeded|exhausted)|insufficient[_ -]quota|too many requests|out of credits|\b429\b|reached your .{0,30}limit/i.test(info))return;
  const epoch=info.match(/reset(?:s)?[_ -]?at["' :=]+(\d{10,13})\b/i)?.[1];
  const iso=info.match(/(?:reset(?:s)?[_ -]?at|retry[_ -]?at|try again at)["' :=]+(\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:\d\d))/i)?.[1];
  const seconds=info.match(/(?:retry[_ -]?after(?:[_ -]?seconds)?|resets?_in_seconds)["' :=]+(\d+)/i)?.[1];
  const duration=info.match(/(?:try again|reset[s]?|retry) in\s+((?:\d+\s*(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\s*)+)/i)?.[1];
  const delay=duration?[...duration.matchAll(/(\d+)\s*([hms])/gi)].reduce((sum,m)=>sum+Number(m[1])*({h:3600,m:60,s:1}[m[2].toLowerCase()]??1),0):Number(seconds);
  const reset=epoch?Number(epoch)*(epoch.length===10?1000:1):iso?Date.parse(iso):now+delay*1000;
  const until=reset>now && reset-now<=8*86400000?Math.max(now+30000,reset+15000):now+15*60000;
  return new Cooldown('subscription',until);
}
export function networkError(error:unknown,now=Date.now()){
  if(error instanceof Cooldown)return error.reason==='network'?error:undefined;
  if(!error||typeof error!=='object')return;
  const e=error as {code?:unknown;cause?:{code?:unknown};stderr?:unknown;stdout?:unknown;message?:unknown;name?:unknown};
  let diagnostics=[e.code,e.cause?.code,e.stderr,e.message,e.name].join(' ');
  try{
    const result=JSON.parse(String(e.stdout));
    if(result.exit_code!==0) diagnostics+=' '+JSON.stringify([result.error,result.stop_reason,result.exit_classification,result.message]);
  }catch{/* No structured provider failure. */}
  if(/authentication|unauthorized|forbidden|safety|policy violation|certificate/i.test(diagnostics))return;
  if(!/\b(?:ENETUNREACH|EHOSTUNREACH|EAI_AGAIN|ENOTFOUND|ECONNRESET|ECONNREFUSED|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET)\b|network (?:is )?(?:unreachable|unavailable|connection lost|error)|connection (?:reset|lost|refused)|temporary failure in name resolution|failed to (?:resolve host|connect to server)|socket hang up|fetch failed|TimeoutError/i.test(diagnostics))return;
  return new Cooldown('network',now+60000);
}
export function recoverableError(error:unknown,now=Date.now()){
  return quotaError(error,now)??networkError(error,now);
}
// Check only a public endpoint, no credentials or request data and no model usage.
export async function networkAvailable(fetcher:typeof fetch=fetch){
  try{await fetcher('https://chatgpt.com/',{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(5000)});return true;}
  catch{return false;}
}
export class DeadlineReached extends Error{
  constructor(){super('Fixed work window expired');}
}
export function deadlineReached(r:Run,now=Date.now()){
  return r.config.hours>0&&r.end!==undefined&&now>=r.end;
}
export function nextRetry(r:Run,until:number){
  return r.config.hours>0&&r.end!==undefined?Math.min(until,r.end):until;
}
export function hold(r:Run,error:Cooldown,now=Date.now()){
  r.wait={since:r.wait?.since??now,until:nextRetry(r,error.until),reason:error.reason};
  r.status=error.reason==='network'?'WAITING_FOR_NETWORK':'WAITING_FOR_LIMIT';
}
export function resumeClock(r:Run){
  // Waiting never extends the operator's fixed wall-clock window.
  delete r.wait;
}
export function uncertainRepair(r:Run){
  return r.events.some((event,i)=>event.task.startsWith('repair-')&&event.status==='RUNNING'&&!r.completed[event.task]&&
    !r.events.slice(i+1).some(next=>next.task===event.task&&['QUOTA_STOP','NETWORK_STOP'].includes(next.status)));
}
