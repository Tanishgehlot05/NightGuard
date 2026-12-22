export function seed() {
  return {
    products: [
      { sku: 'lamp', name: 'Moon desk lamp', cents: 2500, stock: 40 },
      { sku: 'book', name: 'Orbit notebook', cents: 1000, stock: 40 },
      { sku: 'pin', name: 'Comet pin', cents: 500, stock: 40 }
    ],
    accounts: [{ name: 'ada', cart: null }, { name: 'lin', cart: null }],
    orders: []
  };
}

export function memoryStore() {
  let state = seed();
  let tail = Promise.resolve();
  return {
    transaction(action) {
      const result = tail.then(async () => {
        const next = structuredClone(state);
        const response = await action(next);
        state = next;
        return response;
      });
      tail = result.then(() => {}, () => {});
      return result;
    },
    async close() { await tail; }
  };
}

export async function postgresStore(connectionString) {
  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 3000 });
  await pool.query('CREATE TABLE IF NOT EXISTS shop_state (id integer PRIMARY KEY, value jsonb NOT NULL)');
  await pool.query('INSERT INTO shop_state VALUES (1, $1) ON CONFLICT DO NOTHING', [seed()]);
  return {
    async transaction(action) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT value FROM shop_state WHERE id = 1 FOR UPDATE');
        const state = rows[0].value;
        const response = await action(state);
        await client.query('UPDATE shop_state SET value = $1 WHERE id = 1', [state]);
        await client.query('COMMIT');
        return response;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end()
  };
}
