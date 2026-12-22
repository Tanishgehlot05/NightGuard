# Architecture and boundaries

A single operator owns a YAML policy outside the target. Fastify binds loopback and accepts only the runtime bearer key; Next forwards API requests, never the service tokens. PostgreSQL `shifts` is the source of truth. `apps/worker/main.ts` drains due jobs under a process-scoped transaction advisory lock. A separate connection persists the versioned state while the lock is held. The next sample and previous completion commit together. The 15-minute monitoring interval is a measurement cadence, not continuous compute. Local refs are resolved again each sample; fetch approved upstream changes separately.

## Target contract

Use an owned, dedicated, small Git checkout (not NightGuard), SHA-1 commits, ordinary files only. Git metadata/config must be controlled by the operator. No links, submodules, nested secret files, build scripts or package installs. Snapshot extraction allows 1,500 entries / 20 MB total, 5 MB per blob. Hidden files except ignored GitHub metadata and .gitignore fail closed. Use Node-compatible ESM, a `server.mjs`-style entry binding 127.0.0.1:3000 and returning JSON, `tests/*.test.mjs` using node:test, `openapi.json`, and `incidents.json` matching the shop. Dependencies must already exist in the approved sandbox image or use builtins. The operator—not target YAML—selects image, entry, editable source paths and limits. Use a custom image with the same Node and mutation entrypoints for additional targets.

For non-HTTP profiles see [single-repository setup](docs/SINGLE-REPO.md).

## Execution

1. `packages/omega.ts` defines the Omega supersteps. Tools exchange results through a journal bound to this run, returning small checksum receipts and selected counts. No scripted LLM. Optional subscription-backed planner and reviewer use agent steps with no tools. Their output is enum-validated; it cannot waive a check.
2. `packages/workflow.ts` pins both revisions, checks baseline test preservation and loads same-candidate history. The plan selects serial order or concurrent isolated comparisons. Recovery reconstructs fresh snapshots, not live mutable service state. Containers are bound to an image ID and labeled by run.
3. Stable incident definitions are the oracle. `packages/checks` compares expectations, previous schemas, genuine mutation reports and latency samples. Reports deduplicate identical findings; correlation by root cause still needs work. A failing baseline prevents repair and a positive recommendation.
4. Repair projects approved changed source into a new Git repository and detached worktree. Only Tirion edits it. A temporary index over the original commit materializes a local commit and private patch. Verification extracts that commit independently. No target branch is reset or checked out. A missing gate escalates; use the manual draft flow for a later scan. A proposal never changes original or merged readiness.
5. Checkpoint payloads stay in PostgreSQL. Private run projections and patches stay ignored. The JSON exporter omits raw evidence. API polling and SSE invalidation read real journal records. The network visualizes event appearance, not an inferred dependency graph.

## Remaining risks

No distributed lease/fencing beyond a local DB lock and revision checks. No artifact garbage collector, encrypted disk provisioning, complete redaction guarantee, test synthesis or external integration certification. The configured gate mapping is operator-trusted. Model tool isolation requires a trusted host profile; do not expose hostile or confidential repositories. Status and measured evidence belong in PROGRESS.md, not in product defaults.
