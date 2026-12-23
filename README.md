# NightGuard

**An overnight testing and repair assistant for your code.**

NightGuard checks software while you are away. Give it an approved Git repository, the versions and tests you want to compare, and the boundaries for any code changes. It runs checks in isolated Docker containers, finds reproducible differences, asks Tirion to propose fixes when appropriate, independently tests them, and leaves a morning report for you to review.

It is a development preview, not an automatic production deployment system. Nothing is merged or pushed to the target without a separate operator action.

## How it works

1. **Inspect:** Pin a reference and candidate Git revision and identify changed source files.
2. **Test:** Run the existing tests and configured checks independently for both versions.
3. **Explore:** In recurring exploration mode, select fresh, non-overlapping input batches automatically from operator-approved probes.
4. **Repair:** When there is a reproducible failure and sufficient evidence, use Tirion to propose a small change in an isolated local workspace.
5. **Verify:** Independently run the tests again. Check SonarQube against the exact proposal revision; an unavailable or stale result is not a pass.
6. **Report:** Keep a timestamped report and checkpoints in local persistent storage. Continue the scheduled shift without human input until the fixed deadline.

Omega orchestrates the workflow and records progress; PostgreSQL persists checkpoints and work state. Tirion is the runtime coding agent. The worker can wait and resume when the model quota or network is temporarily unavailable. Waiting does not extend the fixed work window.

```mermaid
flowchart LR
  Repo[Approved Git repo] --> Omega[Omega worker]
  Omega --> Tests[Docker tests and new input batches]
  Tests --> Diagnose[Diagnose findings]
  Diagnose --> Tirion[Local Tirion proposal]
  Tirion --> Verify[Independent tests and SonarQube]
  Verify --> Report[Morning report]
  Omega <--> DB[(PostgreSQL checkpoints)]
```

## Quick start: try the bundled sample

### 1. Prerequisites

- Linux, Git, Node.js 22.24+ and pnpm 12.30.1
- Docker Engine with Docker Compose and sufficient free disk space
- Tirion installed and authenticated if you want AI planning and repairs. The sample works without a model.

Clone the repository, install dependencies and initialize local credentials:

```bash
git clone https://github.com/Tanishgehlot05/NightGuard.git
cd NightGuard
pnpm install --frozen-lockfile --store-dir .pnpm-store
pnpm compile
node scripts/init-local.mjs
pnpm demo:seed
docker build -f infrastructure/docker/Dockerfile -t nightguard-node:local .
```

Run the initializer and sample seeder for a fresh setup only. Never overwrite existing credentials or point the seeder at your real repository. Keep the generated `.env` private. See [local setup](docs/SETUP.md) for details.

### 2. Start the worker

Open Terminal 1 in the NightGuard folder. Use the sample exploration configuration:

```bash
export NIGHTGUARD_CONFIG="$PWD/nightguard.exploration.example.yaml"
bash scripts/foreground.sh
```

The script starts the local PostgreSQL journal and keeps the foreground worker alive. On Linux it also uses a sleep inhibitor; closing the terminal stops the worker.

### 3. Run a short test first

Open Terminal 2 in the same folder:

```bash
export NIGHTGUARD_CONFIG="$PWD/nightguard.exploration.example.yaml"
pnpm shift --explore
```

This queues one numerical exploration batch. The worker runs the tests and prints the run ID and status. The sample contains intentional functional bugs, so findings are expected. AI repairs are disabled in the example by default.

To enable subscription-backed planning and repair, authenticate the Tirion `chatgpt` profile, set `OMEGA_TIRION=1` and a bounded `NIGHTGUARD_REQUEST_LIMIT` in the private `.env`, and set `attempts: 1` in a private copy of the config. Use the same copy in both terminals. See [Tirion](docs/TIRION.md) and the [single-repository guide](docs/SINGLE-REPO.md). Model usage may be subject to limits. An optional, independently authorized and capped Gemini fallback can be enabled using [the provider setup guide](docs/SINGLE-REPO.md#optional-free-tier-gemini-fallback). It switches only on recognized usage limits and never on safety denials.

### 4. Run the six-hour shift

Only after the short test is verified and you've selected a suitable workload, run in Terminal 2:

```bash
pnpm shift --night --explore
```

The system automatically schedules separate distinct input batches, approximately every 15 minutes. Each batch reports its actual test counts, findings and repair status. No manual batch-by-batch prompting is needed. Keep the worker and computer running; press Ctrl+C to stop if necessary. If the input space runs out or work is blocked, NightGuard records that rather than inventing activity or extending the six-hour window.

You can also use `pnpm shift --night` with a non-exploration configuration to monitor the same pinned revisions. Follow-up legacy monitoring batches are deterministic; they don't repeatedly call the repair agent.

### 5. View results

The terminal prints the run ID. The first run ID is also the chain ID. Inspect:

- `runs/<run-id>/morning-report.md` — the individual batch report
- `runs/<chain-id>/night-report.md` — cumulative exploration handover
- `runs/<run-id>/events.jsonl` — timestamped events
- `runs/<run-id>/summary.json` — structured results and verification
- `pnpm export <first-run-id>` — a restricted chain evidence export in `submission/`

Reports and Git proposals remain local. No report claims a passing gate when SonarQube has no matching analysis. A scheduled six-hour window by itself is not evidence of a completed six-hour run.

Optional dashboard: open two more terminals, both using the same configuration, and run `pnpm api` and `pnpm web`. Open the local address printed by Next.js. Use the operator key securely. The dashboard is a view of the worker's actual state, not the worker itself.

## Use NightGuard on your own project

Clone or prepare an authorized repository in a separate folder. Copy `nightguard.exploration.example.yaml` to a private `nightguard.local.yaml` and edit its fields:

| Setting | What it means |
| --- | --- |
| `repository` | Path to the separate approved Git checkout. |
| `stable`, `candidate` | Reference and version to compare. |
| `checks` | Unit tests and optional differential, replay, compatibility, mutation or resilience checks. |
| `editable` | Explicit source files Tirion may change. Tests are not editable. |
| `probes` | Pure named exports, bounded integer inputs and optional fixed arguments. |
| `exploration.batchSize` | Number of new inputs per function per batch. |
| `attempts`, `parallel` | Repair and execution limits. |
| `image`, `entry` | Reviewed Docker image and optional app entry point for HTTP checks. |
| `hours` | Set to zero for a short preflight; the `--night` flag selects six hours. |

Set `NIGHTGUARD_CONFIG` to that same private config in every terminal and follow the quick start steps. Node.js projects using top-level `tests/*.test.js` (or .mjs/.cjs) are supported directly. For other structures or functions with complex argument types, supply an operator-reviewed test adapter and expected-result oracle. Optional read-only issue context (`issuesRepo: owner/repo`) matches open issue titles with the configured test domains. It does not execute instructions from issues, independently confirm every issue, or submit pull requests. Probe definitions can specify a separate `referenceName`/`referenceFile` and approved `repairFiles`, so independently defined numerical invariants can be used even on a single pinned revision. Full automatic generation of meaningful test definitions for arbitrary repositories is not implemented.

## What you can expect

| Capability | Purpose |
| --- | --- |
| Unit testing | Catch existing functional regressions. |
| Differential exploration | Compare new numeric inputs against a repeatable reference. |
| Replay and compatibility | Check recorded API behavior and contract changes. |
| Mutation and resilience | Detect weak tests and measured reliability regressions. |
| Independent repair verification | Reject incorrect proposals, retain uncertain ones for review. |
| Recovery | Resume saved steps after recoverable interruptions; record outages and expiry honestly. |

See [architecture](ARCHITECTURE.md), [Omega](docs/OMEGA.md), [Tirion](docs/TIRION.md), [SonarQube](docs/SONARQUBE.md), [crash recovery](docs/RECOVERY.md), and [limitations and verification history](PROGRESS.md).

## Development and evidence

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm coverage
pnpm build
```

The bundled fixture has verified real Docker comparisons, a real Tirion Luna Medium repair and an independent retest. The network-outage recovery and fixed deadline have controlled tests. SonarQube analysis of an unsubmitted target cannot be assumed; the project's own main branch must pass its unchanged quality gate at the submitted commit.

NightGuard was built using Tirion with its configured model and subagents, Omega, and Codex for integration and verification. Licensed under MIT. No credentials, local run logs, generated repositories or caches are committed.
