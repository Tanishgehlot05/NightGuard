import { randomUUID } from 'node:crypto';
import { discounted, pay, previousOrder, receipt, releaseStock, validQuantity } from './checkout.mjs';

const ok = body => [200, body];
const bad = error => [400, { error }];
const missing = [404, { error: 'not found' }];
const validName = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(value);

function line(state, input) {
  const product = state.products.find(item => item.sku === input.sku);
  if (!product || !validQuantity(input.quantity) || input.quantity > product.stock) return null;
  if (input.coupon !== undefined && input.coupon !== 'NIGHT10') return null;
  const totalCents = discounted(product.cents * input.quantity, input.coupon);
  return { sku: product.sku, quantity: input.quantity, totalCents };
}

async function purchase(state, account, input) {
  if (!validName(input.requestId)) return bad('requestId required');
  const orders = state.orders.filter(order => order.account === account.name);
  const existing = previousOrder(orders, input.requestId);
  if (existing) return [201, receipt(existing)];
  const item = line(state, input.sku ? input : account.cart ?? {});
  if (!item) return bad('invalid cart');
  if (input.payment !== undefined && input.payment !== 'timeout') return bad('unknown payment mode');
  const status = await pay(input.payment);
  if (status !== 201) return [status, { error: 'payment unavailable' }];
  const order = {
    id: randomUUID(), requestId: input.requestId, account: account.name, status: 'paid', ...item
  };
  state.products.find(product => product.sku === item.sku).stock -= item.quantity;
  state.orders.push(order);
  account.cart = null;
  return [201, receipt(order)];
}

function cancel(state, account, requestId) {
  const order = state.orders.find(item => item.account === account.name && item.requestId === requestId);
  if (!order) return missing;
  if (order.status !== 'cancelled') {
    releaseStock(state.products.find(product => product.sku === order.sku), order);
    order.status = 'cancelled';
  }
  return ok({ status: order.status });
}

export function route(state, method, url, body) {
  const key = `${method} ${url.pathname}`;
  const name = method === 'GET' ? url.searchParams.get('account') : body.account;
  const account = state.accounts.find(item => item.name === name);
  switch (key) {
    case 'GET /health': return ok({ status: 'ok' });
    case 'GET /products': return ok({ products: state.products });
    case 'GET /accounts': return ok({ accounts: state.accounts.map(item => item.name) });
    case 'POST /accounts':
      if (!validName(name) || account) return bad('invalid or duplicate account');
      state.accounts.push({ name, cart: null });
      return [201, { account: name }];
    case 'POST /quote': {
      const item = line(state, body);
      return item ? ok(item) : bad('invalid item');
    }
  }
  if (method === 'GET' && url.pathname.startsWith('/products/')) {
    const product = state.products.find(item => item.sku === url.pathname.slice('/products/'.length));
    return product ? ok(product) : missing;
  }
  if (!account) return missing;
  switch (key) {
    case 'GET /cart': return ok({ cart: account.cart });
    case 'POST /cart': {
      const item = line(state, body);
      if (!item) return bad('invalid item');
      account.cart = { ...item, coupon: body.coupon };
      return ok({ cart: account.cart });
    }
    case 'POST /orders': return purchase(state, account, body);
    case 'POST /cancel': return cancel(state, account, body.requestId);
    case 'GET /orders': {
      const id = url.searchParams.get('requestId');
      const orders = state.orders.filter(order => order.account === name && (!id || id === order.requestId));
      return ok({ count: orders.length, orders: orders.map(receipt) });
    }
    default: return missing;
  }
}
