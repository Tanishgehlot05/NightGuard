# Contributing

Use Node 22.24 and the pinned pnpm release. Run the README checks plus the recovery harness for worker changes. Include a failing reproduction and evidence of the fix. Keep tests independent from generation and keep any mocks confined to unit tests. Never change intentional candidate failures to make a demo green; update the stable overlay, fixture documentation and checks together when changing the example contract. Avoid credentials and real incident exports. Review the lockfile before committing it. A passing CI build does not replace a passing Cloud gate.
