# Night Market — deliberately regressed rehearsal target

This is an unauthenticated local fixture, not a real store. Use only synthetic data on disposable infrastructure. No customer records or payment credentials are needed. `ada` and `lin` each start with an empty cart. Each product starts with 40 units. The payment simulator never contacts a payment provider.

## Run

From this directory on Node 22.18 or newer, with `SHOP_DATABASE_URL` unset:

```sh
node --test tests/*.test.mjs
node server.mjs
```

No install is required in memory mode. The server listens on `127.0.0.1:3000`. `GET /health` checks store access. Restart for a fresh dataset. In a second terminal, place an order, repeat the POST, then inspect the count:

```sh
curl -sS -H 'Content-Type: application/json' -d '{"account":"ada","requestId":"sale","sku":"lamp","quantity":1}' http://127.0.0.1:3000/orders
curl -sS -H 'Content-Type: application/json' -d '{"account":"ada","requestId":"sale","sku":"lamp","quantity":1}' http://127.0.0.1:3000/orders
curl -sS 'http://127.0.0.1:3000/orders?account=ada&requestId=sale'
```

For PostgreSQL instead, stop the in-memory server, set `export SHOP_PASSWORD="$(openssl rand -hex 24)"` in your shell and run `docker compose -p nightmarket-demo up --build`. `docker compose -p nightmarket-demo down` retains the named volume. Use a new Compose project name for a fresh database. Docker builds install optional `pg`; runtime uses an internal network and publishes only to host loopback. A single JSONB row locked inside each transaction serializes the demo workload. Never point `SHOP_DATABASE_URL` at a shared or production database.

## Compare versions

The root is the **candidate**. In a new disposable copy of the example, overlay `stable/` onto the copy's root, preserving paths (`src/checkout.mjs`, `openapi.json`), for the **stable** release. Do not overlay your working tree. Use a fresh process per release. `node --test tests/*.test.mjs` is the intentionally incomplete historical suite. `node --test checks/*.test.mjs` separately replays `incidents.json` over loopback, starting a fresh in-memory service for each scenario. The latter should pass on stable and fail on the uncorrected candidate.

Intentional changes to discover, not measured results:

- Retrying after a lost receipt looks up the wrong order key and can charge twice.
- `NIGHT10` should apply at **5000 cents inclusive** (two lamps). Existing tests only exercise prices above and below it.
- `POST /orders` replaces numeric `totalCents` with string `amount`, breaking older clients. See each version's OpenAPI contract.
- Cancelling multiple units returns only one to stock.
- Synthetic payment processing takes 85 ms instead of 5 ms before responding. Compare elapsed times across multiple successful purchases using distinct keys. The simulator's delay is a fixture, not a shift timer.
- Passing `payment: "timeout"` to checkout models a dependency timeout; the candidate misclassifies a retryable 503 as 500.
- A purchase above the documented five-unit maximum is accepted when stock permits.

Historical fixtures are fictional. They model previously resolved cases and use `requestId` to verify persisted effects through the API; they do not describe real customer events.
