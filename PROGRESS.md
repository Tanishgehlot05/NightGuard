# NightGuard progress

Local rehearsal, process recovery, recurring exploration, and fixed-deadline network retry are implemented. A six-hour qualifying run has not been completed. See the current record below; the original ledger is historical. Rules reviewed: build during event with Tirion, Omega agents, public licensed source, unchanged passing gate, six unattended hours, ≤3 min real crash demo and feedback form. No proof claimed.

Plan: pin dependencies and snapshots → journal Omega checkpoints and operations → compare disposable releases → delegate scoped changes to Tirion → independently rerun checks and bind Sonar to SHA → prepare review and report → kill/restart tests → monitoring and UI.

Setup record reports Node 22.24, pnpm 12, Omega 1.9, Docker, Tirion and automatic Sonar analysis. Direct provider key not established. The earlier setup record predates the local verification below. Never publish without approval.

## Local verification record

- Node 22.24.0, pnpm 12.30.1. Regenerated the incomplete lock with `pnpm install --lockfile-only`; `pnpm install --frozen-lockfile --store-dir .pnpm-store` succeeded outside the shell sandbox after repeated EXDEV failures. `pnpm compile`, `pnpm build` (Webpack), `pnpm typecheck`, `pnpm lint`, `pnpm test` (25 Vitest + 4 Docker shop tests) and `pnpm coverage` passed. Initial Vitest discovery incorrectly included the shop on the host; the corrected scripts use `--dir tests` and the Docker adapter.
- `pnpm demo:seed`, Docker image build, Compose PostgreSQL 17 health check, and worker `once` on 5be0cd63-2395-4906-9661-6b72658b7fd8: corrected double-encoded JSONB and unwrapped only this new pending row. Rehearsal completed, baseline valid, candidate BLOCKED (four replay failures and removed totalCents). Separate Docker `node --test checks/incidents.test.mjs`: stable passed, candidate failed all four as intended. `pnpm e2e` passed with production API/Next and Playwright at 1440 and 390 px.
- `time pnpm recovery:test`: 1m43.791s including compilation, SIGKILL at candidate entry, run 6403e8fe-30bb-4e27-8fa3-02a0b0d0abd5 resumed from workflow_checkpoint_309aacfc-e8f1-4583-810b-f5dd8284fe0f. Intelligence, plan and environment retained. Omega warns it has no native durable tool journal; NightGuard checks completed operations separately. No exactly-once claim.
- Tirion 0.6.0.998 returned a marker in result-json using the repair flags, not a repair. Local Omega model endpoint 127.0.0.1:11434 refused connection. Native Omega ran deterministic tools only. SonarCloud adapter returned OK for main bb164de79620d5a9ad3358285f769f5a7abc7690, analysis ae6048e5-1395-40e4-8a66-1215e1732481, not for the uncommitted implementation or synthetic shop. No gate change or publication.

## Subscription and discovery preflight

Two real GPT-5.6 Luna advisory calls via Tirion returned candidate and engineering in the Omega smoke test. Independent Docker differential checks detected the coupon and quantity boundaries across 10,111 inputs. Prior process verification used a different build. No six-hour qualification claim. The submission gate must be checked on the actual submitted revision.


## Recurring exploration and outage recovery (Dec 23)

- Generic exploration mode partitions approved input domains into distinct, durable batches; a single short preflight is available. The existing historical-test and periodic-monitoring modes remain separate.
- Controlled local fixture: 311 real inputs compared and 95 mismatches found; 200 distinct inputs in a later window revealed another intentional regression. A real Luna Medium repair independently passed the unit and differential checks for its batch. The target SonarQube analysis was unavailable, so the proposal was escalated rather than approved. Model usage: five actual requests and eight reservations. No target changes were merged or pushed.
- A cumulative report was produced for both local preflights. Network loss and recovery were tested through controlled error injection, with a fixed cutoff and no repeat of completed Omega steps. This is not a live internet outage test.
- 39 unit tests, compilation and lint passed locally; six-hour execution and target-specific setup still require verification. Do not misrepresent preparation or historical fixtures as a qualifying overnight run.


## Independent reference adapter and model fallback

- The operator-owned projection of Simple Statistics at upstream revision bfd6fa3 contains unmodified upstream source. Its 78 offline-compatible Node test modules (364 tests) passed; five modules using the random-js development dependency were excluded and not claimed as tested. Two distinct comparison windows reproduced genuine numerical issues; the refined eight-domain preflight compared 1,600 inputs and matched six current public GitHub issue numbers. This preflight used deterministic checks without AI repair.
- The core supports separately defined reference exports, explicit per-probe edit mappings, read-only issue context, one newly observed repair domain at a time, and deterministic testing after local model budget exhaustion. A scoped fix can pass functional verification while unrelated known failures remain; that is not full release approval.
- A Google Gemini free-tier fallback profile was verified using Gemini 3.5 Flash-Lite. Gemini 3.8 Flash was temporarily unavailable. Provider routing respects each configured cap and recorded reset time. No six-hour run has begun.
