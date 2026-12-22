import { Background, Controls, MarkerType, ReactFlow, type Edge, type Node } from '@xyflow/react';
import { useMemo, useState } from 'react';
import { elapsed, time, tone, type Execution, type Run } from './data';

export function Timeline({ events }: { events: Execution[] }) {
  return events.length ? <ol className="timeline">{events.map((event, index) =>
    <li key={`${event.time}-${index}`}><time dateTime={event.time}>{time(event.time)}</time><strong>{event.task}</strong>
      <span className="muted">Try {event.attempt}</span><span className={`badge ${tone(event.status)}`}>{event.status}</span></li>)}</ol> : <p>Waiting for the first event.</p>;
}

export function Network({ run }: { run: Run }) {
  const [focus, setFocus] = useState('');
  const { nodes, edges, groups } = useMemo(() => {
    const groups = new Map<string, Execution[]>();
    for (const event of run.events) {
      const list = groups.get(event.task) ?? [];
      list.push(event);
      groups.set(event.task, list);
    }
    const nodes: Node[] = [];
    const edges: Edge[] = [];
    for (const [task, events] of groups) {
      const index = nodes.length;
      const row = Math.floor(index / 3);
      const status = events.at(-1)!.status;
      nodes.push({ id: task, position: { x: (row % 2 ? 2 - index % 3 : index % 3) * 245, y: row * 160 },
        className: `stage ${tone(status)}`, data: { label: <><strong>{task}</strong><span>{status}</span></> },
        ariaLabel: `${task} · ${status}` });
      if (index) edges.push({ id: `order-${index}`, source: nodes[index - 1].id, target: task,
        type: 'smoothstep', animated: status === 'RUNNING', markerEnd: { type: MarkerType.ArrowClosed } });
    }
    return { nodes, edges, groups };
  }, [run.events]);
  const task = focus || nodes.at(-1)?.id;
  if (!task) return <p className="panel">The network appears once the worker records a task.</p>;
  const history = groups.get(task) ?? [];
  return <>
    <section className="panel"><h2>Execution map</h2><p>Arrows show when tasks first appeared, not dependency or concurrency claims. Select a task for its history.</p>
      <div className="graph"><ReactFlow key={nodes.length} nodes={nodes} edges={edges} colorMode="dark" fitView fitViewOptions={{ padding: 0.2, maxZoom: 1.25 }}
        nodesDraggable={false} nodesConnectable={false} onNodeClick={(_, node) => setFocus(node.id)} minZoom={0.1}>
        <Background gap={18}/><Controls showInteractive={false}/>
      </ReactFlow></div>
    </section>
    <section className="panel"><div className="row"><h2>{task}</h2>
      <select aria-label="Inspect task" value={task} onChange={event => setFocus(event.target.value)}>{nodes.map(node => <option key={node.id}>{node.id}</option>)}</select></div>
      <p>Recorded span · {elapsed(history)}</p><Timeline events={history}/>
      <h3>Recorded output</h3><pre>{JSON.stringify(run.results[task], null, 2) ?? 'No output recorded.'}</pre>
    </section>
  </>;
}
