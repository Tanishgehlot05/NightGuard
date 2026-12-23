export const checks = {
  unit: ['Node tests','Repository test suite'],
  differential: ['Differential','Compare generated inputs across revisions'],
  replay: ['ReplayGuard', 'Historical incident sequences'],
  compatibility: ['TimeMachine', 'Previous API contracts'],
  mutation: ['TestForge', 'Mutation analysis'],
  resilience: ['ShadowDeploy', 'Latency and reliability'],
};
export interface Config {
  stable: string;
  candidate: string;
  hours: number;
  attempts: number;
  parallel: number;
  checks: string[];
  start: string;
}
export interface Repository { attempts:number; parallel:number; advisors:boolean; budget:{model:string;reserved:number;limit:number;requests:number;input:number;output:number;cached:number}; checks: string[]; name: string; refs: string[]; repair: boolean; sonar: boolean }
export interface Execution { time: string; task: string; status: string; attempt: number }
export interface Run {
  wait?:{until:number;reason:string};
  id: string;
  status: string;
  created: string;
  config: Config;
  events: Execution[];
  results: Record<string, unknown>;
  report?: string;
}
export interface Finding { source: string; severity: string; title: string; evidence: string }
export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
export const text = (value: unknown, empty = 'Not available') => typeof value === 'string' && value ? value : empty;
export function findings(value: unknown): Finding[] {
  const items = record(value).findings;
  if (!Array.isArray(items)) return [];
  return items.map(item => {
    const { source, severity, title, evidence } = record(item);
    return { source: text(source), severity: text(severity), title: text(title), evidence: text(evidence) };
  });
}
export function time(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' }) : 'Unknown time';
}
export function elapsed(events: Execution[]) {
  const times = events.map(event => Date.parse(event.time)).filter(Number.isFinite);
  if (times.length < 2) return '—';
  const seconds = Math.round((Math.max(...times) - Math.min(...times)) / 1000);
  return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m ${seconds % 60}s`;
}
export function tone(status: string) {
  switch (status.toUpperCase()) {
    case 'OK': case 'READY': case 'COMPLETED': case 'PASSED': return 'good';
    case 'FAILED': case 'ERROR': case 'REJECTED': case 'BLOCKED': case 'CRITICAL': return 'bad';
    case 'RUNNING': case 'CHECKPOINTED': case 'RECOVERED': return 'active';
    case 'WAITING': case 'WARNING': case 'HOLD': case 'READY WITH WARNINGS': case 'ESCALATED': case 'RETRYING': return 'warn';
    default: return '';
  }
}
export async function request(key: string, path: string, options: RequestInit = {}) {
  const response = await fetch(`/api/${path}`, {
    ...options, cache: 'no-store', redirect: 'error', credentials: 'omit',
    headers: { Authorization: `Bearer ${key}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (response.status === 401 || response.status === 403) throw new Error('Access denied. Disconnect and check the runtime access key.');
  if (!response.ok) throw new Error(`Request failed (${response.status}). Check the API and shift configuration.`);
  return response;
}
export async function listen(key: string, signal: AbortSignal, connected: () => void, refresh: () => void) {
  const response = await request(key, 'events', { signal });
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) return;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  connected();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const chunk = await reader.read();
      if (chunk.done) break;
      const lines = (buffer + chunk.value).split('\n');
      buffer = lines.pop() ?? '';
      if (lines.some(line => line.trim() === 'data: refresh')) refresh();
    }
  } finally {
    reader.releaseLock();
  }
}
export function download(name: string, body: Blob) {
  const href = URL.createObjectURL(body);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}
export function errorMessage(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError) ? error.message : 'Unable to reach the API. Check the local service.';
}
