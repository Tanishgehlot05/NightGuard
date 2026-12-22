import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { shopServer } from '../server.mjs';
import { memoryStore } from '../src/store.mjs';

async function open(t) {
  const server = shopServer().listen(0, '127.0.0.1');
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  return async (path, body, status = 200) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: body === undefined ? 'GET' : 'POST', body: JSON.stringify(body)
    });
    assert.equal(response.status, status);
    return response.json();
  };
}

test('register an account, buy the cart and view the sale', async t => {
  const api = await open(t);
  assert.equal((await api('/health')).status, 'ok');
  assert.equal((await api('/products')).products.length, 3);
  const account = 'eve';
  await api('/accounts', { account }, 201);
  await api('/accounts', { account }, 400);
  assert.ok((await api('/accounts')).accounts.includes(account));
  await api('/cart', { account, sku: 'lamp', quantity: 3, coupon: 'NIGHT10' });
  assert.equal((await api('/cart?account=eve')).cart.totalCents, 6750);
  const receipt = await api('/orders', { account, requestId: 'first' }, 201);
  assert.equal(receipt.status, 'paid');
  assert.equal((await api('/orders?account=eve')).orders[0].id, receipt.id);
  assert.equal((await api('/cart?account=eve')).cart, null);
  assert.equal((await api('/products/lamp')).stock, 37);
});

test('coupon below and above threshold; invalid input', async t => {
  const api = await open(t);
  const quote = { sku: 'lamp', coupon: 'NIGHT10' };
  assert.equal((await api('/quote', { ...quote, quantity: 1 })).totalCents, 2500);
  assert.equal((await api('/quote', { ...quote, quantity: 4 })).totalCents, 9000);
  for (const quantity of [0, -1, 0.5, '1', null, 99]) {
    await api('/quote', { ...quote, quantity }, 400);
  }
  await api('/quote', [], 400);
  await api('/cart?account=unknown', undefined, 404);
});

test('cancelling a single unit twice never over-restocks', async t => {
  const api = await open(t);
  const order = { account: 'ada', requestId: 'first' };
  await api('/orders', { ...order, sku: 'pin', quantity: 1 }, 201);
  await api('/cancel', order);
  await api('/cancel', order);
  assert.equal((await api('/products/pin')).stock, 40);
});

test('rollback on exception preserves inventory and leaves the queue usable', async () => {
  const store = memoryStore();
  await assert.rejects(store.transaction(state => {
    state.products[0].stock--;
    throw new Error('rollback');
  }), /rollback/);
  assert.equal(await store.transaction(state => state.products[0].stock), 40);
  await store.close();
});
