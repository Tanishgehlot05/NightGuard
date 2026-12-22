# NightGuard

**Every night, rehearse tomorrow’s release against yesterday’s failures.**

NightGuard is a local release engineering application for comparing two authorized Git revisions. Passing a suite doesn’t necessarily mean a retry is safe, a previous client still works or a cancellation restores inventory. NightGuard runs the old incident manifest against both revisions and keeps the original verdict separate from an unmerged proposal.

**Development preview.** The local shop rehearsal and process-level recovery have run. A successful rehearsal is not release approval, and a scheduled shift is not evidence of six unattended hours. See [progress](PROGRESS.md) before relying on this for releases.

```mermaid
flowchart LR
  Console[Next.js console] --> API[Fastify / SSE]
  API --> PG[(PostgreSQL)]
  PG <--> Worker[Omega workflow]
  Worker --> Git[Git snapshots]
  Git --> Docker[Offline Docker rehearsals]
  Docker --> Diagnosis
  Diagnosis --> Tirion[Restricted Tirion worktree]
  Tirion --> Verify[Independent Docker rerun]
  Verify --> Cloud[SHA-bound SonarQube Cloud]
  Cloud --> Report[Morning report]
  Report --> Review[Operator-controlled draft review]
```

## Try the synthetic shop

Use Linux, Node 22.24, pnpm 12.30.1, Docker with Compose, Git, and a non-root account. See [setup](docs/SETUP.md) for credentials, storage and safe execution. For a fresh installation with no existing journal, `node scripts/init-local.mjs` creates a private `.env` with separate random `PG_PASSWORD` and `NIGHTGUARD_KEY` values and refuses overwrite. For an existing installation retain the original credentials. Never put service credentials in a browser.

```sh
pnpm install --frozen-lockfile --store-dir .pnpm-store
pnpm compile
pnpm demo:seed
docker compose up -d --wait journal
docker build -f infrastructure/docker/Dockerfile -t nightguard-node:local .
pnpm worker:resume
```

In separate terminals from the same directory: `pnpm api`, `pnpm web`, then visit the local address printed by Next. Connect with the operator key. Choose `stable` and `candidate`, or use `pnpm shift` to enqueue the YAML defaults. The worker, not the browser, executes jobs. For production-mode UI use `pnpm build` then `pnpm --filter @nightguard/web start`. Compose runs the journal; worker and API are host processes, not containers with Docker socket access delegated to targets.

The [example](examples/ecommerce/README.md) is deliberately broken in the candidate. `demo:seed` creates a separate Git repository under ignored `artifacts/shop`; never point it at an existing checkout. The standalone shop supports PostgreSQL; rehearsals use disposable in-memory state. Configure a different approved target in `nightguard.local.yaml` via `NIGHTGUARD_CONFIG`. See [architecture](ARCHITECTURE.md) for its contract.

See the [single-repository guide](docs/SINGLE-REPO.md) for generated comparisons, model setup, usage controls and target constraints.

## What runs

- Omega orchestrates change intelligence, planning, environment creation, stable/candidate execution, diagnosis, scoped repairs, independent verification and reporting. Optional subscription-backed planner and reviewer steps receive counts only. Without a model this is a deterministic Omega tool workflow, not a demonstrated multi-agent AI run.
- ReplayGuard checks prior HTTP sequences, TimeMachine compares OpenAPI, TestForge runs Stryker on changed source when enabled, ShadowDeploy compares paired request latencies. Warnings are not confirmed defects.
- [Tirion](docs/TIRION.md) is the primary development tool and the only runtime code author. Development used Tirion with its configured OpenAI Codex model and Tirion subagents. Codex also contributed to integration, testing and preflight work. [Omega](docs/OMEGA.md) runs the workflow. [SonarQube](docs/SONARQUBE.md) must return a matching analysis; unavailable never means passed.
- `pnpm shift --night` queues six hours of periodic local-ref rechecks and fresh reliability samples. Keep a single worker on the same build. Each batch has a separate ID and shares the chain ID. `pnpm export <first-run-id>` emits a restricted JSON projection. A scheduled window alone proves nothing about time spent working.
- Stop the regular worker before `pnpm recovery:demo`; see [recovery](docs/RECOVERY.md). `pnpm recovery:test` uses the same process-level harness. `pnpm test` requires Docker and the built sandbox image; Vitest is confined to `tests/`, and the historical shop suite runs inside the sandbox. Other checks: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm coverage`, `pnpm build`.

## Limits

This is not a hardened multi-tenant service. No unattended push/merge, hosted OAuth, remote fetch scheduler, database fault injection, generated mutation-test validation, subscription balance lookup or automatic gate approval. The draft helper requires an already-pushed branch and explicit approval. Do not use employer or customer data. See [security](docs/SECURITY.md), [demo](docs/DEMO.md), [submission](docs/SUBMISSION.md) and [contributing](CONTRIBUTING.md). MIT licensed.
