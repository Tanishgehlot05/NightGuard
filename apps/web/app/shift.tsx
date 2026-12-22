import { ArrowRight, Clock3, GitBranch, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { checks, errorMessage, type Config, type Repository } from './data';

interface Props {
  repo: Repository;
  close: () => void;
  create: (config: Config) => Promise<void>;
}

export function Shift({ repo, close, create }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(repo.checks);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [scheduled, setScheduled] = useState(false);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? '');
    const start = scheduled ? new Date(field('start')) : new Date();
    if (scheduled && !(start.getTime() > Date.now())) return setError('Select a future local time.');
    if (!selected.length) return setError('Choose at least one investigation.');
    if (field('stable') === field('candidate')) return setError('Choose two different references.');
    setBusy(true);
    setError('');
    try {
      await create({ stable: field('stable'), candidate: field('candidate'), checks: selected,
        parallel: Number(field('parallel')), attempts: Number(field('attempts')),
        hours: Number(field('hours')), start: start.toISOString() });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }
  return <dialog ref={dialog} aria-labelledby="shift-title" onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={submit}>
      <div className="row"><div><small>New rehearsal</small><h2 id="shift-title">Start night shift</h2></div>
        <button type="button" aria-label="Close" className="subtle" disabled={busy} onClick={close}><X size={18}/></button></div>
      <p className="mono"><GitBranch size={14}/> {repo.name}</p>
      <div className="pair">
        {['stable', 'candidate'].map((name, index) => <label key={name}>{index ? 'Candidate' : 'Stable reference'}
          <select name={name} defaultValue="" required><option disabled value="">Select ref</option>
            {repo.refs.map(ref => <option key={ref}>{ref}</option>)}
          </select></label>)}
      </div>
      <fieldset><legend>Investigations</legend><div className="pair">
        {Object.entries(checks).filter(([id])=>repo.checks.includes(id)).map(([id, [name, description]]) => <label key={id} className="option">
          <input type="checkbox" checked={selected.includes(id)} onChange={event => setSelected(event.target.checked ? [...selected, id] : selected.filter(item => item !== id))}/>
          <span>{name}<span className="muted">{description}</span></span></label>)}
      </div></fieldset>
      <div className="triple">
        <label>Monitor for<select name="hours" defaultValue="0">
          <option value="0">Single run</option>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}h</option>)}
        </select></label>
        <label>Parallel jobs<select name="parallel" defaultValue="1"><option>1</option>{repo.parallel>1&&<option>2</option>}</select></label>
        <label>Repair attempts<select name="attempts" defaultValue="0" disabled={!repo.repair}><option value="0">Off</option>{Array.from({length:repo.attempts},(_,i)=><option key={i}>{i+1}</option>)}</select></label>
      </div>
      <p className="muted"><ShieldCheck size={15}/> {repo.repair ? 'Repairs require independent verification. No automatic merges.' : 'Repairs are disabled on this worker.'}</p>
      <label className="inline"><input type="checkbox" checked={scheduled} onChange={event => setScheduled(event.target.checked)}/><Clock3 size={15}/> Schedule for later</label>
      {scheduled && <label>Start time · {Intl.DateTimeFormat().resolvedOptions().timeZone}<input type="datetime-local" name="start" required/></label>}
      {error && <p role="alert">{error}</p>}
      <button className="primary full" type="submit" disabled={busy || repo.refs.length < 2}>{busy ? 'Submitting…' : scheduled ? 'Schedule night shift' : 'Start night shift'} <ArrowRight size={16}/></button>
      {repo.refs.length < 2 && <p role="alert">The repository needs at least two references.</p>}
    </form>
  </dialog>;
}
