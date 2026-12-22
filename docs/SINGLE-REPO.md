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

With an authenticated Tirion profile named chatgpt, set OMEGA_TIRION=1 and NIGHTGUARD_REQUEST_LIMIT=24 in the private .env to opt in. The shared budget counts reserved requests per UTC day in runs/budget. Keep this directory across restarts. One planning decision and one review reserve one request each on the initial shift. Subsequent timer samples use deterministic tools. Each repair reserves up to six requests before invoking Tirion. Unused reservations stay spent until the next UTC day. Failed calls may lack token receipts. The ceiling does not represent the remaining subscription allowance or a guaranteed monetary cap. Failed advisory steps cannot approve a release.

Both roles use gpt-5.6-luna with low reasoning through Tirion's subscription profile. Omega supplies the model messages in process via a custom transport. The placeholder URL is never contacted. No separate model server is required. Run node --env-file=.env scripts/advisor-check.mjs to check two real calls without queueing a shift. Settings shows local usage. Do not run this test without an allowance.

## Before a longer run

Check root and checkout storage, available memory, account allowance, actual dependency compatibility, baseline tests, editable paths, GitHub authorization and candidate-specific Sonar mappings. Keep snapshots on a volume with room. Docker uses the host data root and must have headroom independently. Sandbox creation stops below 800 MB root space. Rehearse a single authorized candidate before scheduling anything. A scheduled timer alone does not constitute active engineering work. Review the draft helper and operator permissions before any publication.
