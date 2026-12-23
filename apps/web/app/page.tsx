'use client';
import {useEffect,useState} from 'react';
import {ShieldCheck,Plus,Radio} from 'lucide-react';
import {download,errorMessage,listen,request,time,type Config,type Repository,type Run} from './data';
import {Overview,Comparison,Investigations,Repairs} from './views';
import {Network,Timeline} from './network';
import {Shift} from './shift';

const tabs=['Overview','Agent network','Comparison','Investigations','Repairs','Recovery','Morning report','Settings'];
export default function Page(){
  const [key,connect]=useState('');
  const [repo,setRepo]=useState<Repository>();
  const [runs,update]=useState<Run[]>([]);
  const [id,select]=useState('');
  const [tab,open]=useState(tabs[0]);
  const [error,fail]=useState('');
  const [modal,show]=useState(false);
  const [live,signal]=useState(false);
  const run=runs.find(r=>r.id===id)??runs[0];
  useEffect(()=>{
    if(!key)return;
    const controller=new AbortController();
    const active=()=>!controller.signal.aborted;
    async function refresh(){
      try{
        const data=await (await request(key,'runs',{signal:controller.signal})).json();
        if(active()){update(data);fail('');}
      }catch(e){if(active()) fail(errorMessage(e));}
    }
    request(key,'repository',{signal:controller.signal}).then(r=>r.json()).then(data=>{if(active())setRepo(data);}).catch(e=>{if(active())fail(errorMessage(e));});
    void refresh();
    void listen(key,controller.signal,()=>signal(true),refresh).catch(()=>undefined).finally(()=>{if(active())signal(false);});
    const timer=setInterval(()=>{
      void refresh();
      void request(key,'repository',{signal:controller.signal}).then(r=>r.json()).then(data=>{if(active())setRepo(data);}).catch(()=>undefined);
    },12000);
    return ()=>{clearInterval(timer);controller.abort();};
  },[key]);
  async function create(config:Config){
    const {id}=await (await request(key,'runs',{method:'POST',body:JSON.stringify(config)})).json();
    select(id);show(false);open('Overview');
    update(await (await request(key,'runs')).json());
  }
  async function saveHTML(){
    try{download(`${run.id}.html`,await (await request(key,`runs/${run.id}/report.html`)).blob());}catch(e){fail(errorMessage(e));}
  }
  const brand=<strong className="brand"><ShieldCheck/> NightGuard</strong>;
  if(!key) return <main className="login"><form className="panel" onSubmit={event=>{event.preventDefault();connect(String(new FormData(event.currentTarget).get('key')));}}>{brand}<h1>Release console</h1><p>Connect to your local NightGuard worker. The access key stays in this tab’s memory.</p><label>Operator key<input name="key" type="password" autoComplete="off" minLength={32} required/></label><button type="submit" className="primary">Connect</button></form></main>;
  function view(){
    if(tab==='Settings')return <section className="panel"><h2>Model usage · UTC day</h2>{repo?.budget&&<><p>{repo.budget.model} · Omega advice {repo.advisors?'enabled':'off'}</p><p>{repo.budget.reserved} of {repo.budget.limit} requests reserved · {repo.budget.requests} reported</p><p>{repo.budget.input} input tokens · {repo.budget.cached} cached · {repo.budget.output} output tokens</p><p>NightGuard only. Your subscription allowance is shared with other sessions.</p></>}<h2>Operator policy</h2><p>Configured in the worker’s YAML file. Integration flags indicate configuration, not verified health.</p><pre>{JSON.stringify(repo,null,2)}</pre></section>;
    if(!run)return <section className="panel"><h2>{repo?'No shifts yet':'Connecting…'}</h2><p>Choose two revisions to begin a rehearsal. Results appear here as the worker checkpoints each task.</p></section>;
    switch(tab){
      case 'Agent network':return <Network key={run.id} run={run}/>;
      case 'Comparison':return <Comparison run={run}/>;
      case 'Investigations':return <Investigations run={run}/>;
      case 'Repairs':return <Repairs run={run}/>;
      case 'Recovery':return <section className="panel"><Timeline events={run.events}/></section>;
      case 'Morning report':return <section className="panel"><div className="row"><button disabled={!run.report} onClick={()=>download(`${run.id}.md`,new Blob([run.report!]))}>Markdown</button><button disabled={!run.report} onClick={saveHTML}>HTML</button><button onClick={()=>download(`${run.id}.json`,new Blob([JSON.stringify(run,null,2)]))}>Private JSON</button></div><pre>{run.report??'Report not yet available.'}</pre></section>;
      default:return <Overview run={run} open={open}/>;
    }
  }
  return <div className="shell"><aside>{brand}<p>{repo?.name??'Connecting…'}</p><nav>{tabs.map(name=><button aria-current={tab===name?'page':undefined} key={name} onClick={()=>open(name)}>{name}</button>)}</nav><button onClick={()=>{connect('');update([]);select('');setRepo(undefined);show(false);signal(false);fail('');}}>Disconnect</button></aside>
    <main><header className="row"><div><small><Radio size={14}/> {live?'Event stream':'Polling'} · {run?.status??'No shift'}</small><h1>{tab}</h1></div><button className="primary" disabled={!repo} onClick={()=>show(true)}><Plus size={16}/> Start night shift</button></header>
    {run?.wait&&<p role="status">Waiting for {run.wait.reason} availability. Automatic retry at {new Date(run.wait.until).toLocaleString()}.</p>}
    {error&&<p role="alert">{error}</p>}{run&&<select aria-label="Shift" value={run.id} onChange={e=>select(e.target.value)}>{runs.map(item=><option value={item.id} key={item.id}>{time(item.created)} · {item.config.candidate} · {item.status}</option>)}</select>}
    {view()}{repo&&modal&&<Shift repo={repo} close={()=>show(false)} create={create}/>}</main></div>;
}
