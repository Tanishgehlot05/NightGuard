import type {Run} from './journal.js';

export class Cooldown extends Error {
  constructor(readonly reason:'subscription'|'budget',readonly until:number){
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
export function hold(r:Run,error:Cooldown,now=Date.now()){
  r.wait={since:now,until:error.until,reason:error.reason};
  r.status='WAITING_FOR_LIMIT';
}
export function resumeClock(r:Run,now=Date.now()){
  if(!r.wait)return;
  if(r.end&&r.config.hours>0)r.end+=Math.max(0,now-r.wait.since);
  delete r.wait;
}
export function uncertainRepair(r:Run){
  return r.events.some((event,i)=>event.task.startsWith('repair-')&&event.status==='RUNNING'&&!r.completed[event.task]&&
    !r.events.slice(i+1).some(next=>next.task===event.task&&next.status==='QUOTA_STOP'));
}
