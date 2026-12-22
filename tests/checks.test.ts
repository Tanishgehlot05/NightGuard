import { describe, expect, it, vi } from 'vitest';
import { compatibility, mutations, performance, replay } from '../packages/checks/index.js';

function spec() {
  const ref = { $ref: '#/components/schemas/Order' };
  const json = { content: { 'application/json': { schema: { type: 'array', items: ref } } } };
  const post = {
    parameters: [{ in: 'header', name: 'Idempotency-Key', required: false }],
    requestBody: { content: { 'application/json': { schema: {
      type: 'object', required: ['sku'], properties: { sku: { type: 'string' }, units: { type: 'integer' } },
    } } } },
    responses: { 200: json },
  };
  const Order = { type: 'object', required: ['id'], properties: { id: { type: 'string' }, parent: ref } };
  return { openapi: '3.0.3', paths: { '/orders': { post } }, components: { schemas: { Order } } };
}

describe('TimeMachine', () => {
  it('compares nested response properties through recursive component refs', () => {
    const next = spec();
    expect(compatibility(spec(), next)).toEqual([]);
    next.components.schemas.Order.properties.id.type = 'number';
    next.components.schemas.Order.required = [];
    Reflect.deleteProperty(next.components.schemas.Order.properties, 'parent');
    const findings = compatibility(spec(), next);
    expect(findings.map((finding) => finding.title)).toEqual([
      'Response field no longer guaranteed', 'Schema type changed', 'Removed field',
    ]);
    expect(findings[1]?.evidence).toContain('POST /orders response 200 application/json[].id');
  });

  it('distinguishes required client inputs from additive changes', () => {
    const next = spec();
    const post = next.paths['/orders'].post;
    post.requestBody.content['application/json'].schema.required.push('units');
    post.parameters[0]!.required = true;
    expect(compatibility(spec(), next).map((item) => item.title)).toEqual([
      'New required parameter', 'New required field',
    ]);
    expect(compatibility(next, spec())).toEqual([]);
  });

  it('follows composed request contracts without flagging new optional media types', () => {
    const next = spec();
    const content = next.paths['/orders'].post.requestBody.content;
    Reflect.set(content, 'text/plain', { schema: { type: 'string' } });
    expect(compatibility(spec(), next)).toEqual([]);
    const schema = content['application/json'].schema;
    Reflect.set(content['application/json'], 'schema', { allOf: [schema, { required: ['units'] }] });
    expect(compatibility(spec(), next).map((item) => item.title)).toEqual(['New required field']);
  });

  it('detects removed operations, status codes and content types', () => {
    expect(compatibility(spec(), { paths: {} })[0]?.evidence).toEqual('POST /orders');
    const next = spec();
    const responses = next.paths['/orders'].post.responses;
    Reflect.deleteProperty(responses[200].content, 'application/json');
    expect(compatibility(spec(), next)[0]?.title).toBe('Removed content type');
    Reflect.deleteProperty(responses, 200);
    expect(compatibility(spec(), next)[0]?.title).toBe('Removed response');
  });

  it('never follows external references or treats malformed input as a clean check', () => {
    expect(() => compatibility({}, spec())).toThrow('paths');
    const next = spec();
    next.components.schemas.Order.properties.parent.$ref = 'file:///secrets';
    expect(() => compatibility(spec(), next)).toThrow('reference');
  });
});

describe('TestForge', () => {
  const report = (...statuses: string[]) => ({ files: { 'src/cart.ts': {
    mutants: statuses.map((status, index) => ({ id: String(index), mutatorName: 'EqualityOperator',
      location: { start: { line: 8, column: 0 } }, status })),
  } } });

  it('separates surviving and uncovered mutants from defects', () => {
    const findings = mutations(report('Survived', 'Killed', 'NoCoverage', 'Timeout', 'Ignored'));
    expect(findings).toHaveLength(2);
    expect(findings.every((item) => item.severity === 'warning')).toBe(true);
    expect(findings[0]?.evidence).toContain('src/cart.ts:8');
    expect(findings[1]?.evidence).toContain('NoCoverage');
  });

  it('flags inconclusive results and rejects malformed reports', () => {
    expect(mutations(report('Pending', 'RuntimeError', 'CompileError'))).toHaveLength(3);
    expect(() => mutations(report('invalid'))).toThrow('status');
    expect(() => mutations(null)).toThrow('report');
  });
});

describe('ShadowDeploy', () => {
  it('uses nearest-rank p95 without mutating timings and requires both thresholds', () => {
    const baseline = [1000, ...Array<number>(19).fill(200)];
    expect(performance(baseline, Array<number>(20).fill(250))[0]?.evidence).toContain('200 ms');
    expect(baseline[0]).toBe(1000);
    expect(performance([1000], [1100])).toEqual([]);
    expect(performance([1], [30])).toEqual([]);
  });

  it('does not present missing measurements as no regression', () => {
    expect(performance([], [1])[0]?.title).toContain('unavailable');
    expect(() => performance([0], [-1])).toThrow('latency');
  });
});

const incident = {
  id: 'cart-1', description: 'Retry', resolution: 'Reuse the result',
  steps: [
    { method: 'post', path: '/orders?api_key=secret', body: { sku: 'a' }, status: 201 },
    { method: 'GET', path: '/orders', status: 200, expect: { count: 1, items: [{ sku: 'a' }] } },
  ],
};

describe('ReplayGuard', () => {
  it('replays in order, records real durations and checks top-level keys deeply', async () => {
    const request = vi.fn().mockResolvedValueOnce({ status: 201, body: {}, ms: 7 })
      .mockResolvedValueOnce({ status: 200, body: { ...incident.steps[1]!.expect, extra: false }, ms: 5 });
    expect(await replay([incident], request)).toEqual({ findings: [], latencies: [7, 5] });
    expect(request).toHaveBeenNthCalledWith(1, 'POST', '/orders?api_key=secret', { sku: 'a' });
    expect(request).toHaveBeenNthCalledWith(2, 'GET', '/orders', undefined);
  });

  it('reports status and field failures without leaking body values or query strings', async () => {
    const result = await replay([incident], async () => ({ status: 403, body: { count: 2, email: 'private' }, ms: 0 }));
    expect(result.findings).toHaveLength(2);
    expect(result.findings[1]?.evidence).toContain('count');
    expect(JSON.stringify(result)).not.toMatch(/secret|private/);
  });

  it.each(['//other', '/\\other', 'https://elsewhere', '/path#fragment', 'relative'])('rejects %s before any request', async (path) => {
    const request = vi.fn();
    const invalid = { ...incident, id: 'unsafe', steps: [{ ...incident.steps[0], path }] };
    await expect(replay([incident, invalid], request)).rejects.toThrow('path');
    expect(request).not.toHaveBeenCalled();
  });

  it('fails closed on ambiguous inputs and incomplete transport evidence', async () => {
    await expect(replay([incident, incident], vi.fn())).rejects.toThrow('duplicate');
    await expect(replay([incident], async () => ({ status: 200, ms: NaN, body: null }))).rejects.toThrow('latency');
    await expect(replay([incident], async () => { throw new Error('offline'); })).rejects.toThrow('offline');
  });
});
