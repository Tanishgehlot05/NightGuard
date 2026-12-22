import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { route } from './src/shop.mjs';
import { memoryStore, postgresStore } from './src/store.mjs';

async function parseBody(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 16384) throw new RangeError('body too large');
    chunks.push(chunk);
  }
  const body = length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new TypeError('expected object');
  return body;
}

export function shopServer(store = memoryStore()) {
  const server = createServer({ requestTimeout: 5000 }, async (request, response) => {
    const send = (status, value) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(value));
    };
    let body, url;
    try {
      body = await parseBody(request);
      url = new URL(request.url, 'http://127.0.0.1');
    } catch {
      return send(400, { error: 'invalid request' });
    }
    try {
      const [status, result] = await store.transaction(state => route(state, request.method, url, body));
      send(status, result);
    } catch {
      send(503, { error: 'store unavailable' });
    }
  });
  server.on('close', () => void store.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const store = process.env.SHOP_DATABASE_URL ? await postgresStore(process.env.SHOP_DATABASE_URL) : memoryStore();
  const server = shopServer(store);
  server.listen(3000, process.env.SHOP_CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1');
  process.once('SIGTERM', () => server.close());
}
