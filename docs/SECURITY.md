# Trust model

Use only owned, authorized synthetic or public targets with reviewed metadata, no secrets and no customer data. Treat fixtures, Git paths, responses and code as untrusted. No target-supplied shell commands run on the host. The operator controls paths and the sandbox image. Containers use a read-only bind to the specific revision, a disposable tmpfs, an unprivileged UID, no network or published ports, dropped capabilities and bounded CPU, memory, PIDs and time. Docker access itself is privileged; use a dedicated machine. Never add a Docker socket to a target or expose the loopback API remotely.

Protect the operator key, PostgreSQL, worktrees, .env, reports and all logs. Raw CLI responses, tokens and test stdout are not public evidence. The CLI receives a minimal environment but uses its own profile and may transmit approved source. Pattern-based masking cannot prove confidentiality. Do not rely on redaction to permit sensitive repositories. Manually inspect any export before sharing. Never push unreviewed repairs, edit a gate, or use a production dependency for a fault test.

Remaining hardening: sandbox escape testing, startup credential and Git-config audits, exhaustive prompt-injection tests, stronger child-process fencing, artifact expiry and budget accounting. Report issues privately to the maintainer; do not paste secrets into issues.
