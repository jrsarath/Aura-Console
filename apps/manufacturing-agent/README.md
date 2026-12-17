# `@aura/manufacturing-agent` — Local Bench Execution Plane

Zero-framework, zero-database, zero-HTTP-server Node/TypeScript CLI that claims provisioning jobs from `@aura/api`, locks local USB targets (`TargetLock`), executes hardware tools strictly via `execFile` (never shell), keeps commissioning secrets in `0o700` local job directories, and reports honest-state evidence back to the control plane.

See [`docs/manufacturing/bench-setup.md`](../../docs/manufacturing/bench-setup.md) and [`docs/manufacturing/hil-checklist.md`](../../docs/manufacturing/hil-checklist.md).
