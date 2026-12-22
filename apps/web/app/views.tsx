import { useState } from 'react';
import { Activity, ArrowUpRight, FileSearch, GitCommitHorizontal, Search } from 'lucide-react';
import { elapsed, findings, record, text, time, tone, type Run } from './data';
import { Timeline } from './network';

function Badge({ value }: { value: unknown }) {
  const label = text(value, 'Not reported');
  return <span className={`badge ${tone(label)}`}>{label}</span>;
}
function Evidence({ value, label }: { value: unknown; label: string }) {
  return <details><summary>{label}</summary><pre>{JSON.stringify(value, null, 2)}</pre></details>;
}
function Readiness({ run }: { run: Run }) {
  const decision = record(run.results.decision);
  return <section className="panel readiness"><div className="row"><small>Release readiness</small><Activity size={19}/></div>
    <h2 className={`verdict ${tone(text(decision.original))}`}>{text(decision.original, 'Awaiting evidence')}</h2>
    <p>Original candidate · <code>{run.config.candidate}</code></p>
    <div className="triple">{[['Proposed patch', decision.proposed], ['Merged release', decision.merged], ['SonarQube gate', decision.gate]].map(([name, value]) => <div key={String(name)}><small>{String(name)}</small>
      {value !== null && typeof value === 'object' ? <Evidence value={value} label="View result"/> : <Badge value={value}/>}</div>)}</div>
    {run.results.decision != null && <Evidence value={decision} label="Decision evidence"/>}
  </section>;
}
export function Overview({ run, open }: { run: Run; open: (tab: string) => void }) {
  const latest = new Map(run.events.map(event => [event.task, event.status]));
  const active = [...latest].filter(([, status]) => status === 'RUNNING').map(([name]) => name);
  const complete = [...latest.values()].filter(status => status === 'COMPLETED').length;
  const issues = findings(run.results.diagnosis);
  return <><Readiness run={run}/>
    <div className="triple stats">
      <button onClick={() => open('Agent network')}><small>Completed tasks <ArrowUpRight size={15}/></small><strong>{complete} / {latest.size}</strong><span>Of observed tasks</span></button>
      <button onClick={() => open('Investigations')}><small>Findings <ArrowUpRight size={15}/></small><strong>{Array.isArray(record(run.results.diagnosis).findings) ? issues.length : '—'}</strong><span>{issues.length ? `${issues.filter(item => item.severity === 'critical').length} critical` : 'From diagnosis'}</span></button>
      <button onClick={() => open('Recovery')}><small>Recorded span <ArrowUpRight size={15}/></small><strong>{elapsed(run.events)}</strong><span>First to latest event</span></button>
    </div>
    <section className="panel"><div className="row"><h2>Recent activity</h2><button className="subtle" onClick={() => open('Recovery')}>All events <ArrowUpRight size={14}/></button></div>
      <p>Last reported running · {active.join(', ') || 'None'}</p><Timeline events={run.events.slice(-6).reverse()}/>
    </section><section className="panel"><h2>Shift parameters</h2><ConfigList run={run}/></section>
  </>;
}
function ConfigList({ run }: { run: Run }) {
  const { config } = run;
  return <dl>{Object.entries({ 'Run ID': run.id, 'Scheduled start': time(config.start), 'Monitoring': config.hours ? `${config.hours}h` : 'Single run', 'Investigations': config.checks.join(', '), 'Parallel jobs': config.parallel, 'Repair limit': config.attempts }).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}
export function Comparison({ run }: { run: Run }) {
  const intel = record(run.results.intelligence);
  const files = Array.isArray(intel.files) ? intel.files : null;
  return <><div className="pair">{(['stable', 'candidate'] as const).map(side => {
    const result = record(run.results[side]);
    const samples = Array.isArray(result.latencies) ? result.latencies.filter((value): value is number => typeof value === 'number' && Number.isFinite(value)) : [];
    const mean = samples.reduce((sum, ms) => sum + ms, 0) / samples.length;
    return <section key={side} className="panel"><small>{side}</small><h2>{run.config[side]}</h2>
      <p className="mono"><GitCommitHorizontal size={16}/> {text(intel[side], 'Unresolved')}</p>
      <dl><div><dt>Tests</dt><dd><Badge value={typeof result.tests === 'boolean' ? result.tests ? 'PASSED' : 'FAILED' : undefined}/></dd></div>
        <div><dt>Mean latency</dt><dd>{samples.length ? `${mean.toFixed(1)} ms` : '—'}</dd></div>
        <div><dt>Latency samples</dt><dd>{samples.length}</dd></div></dl>
      {findings(result).map((item, i) => <article key={i}><Badge value={item.severity}/><h3>{item.title}</h3><pre>{item.evidence}</pre></article>)}
      {run.results[side] != null && <Evidence label="Full environment results" value={result}/>}
    </section>;
  })}</div><section className="panel"><h2>Changed files</h2><pre>{files ? files.join('\n') || 'No changes.' : 'Awaiting repository intelligence.'}</pre></section></>;
}
export function Investigations({ run }: { run: Run }) {
  const [query, search] = useState('');
  const [filter, select] = useState('');
  const items = findings(run.results.diagnosis);
  const visible = items.filter(item => (!filter || item.severity === filter) && Object.values(item).join(' ').toLowerCase().includes(query.toLowerCase()));
  return <section className="panel"><div className="row"><label className="inline grow"><Search size={16}/><input type="search" value={query} onChange={event => search(event.target.value)} placeholder="Search findings and evidence" aria-label="Search findings"/></label>
    <select aria-label="Filter severity" value={filter} onChange={event => select(event.target.value)}><option value="">All severities</option>{Array.from(new Set(items.map(item => item.severity))).map(s => <option key={s}>{s}</option>)}</select></div>
    {!visible.length && <p><FileSearch size={16}/> {Array.isArray(record(run.results.diagnosis).findings) ? 'No matching findings.' : 'Diagnosis not yet available.'}</p>}
    {visible.map((item, index) => <article key={index}><div className="row"><small>{item.source}</small><Badge value={item.severity}/></div><h3>{item.title}</h3><pre>{item.evidence}</pre></article>)}
    {Object.entries(run.results).map(([task, value]) => <Evidence key={task} label={`${task} · output`} value={value}/>)}
  </section>;
}
export function Repairs({ run }: { run: Run }) {
  const related = (name: string) => /^(repair|verify|sonar|pr\b|pull[-_]?request)/i.test(name);
  const results = Object.entries(run.results).filter(([name]) => related(name));
  return <><Readiness run={run}/><section className="panel"><h2>Repair and verification</h2>
    <p>Attempt limit · {run.config.attempts || 'Repairs disabled'}</p>
    {results.length ? results.map(([name, value]) => <Evidence key={name} label={name} value={value}/>) : <p>No repair artifacts recorded.</p>}
    <Timeline events={run.events.filter(event => related(event.task))}/></section></>;
}
