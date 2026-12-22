// Keep this module dependency-free: the compiled file also runs in the Node sandbox.
import { isDeepStrictEqual } from 'node:util';

export type Finding = {
  source: string;
  severity: 'critical' | 'warning' | 'error';
  title: string;
  evidence: string;
};

type ObjectMap = Record<string, unknown>;
type Request = (method: string, path: string, body?: unknown) => Promise<{
  status: number;
  body: unknown;
  ms: number;
}>;

function isMap(value: unknown): value is ObjectMap {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function record(value: unknown, label: string): ObjectMap {
  if (!isMap(value)) throw new TypeError(`Invalid ${label}: expected object`);
  return value;
}

function list(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new TypeError(`Invalid ${label}: expected array`);
  return value;
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value)) {
    throw new TypeError(`Invalid ${label}: expected single-line text`);
  }
  return value;
}

function httpStatus(status: unknown): number {
  if (typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599) {
    throw new TypeError('Invalid HTTP status');
  }
  return status;
}

function milliseconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new TypeError('Invalid latency');
  }
  return value;
}

const methods = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head']);

function parseStep(input: unknown) {
  const step = record(input, 'step');
  const method = text(step.method, 'method').toUpperCase();
  if (!methods.has(method.toLowerCase())) throw new TypeError('Unsupported HTTP method');
  const path = text(step.path, 'path');
  // Only origin-relative URLs. The caller must also pin its origin and disable redirects.
  if (!path.startsWith('/') || path.startsWith('//') || /[\\#\s]/.test(path)
    || new URL(path, 'http://localhost').origin !== 'http://localhost') {
    throw new TypeError('Expected an origin-relative path');
  }
  const expect = step.expect === undefined ? {} : record(step.expect, 'expect');
  return { method, path, body: step.body, status: httpStatus(step.status), expect };
}

function parseIncidents(input: unknown) {
  const ids = new Set<string>();
  return list(input, 'incidents').map((value) => {
    const item = record(value, 'incident');
    const id = text(item.id, 'incident ID');
    if (!/^[\w.:-]{1,128}$/.test(id) || ids.has(id)) throw new TypeError('Invalid or duplicate incident ID');
    ids.add(id);
    for (const field of ['description', 'resolution']) {
      const value = item[field];
      if (typeof value !== 'string' || !value.trim()) throw new TypeError(`Invalid ${field}`);
    }
    const steps = list(item.steps, 'steps').map(parseStep);
    if (!steps.length) throw new TypeError('Incident must have steps');
    return { id, steps };
  });
}

function mismatches(body: unknown, expected: ObjectMap) {
  return Object.keys(expected).filter((key) => !isMap(body) || !Object.hasOwn(body, key)
    || !isDeepStrictEqual(body[key], expected[key]));
}

export async function replay(incidents: unknown, request: Request): Promise<{ findings: Finding[]; latencies: number[] }> {
  const findings: Finding[] = [];
  const latencies: number[] = [];
  // Parse the entire manifest before the first state-changing request.
  for (const { id, steps } of parseIncidents(incidents)) {
    for (const [index, step] of steps.entries()) {
      const result = await request(step.method, step.path, step.body);
      latencies.push(milliseconds(result.ms));
      const status = httpStatus(result.status);
      const fields = mismatches(result.body, step.expect);
      if (status !== step.status || fields.length) {
        findings.push({
          source: 'ReplayGuard', severity: 'critical', title: `${id} · step ${index + 1} failed`,
          evidence: `${step.method} ${step.path.split('?')[0]}: expected HTTP ${step.status}, got ${status}`
            + (fields.length ? `; mismatched keys: ${JSON.stringify(fields)}` : ''),
        });
      }
    }
  }
  return { findings, latencies };
}

function member(object: ObjectMap, key: string) {
  return Object.hasOwn(object, key) ? object[key] : undefined;
}

function optionalMap(value: unknown): ObjectMap {
  return value === undefined ? {} : record(value, 'OpenAPI object');
}

// Only resolve document-local references. Never fetch a target-supplied URL.
function resolve(spec: ObjectMap, input: unknown): ObjectMap {
  let value = optionalMap(input);
  const refs = new Set<string>();
  while (value.$ref !== undefined) {
    const ref = text(value.$ref, '$ref');
    if (!ref.startsWith('#/') || refs.has(ref)) throw new TypeError('External or cyclic OpenAPI reference');
    refs.add(ref);
    value = ref.slice(2).split('/').reduce<ObjectMap>((object, token) => {
      const key = decodeURIComponent(token).replaceAll('~1', '/').replaceAll('~0', '~');
      return record(member(object, key), 'OpenAPI reference');
    }, spec);
  }
  return value;
}

// Merge object fields from local allOf members without mutating the documents.
function combinedSchema(spec: ObjectMap, input: ObjectMap, cache: WeakMap<ObjectMap, ObjectMap>, ancestors = new Set<ObjectMap>()): ObjectMap {
  if (input.allOf === undefined) return input;
  const cached = cache.get(input);
  if (cached) return cached;
  if (ancestors.has(input) || ancestors.size > 32) throw new TypeError('Cyclic or too deep allOf');
  ancestors.add(input);
  const fields = new Map<string, unknown>();
  const required = requiredKeys(input);
  let type = input.type;
  for (const item of list(input.allOf, 'allOf')) {
    const child = combinedSchema(spec, resolve(spec, item), cache, ancestors);
    type ??= child.type;
    for (const name of requiredKeys(child)) required.add(name);
    for (const [name, field] of Object.entries(optionalMap(child.properties))) fields.set(name, field);
  }
  ancestors.delete(input);
  for (const [name, field] of Object.entries(optionalMap(input.properties))) fields.set(name, field);
  const merged = { type, required: [...required], properties: Object.fromEntries(fields), items: input.items };
  cache.set(input, merged);
  return merged;
}

function requiredKeys(schema: ObjectMap) {
  return new Set(list(schema.required ?? [], 'required').map((item) => text(item, 'field')));
}

function parameters(spec: ObjectMap, path: ObjectMap, operation: ObjectMap) {
  const result = new Map<string, ObjectMap>();
  for (const group of [path, operation]) {
    for (const input of list(group.parameters ?? [], 'parameters')) {
      const param = resolve(spec, input);
      result.set(`${text(param.in, 'location')}:${text(param.name, 'name')}`, param);
    }
  }
  return result;
}

type Direction = 'request' | 'response';

class ContractDiff {
  readonly findings: Finding[] = [];
  private readonly before: ObjectMap;
  private readonly after: ObjectMap;
  private readonly oldSchemas = new WeakMap<ObjectMap, ObjectMap>();
  private readonly newSchemas = new WeakMap<ObjectMap, ObjectMap>();
  private readonly stack: [ObjectMap, ObjectMap][] = [];
  private remaining = 20000;

  constructor(before: ObjectMap, after: ObjectMap) {
    this.before = before;
    this.after = after;
  }

  private issue(title: string, evidence: string) {
    this.findings.push({ source: 'TimeMachine', severity: 'error', title, evidence });
  }

  private fields(location: string, left: ObjectMap, right: ObjectMap, direction: Direction) {
    const oldFields = optionalMap(left.properties);
    const newFields = optionalMap(right.properties);
    const oldRequired = requiredKeys(left);
    const newRequired = requiredKeys(right);
    for (const name of newRequired) {
      if (direction === 'request' && !oldRequired.has(name)) this.issue('New required field', `${location}.${name}`);
    }
    for (const [name, value] of Object.entries(oldFields)) {
      const path = `${location}.${name}`;
      if (!Object.hasOwn(newFields, name)) {
        this.issue('Removed field', path);
        continue;
      }
      if (direction === 'response' && oldRequired.has(name) && !newRequired.has(name)) {
        this.issue('Response field no longer guaranteed', path);
      }
      this.schema(path, value, newFields[name], direction);
    }
  }

  private schema(location: string, before: unknown, after: unknown, direction: Direction) {
    if (--this.remaining < 0 || this.stack.length > 100) throw new RangeError('OpenAPI traversal limit exceeded');
    const left = combinedSchema(this.before, resolve(this.before, before), this.oldSchemas);
    const right = combinedSchema(this.after, resolve(this.after, after), this.newSchemas);
    if (this.stack.some(([old, next]) => old === left && next === right)) return;
    this.stack.push([left, right]);
    if (!isDeepStrictEqual(left.type, right.type)) {
      this.issue('Schema type changed', `${location}: ${JSON.stringify(left.type)} → ${JSON.stringify(right.type)}`);
    }
    this.fields(location, left, right, direction);
    if (left.items !== undefined || right.items !== undefined) {
      this.schema(`${location}[]`, left.items, right.items, direction);
    }
    this.stack.pop();
  }

  private content(location: string, before: unknown, after: unknown, direction: Direction) {
    const left = resolve(this.before, before);
    const right = resolve(this.after, after);
    if (direction === 'request' && right.required === true && left.required !== true) {
      this.issue('Request body now required', location);
    }
    const oldTypes = optionalMap(left.content);
    const newTypes = optionalMap(right.content);
    for (const media of Object.keys(oldTypes)) {
      const path = `${location} ${media}`;
      if (!Object.hasOwn(newTypes, media)) this.issue('Removed content type', path);
      else {
        this.schema(path, optionalMap(member(oldTypes, media)).schema, optionalMap(newTypes[media]).schema, direction);
      }
    }
  }

  private operation(location: string, method: string, oldPath: ObjectMap, newPath: ObjectMap) {
    const oldOperation = record(oldPath[method], 'operation');
    const newOperation = record(newPath[method], 'operation');
    const previous = parameters(this.before, oldPath, oldOperation);
    for (const [key, param] of parameters(this.after, newPath, newOperation)) {
      const prior = previous.get(key);
      if (param.required === true && prior?.required !== true) this.issue('New required parameter', `${location} ${key}`);
      if (prior) this.schema(`${location} ${key}`, prior.schema, param.schema, 'request');
    }
    this.content(`${location} request`, oldOperation.requestBody, newOperation.requestBody, 'request');
    const responses = optionalMap(newOperation.responses);
    for (const [code, response] of Object.entries(optionalMap(oldOperation.responses))) {
      const path = `${location} response ${code}`;
      if (!Object.hasOwn(responses, code)) this.issue('Removed response', path);
      else this.content(path, response, responses[code], 'response');
    }
  }

  compare() {
    const oldPaths = record(this.before.paths, 'paths');
    const newPaths = record(this.after.paths, 'paths');
    for (const [path, value] of Object.entries(oldPaths)) {
      const oldPath = resolve(this.before, value);
      const newPath = resolve(this.after, member(newPaths, path));
      for (const method of [...methods, 'trace']) {
        if (!Object.hasOwn(oldPath, method)) continue;
        const location = `${method.toUpperCase()} ${path}`;
        if (!Object.hasOwn(newPath, method)) this.issue('Removed endpoint', location);
        else this.operation(location, method, oldPath, newPath);
      }
    }
    return this.findings;
  }
}

export function compatibility(before: unknown, after: unknown): Finding[] {
  return new ContractDiff(record(before, 'stable spec'), record(after, 'candidate spec')).compare();
}

const mutantStatuses = new Set(['Killed', 'Survived', 'Timeout', 'NoCoverage', 'RuntimeError', 'CompileError', 'Ignored', 'Pending']);

function mutantFinding(file: string, input: unknown): Finding | undefined {
  const mutant = record(input, 'mutant');
  const status = text(mutant.status, 'mutant status');
  if (!mutantStatuses.has(status)) throw new TypeError('Unknown mutation status');
  if (['Killed', 'Timeout', 'Ignored'].includes(status)) return;
  const location = record(mutant.location, 'location');
  const { line } = record(location.start, 'start');
  if (typeof line !== 'number' || !Number.isSafeInteger(line) || line < 1) throw new TypeError('Invalid mutant line');
  const name = text(mutant.mutatorName, 'mutator name');
  const id = text(mutant.id, 'mutant ID');
  const titles: Record<string, string> = {
    Survived: 'Surviving mutant: review test gap or equivalent behaviour',
    NoCoverage: 'Mutated code was not covered',
  };
  return {
    source: 'TestForge', severity: 'warning', title: titles[status] ?? 'Mutation could not be evaluated',
    evidence: `${file}:${line} · ${name} · mutant ${id} (${status})`,
  };
}

export function mutations(report: unknown): Finding[] {
  const files = record(record(report, 'Stryker report').files, 'files');
  const findings: Finding[] = [];
  for (const [file, value] of Object.entries(files)) {
    const mutants = list(record(value, 'file').mutants, 'mutants');
    for (const mutant of mutants) {
      const finding = mutantFinding(text(file, 'filename'), mutant);
      if (finding) findings.push(finding);
    }
  }
  return findings;
}

function p95(values: number[]) {
  const sorted = values.map(milliseconds).sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.95) - 1]!;
}

export function performance(stable: number[], candidate: number[]): Finding[] {
  if (!stable.length || !candidate.length || stable.length !== candidate.length) {
    return [{ source: 'ShadowDeploy', severity: 'warning', title: 'Latency comparison unavailable',
      evidence: `Unpaired sample counts: stable ${stable.length}, candidate ${candidate.length}` }];
  }
  const before = p95(stable);
  const after = p95(candidate);
  // Require both relative and absolute deterioration to filter out timer jitter.
  if (after - before < 50 || after < before * 1.25) return [];
  return [{ source: 'ShadowDeploy', severity: 'warning', title: 'Higher p95 latency',
    evidence: `Stable ${before} ms → candidate ${after} ms; ${stable.length} samples each (nearest rank)` }];
}
