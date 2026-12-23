# Single repository setup

NightGuard defaults to one synthetic shop. Set NIGHTGUARD_CONFIG to a private YAML file for another owned checkout. Never load policy from the target. Pin a known-good reference and a candidate branch. Use the existing offline image for dependency-free Node projects. Dependencies for other projects require a reviewed, prebuilt image. The sandbox does not install packages or run project shell scripts.

## Test profiles

The unit profile runs top-level tests/*.test.js, .cjs or .mjs with node:test. Baseline test files must remain unchanged for repairs. HTTP replay needs incidents.json and a loopback server. Compatibility needs OpenAPI. A project without those files can use unit and differential checks alone. Limited checks cannot claim full release readiness.

Example for the bundled shop, with no repairs or publication enabled:

```yaml
repository: artifacts/shop
stable: stable
candidate: candidate
checks: [unit, differential]
entry: server.mjs
image: nightguard-node:local
parallel: 1
attempts: 0
hours: 0
editable: []
probes:
  - {file: src/checkout.mjs, name: discounted, min: 0, max: 9999, args: [NIGHT10]}
  - {file: src/checkout.mjs, name: validQuantity, min: -10, max: 100}
```

Each probe compares a pure named export on a bounded integer range, followed by optional constant arguments. Only JSON scalar results are supported. The reference is run twice to reject unstable output. A difference is evidence for review, since behavior changes may be intentional. Run node scripts/discovery-check.mjs after compilation to exercise the Docker comparison on the fixture.

## Subscription controls

With an authenticated Tirion profile named chatgpt, set OMEGA_TIRION=1 and NIGHTGUARD_REQUEST_LIMIT=24 in the private .env to opt in. The shared budget counts reserved requests per UTC day in runs/budget. Keep this directory across restarts. One planning decision and one review reserve one request each on the initial shift. Subsequent timer samples use deterministic tools. Each repair reserves up to six requests before invoking Tirion. Reservations stay spent until the next UTC day except for quota rejections with confirmed zero model work. Failed calls may lack token receipts. The ceiling does not represent the remaining subscription allowance or a guaranteed monetary cap. Failed advisory steps cannot approve a release.

Both roles use gpt-5.6-luna with medium reasoning through Tirion's subscription profile. Omega supplies the model messages in process via a custom transport. The placeholder URL is never contacted. No separate model server is required. Run node --env-file=.env scripts/advisor-check.mjs to check two real calls without queueing a shift. Settings shows local usage. Do not run this test without an allowance.

## Before a longer run

Check root and checkout storage, available memory, account allowance, actual dependency compatibility, baseline tests, editable paths, GitHub authorization and candidate-specific Sonar mappings. Keep snapshots on a volume with room. Docker uses the host data root and must have headroom independently. Sandbox creation stops below 800 MB root space. Rehearse a single authorized candidate before scheduling anything. A scheduled timer alone does not constitute active engineering work. Review the draft helper and operator permissions before any publication.

## Foreground operation on Linux

Run bash scripts/foreground.sh in the project terminal after compilation. It brings up the database and polls due jobs, without scheduling a shift. Submit work separately. Leave the terminal open and use Ctrl+C to stop. There is no automatic boot or logout service. The sleep inhibitor lasts only while the command runs.

Quota errors from either planner/reviewer or repair save a WAITING_FOR_LIMIT record in PostgreSQL. The worker checks for due work every two seconds. It follows structured reset times or relative retry delays, adding 15 seconds of margin, and otherwise retries in 15 minutes. The independent local daily budget waits until UTC midnight. An insufficient configured maximum or invalid credentials require operator action. Successful steps are retained. A blocked repair restarts in a clean disposable worktree from the pinned source. Uncommitted partial model edits are never promoted. An unexplained crash during an edit still escalates. Waits do not extend the fixed shift deadline. Network errors enter WAITING_FOR_NETWORK, retain the checkpoint, and retry a public connectivity check every 60 seconds without model calls. If the deadline arrives before recovery, the worker records WINDOW_ENDED and reports unfinished work. No new work starts after the deadline. In-flight operations have their existing bounded timeouts; any later cleanup/reporting is not additional qualifying work.

Host storage may use an ignored compose.override.yaml that binds a preinitialized project-local PostgreSQL cluster. Keep that directory private and mounted. Never point two PostgreSQL processes at the same cluster. The host's Docker image layers and container metadata still use the Docker daemon's storage.


## Recurring numerical exploration

An operator can configure a bounded domain of pure function inputs under `probes` and add `exploration: {batchSize: 200}`. The worker partitions each approved input range into disjoint windows (no random repetition), runs the unchanged unit suite, compares the current window against two matching reference evaluations, and records its actual comparison count. These windows are reproducible and durable across interruption. The existing numerical test fixtures can include historical regression tests, but this mode does not automatically mine GitHub issues or find an oracle for arbitrary functions.

Use `nightguard.exploration.example.yaml` as a **bundled local fixture** example, not a claim of unassisted discovery on a production project. With the approved target prepared and the worker compiled, `pnpm shift --explore` queues one batch only (policy hours must be zero); `pnpm shift --night --explore` queues a six-hour run only when the policy has enough approved distinct input windows. Both commands require the same explicit private operator configuration and the worker process. Do not run the latter until the operator approves launch. The first run pins the revisions for its subsequent windows.

Recurring exploration preserves the configured repair-attempt limit and lets the existing repair logic consider newly observed error evidence. Previously attempted identical evidence in the same chain is not repaired again. A proposal stays local and is not published. Only an independently verified proposal with a matching passing SonarQube gate may be used as the next cycle's local candidate; the reference remains pinned and no branch is merged. Unit tests and the same comparison window independently verify it, and the SonarQube gate remains mandatory for verified status. Individual reports show actual input ranges and findings. A cumulative night-report.md under the first run ID records actual batch counts, proposals and gates; no findings is a valid outcome. The six-hour timer is not proof of six hours of active work, and running out of approved input windows is recorded as an escalation rather than silently wrapping around. The separate historical backlog and legacy periodic monitoring modes are unchanged. They cannot be combined with exploration.


For libraries that take arrays or complex arguments, an operator may provide two pure adapter exports: one calls the function under test and returns a JSON scalar; the other computes an independent expected result for the same bounded input index. Configure `referenceName` (and optional `referenceFile`) in the probe. Exact equality is checked on their scalar outputs; the adapter must define an appropriate, documented tolerance for approximate arithmetic. A single pinned revision is allowed only with independent reference adapters. `repairFiles` may map a comparison to approved source files, intersected with the global `editable` scope. `issuesRepo` is optional and reads public open issue titles only, matching configured domains and prioritizing matching probes. It does not treat issue text as commands or claim the issues have all been reproduced. Any independent proposal verification and SonarQube result still govern release approval. A repair with other previously known failures remaining is not a full release pass.


## Optional free-tier Gemini fallback

NightGuard uses the authenticated ChatGPT/Tirion Luna Medium route by default. An opt-in Google fallback uses a separate Tirion `google` provider profile and a separately capped request budget. Confirm the Google API project is eligible for free-tier usage and is not a paid project before enabling it. Store the key with `tirion auth set google` via standard input; never put it in the repository or config. Verify the model with a minimal prompt first. Free-tier Gemini content may be used to improve Google's products; use it only for authorized non-sensitive source code.

Set the following in the private .env, with the fallback limit chosen for the actual account quota:

```dotenv
NIGHTGUARD_GEMINI_FALLBACK=1
NIGHTGUARD_GEMINI_MODEL=gemini-3.5-flash-lite
NIGHTGUARD_GEMINI_REQUEST_LIMIT=12
```

A quota error holds the affected provider until its reported reset (or a conservative retry time when unavailable). A separate authorized provider can take the next eligible request while the first is held. The next request uses GPT again when its cooldown expires. The local request cap is not a billing cap; no billing change is made by NightGuard. Authentication errors, safety denials and general failures are not fallback triggers. Network failures use checkpointed network waiting. A repair retried on a fallback provider starts in a separate clean disposable worktree. The handover records routing decisions, model, token usage, and reported cooldowns.

### Rejected patches and batch failures

A candidate with failed ordinary tests is recorded as a rejected proposal, not a crashed worker. It is not promoted, and a further allowed attempt receives the failure evidence within the original editable scope. Invalid candidate probe output is a finding, not a successful comparison; invalid reference output, unsafe or broken Docker infrastructure, and policy/integrity failures cannot be reported as passing. If a verification step still fails after bounded retries with the original baseline intact, recurring exploration can record that incomplete batch and schedule a new independent batch against the unmodified candidate while the fixed window remains. The cumulative report includes failed batches; incomplete comparisons are not credited as completed. A fresh chain does not reuse prior findings or proposals as planning context.

If both authorized model routes report a usage limit during exploration, defer repair, record the provider hold and keep testing different ranges in later batches. Only real successful model responses are reported as model work. Network loss still holds the affected operation without moving the fixed wall-clock deadline.
