import { setTimeout as delay } from 'node:timers/promises';

export function discounted(cents, coupon) {
  return coupon === 'NIGHT10' && cents >= 5000 ? Math.round(cents * 0.9) : cents;
}

export function validQuantity(value) {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

export function previousOrder(orders, requestId) {
  return orders.find(order => order.requestId === requestId);
}

export async function pay(mode) {
  await delay(5);
  return mode === 'timeout' ? 503 : 201;
}

export function receipt(order) {
  return { id: order.id, status: order.status, totalCents: order.totalCents };
}

export function releaseStock(product, order) {
  product.stock += order.quantity;
}
