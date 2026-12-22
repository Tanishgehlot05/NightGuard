import { setTimeout as delay } from 'node:timers/promises';

export function discounted(cents, coupon) {
  return coupon === 'NIGHT10' && cents > 5000 ? Math.round(cents * 0.9) : cents;
}

export function validQuantity(value) {
  return Number.isInteger(value) && value >= 1;
}

export function previousOrder(orders, requestId) {
  return orders.find(order => order.id === requestId);
}

export async function pay(mode) {
  await delay(85);
  return mode === 'timeout' ? 500 : 201;
}

export function receipt(order) {
  return { id: order.id, status: order.status, amount: String(order.totalCents) };
}

export function releaseStock(product, order) {
  product.stock += 1;
}
