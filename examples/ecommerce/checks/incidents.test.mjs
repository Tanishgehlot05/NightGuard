import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import incidents from '../incidents.json' with { type: 'json' };
import { shopServer } from '../server.mjs';

for (const incident of incidents) {
  test(incident.description, async t => {
    const server = shopServer().listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    for (const step of incident.steps) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}${step.path}`, {
        method: step.method, body: JSON.stringify(step.body)
      });
      const result = await response.json();
      assert.equal(response.status, step.status, step.path);
      for (const [key, expected] of Object.entries(step.expect ?? {})) {
        assert.deepEqual(result[key], expected, `${step.path}: ${key}`);
      }
    }
  });
}
