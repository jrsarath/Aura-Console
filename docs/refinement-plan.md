# Aura Console v3 — Refinement & Release-Readiness Plan

This plan takes **Aura Console v3** from *feature-complete* (Phases P0–P7, all 21 modules M0–M20 implemented and tested) to **production release readiness** across five pillars:

1. **Polished Industrial SaaS Web App (`@aura/web`)**
2. **Hardened, Auditable Backend Server (`@aura/api`)**
3. **Resilient Bench Manufacturing Utility (`@aura/manufacturing-agent`)**
4. **Elaborative README & Developer/Operator Documentation**
5. **Release Readiness, E2E Verification & Packaging**

---

## Executive Overview & Phase Roadmap

```mermaid
flowchart LR
  R1["R1: Industrial SaaS UI<br/>Design System, Live Overview,<br/>Code-Splitting, Workflows"]
  R2["R2: Backend Security<br/>OWASP ASVS, Route Audit,<br/>DB TLS/Timeouts, Redis RL"]
  R3["R3: Manufacturing Agent<br/>Retry/Jitter, 10-pt Preflight,<br/>Cleanup CLI, JSONL Logs"]
  R4["R4: Elaborative Docs<br/>Root & Workspace READMEs,<br/>CLI & Architecture Guides"]
  R5["R5: Release Readiness<br/>Playwright E2E, Seed Demo,<br/>Docker/SBOM Gate, v3.0.0"]

  R1 --> R5
  R2 --> R5
  R3 --> R5
  R4 --> R5
```

| Phase | Pillar | Primary Deliverables | Exit Gate |
| --- | --- | --- | --- |
| **R1** | Polished Web App | Industrial design tokens, tonal dual-encoded badges, 3-zone live Overview, density toggle, route code-splitting, Label Studio editor, Commissioning & Provisioning detail flows | Initial JS bundle split (<250 kB gzipped), zero raw placeholders, WCAG AA contrast in light & dark modes |
| **R2** | Secure Backend | Automated RBAC route-coverage test, payload-size limits, `Permissions-Policy`, DB SSL + statement timeout, graceful shutdown drain, optional Redis rate-limiter store, Pino redaction test | 100% admin routes covered by RBAC test, zero `high`/`critical` prod audit findings, security header regression tests green |
| **R3** | Robust Agent CLI | Exponential backoff + jitter on 5xx/network, full 10-point `--preflight`, `--cleanup` mode (dry-run default), structured JSONL bench logs, `--json`/pretty output | Agent unit + resilience test suite green; clean `--preflight`, `--dry-run`, `--cleanup` UX |
| **R4** | Elaborative README | Production-grade root `README.md` + per-workspace READMEs + CLI reference + architecture diagrams | New engineer can bootstrap, seed, run doctor, and complete a mock provisioning flow in <5 minutes |
| **R5** | Release Readiness | Playwright E2E smoke suite (★21), rich dev `db:seed`, `CHANGELOG.md`, Docker image build & smoke test, Go/No-Go release checklist | Full CI green (lint, typecheck, unit, Testcontainers integration, Playwright E2E, Docker build) |

---

## Phase R1 — Polished Industrial SaaS Web App (`@aura/web`)

### Design Philosophy (Industrial SaaS & IoT Operations)
Drawing from modern mission-critical operations consoles (Linear, Grafana, Balena, Tailscale, Stripe Dashboard): **subtraction beats decoration**. Factory floor and fleet engineers scan hundreds of units and need to spot anomalies in seconds without visual fatigue.

### R1.1 Typography, Spatial Density & Quiet Chrome
- **Tabular Numerals Everywhere (`tabular-nums`):** Apply `font-variant-numeric: tabular-nums` to all numeric columns, timestamps, RSSI/heap telemetry, SHA-256 prefixes, MAC/eFuse chips, and KPI counters so columns align vertically and never jitter on live refetch.
- **Tight 3-Step Type Scale:**
  - Primary values / IDs: `14px–16px` semibold.
  - Labels / table cells: `13px–14px` regular/medium.
  - Micro-copy / timestamps / digests: `11px–12px` `text-muted-foreground`.
- **Quiet Chrome & Dual-Environment Themes:**
  - High-contrast **Light Mode** tuned for bright factory floors and daylight control rooms (crisp hairline borders, subtle slate surface elevation).
  - Deep charcoal **Dark Mode** (`#0f1115` canvas, `#161920` elevated surfaces — avoiding harsh `#000000` OLED smearing) for dim engineering labs.
- **★17 Density Toggle (`comfortable` vs `compact`):** Add a persisted non-sensitive UI preference (`data-density="compact"`) in `apps/web/src/lib/theme.tsx` and the sidebar/header controls so operators inspecting 100+ devices or audit logs can switch to compact 32px table rows.

### R1.2 Anti-Stoplight Semantic Status System
Replace generic `default` / `secondary` badges with a reusable `<StatusBadge>` component (`apps/web/src/components/statusBadge.tsx`):
- **Soft Tonal Surfaces:** Low-opacity tinted backgrounds with high-contrast matching text and subtle 1px borders (e.g., emerald tint for `healthy`/`succeeded`/`released`, amber tint for `warning`/`stale`/`testing`, crimson tint for `error`/`failed`/`revoked`, neutral slate for `draft`/`idle`/`unknown`).
- **Dual-Encoding (Icon/Dot + Color):** Every status pairs color with a distinct shape/icon (`CheckCircle2`, `AlertTriangle`, `XCircle`, `Clock`, `MinusCircle`) so status is readable by color-blind operators and on low-contrast bench monitors.
- **Alert Slicing:** Reserve high-contrast crimson strictly for states requiring immediate human action (`stale` provisioning job, `outcome_unknown` commissioning session, `error` health, tampered signature).

### R1.3 Three-Zone Live Operations Overview (`/admin`)
Replace the static Phase overview page with a live, data-driven **Three-Zone Operations Overview**:
1. **Overview Zone (KPI Strip):** Live counts queried from existing APIs — Active Devices, Fleet Health (`healthy` / `warning` / `error`), Open Provisioning Queue, Active OTA Deployments, Online Benches (`lastSeenAt < 5 min`).
2. **Attention / Exception Zone:** Pinned actionable exception list showing:
   - Stale provisioning jobs (`stale === true`, >30 min) with direct jump to cancel/inspect.
   - Commissioning sessions in `outcome_unknown` awaiting operator reconciliation.
   - Devices in `error` or `warning` derived health state.
3. **Action Zone:** Quick-launch shortcuts (Register Device, Queue Provisioning, Upload Firmware, Open `⌘K` Search) + recent Audit Log feed (when `audit:read` capability is present).

### R1.4 Operational Workflow Depth & Missing Detail Views
- **Label Studio Editor & ★14 Batch Print (`/label-templates`):**
  - Add split-pane SVG template editor with live sanitized preview (`POST /label-studio/preview`), click-to-insert allowlisted variable chips, inline XML sanitizer error display, Create Template & Publish Version (`PUT`) dialogs, and a **Batch Print Sheet** modal (`POST /label-print-jobs/batch` with columns/rows/gapMm).
- **Provisioning Job Detail (`/provisioning-jobs/$jobId`):**
  - Attempt timeline table, bounded tool diagnostics viewer, claiming bench metadata, and direct link to the device's `MatterManufacturingCredential` record.
- **Commissioning Sessions Panel (`/matter-identities`):**
  - Interactive table of commissioning sessions with **Start**, **Record Result** (`succeeded` / `failed` / `outcome_unknown`), **Reconcile** (mandatory notes field), **Retry**, and **Cancel** dialogs, plus observed **Matter Fabrics** table.
- **UX Polish Across All Pages:**
  - Skeleton loading states, standardized empty-state cards (explaining *why* empty + primary CTA), toast feedback (`sonner` or lightweight accessible toast banner) on mutations, and confirmation dialogs before destructive/irreversible actions (`Revoke`, `Retire`, `Cancel`).
  - **URL-Synced Filters (★11):** Sync search/status filters in query params on Devices, Provisioning Jobs, Audit Logs, and Diagnostics so operators can share filtered links.

### R1.5 Performance & Bundle Code-Splitting
- Currently `vite build` produces a single `626 kB` JS bundle. Convert all feature routes in `apps/web/src/router.tsx` to `React.lazy()` / TanStack Router lazy route components and configure `manualChunks` (`vendor-react`, `vendor-tanstack`, `vendor-ui`) in `apps/web/vite.config.ts` so the initial shell loads in **<200 kB gzipped**.

---

## Phase R2 — Hardened, Auditable Backend Server (`@aura/api`)

### R2.1 Perimeter, Headers & Payload Limits (OWASP ASVS V14)
- **Strict Body Size Limits:** Configure `express.json({ limit: '1mb' })` globally in `configurePlatform.ts`, with a dedicated `24mb` parser scoped *strictly* to `POST /api/admin/firmwares/upload` to prevent memory-exhaustion DoS on all other endpoints.
- **Complete Security Headers:** Add `Permissions-Policy: camera=(), microphone=(), geolocation=(), usb=()` and `Vary: Origin` alongside existing CSP, HSTS, COOP, CORP, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
- **Production Error Hygiene:** Ensure `AllExceptionsFilter` never leaks PostgreSQL constraint names, stack traces, or internal paths when `NODE_ENV=production`.

### R2.2 Automated Authorization & Surface Isolation Audit (OWASP ASVS V4)
- **Automated Route-Coverage Test (`tests/unit/security/routeAuthCoverage.test.ts`):**
  - Boots the NestJS route metadata explorer and asserts that **100%** of `/api/admin/**` controller handlers either carry `@RequireCapability(...)` or are explicitly in the tiny allowlist (`/auth/login`, `/auth/logout`, `/auth/me`, `/auth/sessions`, `/auth/password`).
  - Asserts **zero** `/api/agent/**` handlers rely on operator RBAC/CSRF and **zero** `/aura/**` handlers leak admin data.
- **BOLA / IDOR Verification:** Audit self-scoped session revocation (`DELETE /api/admin/auth/sessions/:id`) and password change endpoints to verify strict `userId === req.operator.userId` DB predicates.
- **Pino Log Redaction Test:** Add a unit test verifying `authorization`, `cookie`, `set-cookie`, `password`, `token`, `passcode`, `discriminator`, and `verifier` fields are always redacted in serialized Pino log output.

### R2.3 PostgreSQL Hardening & Graceful Shutdown
- **SSL/TLS & Statement Timeout:** Add optional `DB_SSL` (`false | true | require`), `DB_POOL_MAX` (default `10`), and `DB_STATEMENT_TIMEOUT_MS` (default `15000`) to `apps/api/src/config/env.schema.ts` and `DatabaseService`.
- **Graceful Shutdown Drain:** Enable `app.enableShutdownHooks()` in `main.ts` with a bounded drain timeout (`SHUTDOWN_TIMEOUT_MS`, default `10000`) so in-flight OTA streams and DB transactions finish cleanly on `SIGTERM`/`SIGINT`.
- **Least-Privilege DB Role Guide:** Document separate migration role (`CREATE/ALTER`) vs runtime application role (`SELECT/INSERT/UPDATE/DELETE` only) in `docs/operations/deployment.md`.

### R2.4 Distributed-Ready Rate Limiting
- Implement an optional `RedisSlidingWindowRateLimiter` (activated only when `REDIS_URL` is configured) behind the existing `RateLimiterStore` interface so multi-replica Kubernetes/Compose deployments share login lockout and per-IP/per-agent rate limits cleanly, while keeping zero-dependency in-memory rate limiting as the default for single-node and local dev.

### R2.5 Supply-Chain & CI Security Gate
- Change `pnpm audit --prod --audit-level=high` in `.github/workflows/ci.yml` from advisory (`|| true`) to a blocking release gate (with documented allowlist procedure if a transitive advisory has no upstream fix).

---

## Phase R3 — Robust Manufacturing Utility (`@aura/manufacturing-agent`)

### R3.1 Network Resilience & Bounded Retries
- Upgrade `AgentApiClient` (`apps/manufacturing-agent/src/apiClient.ts`):
  - Per-request `AbortSignal.timeout(30_000)` so a hung socket never stalls a bench indefinitely.
  - Exponential backoff with full jitter (e.g., 3 retries: 500ms → 1.5s → 4s) strictly for transient network errors (`ECONNRESET`, `ETIMEDOUT`) and HTTP `502`/`503`/`504`/`429` — **never** retrying `400`, `401`, `403`, `404`, or `409`.
  - Respect `Retry-After` header when present.

### R3.2 Full 10-Point Bench `--preflight` (Spec §7.2)
Expand `apps/manufacturing-agent/src/preflight.ts` to cover all 10 spec checks with clear PASS/WARN/FAIL remediation hints:
1. Configuration schema validation (`loadAgentConfig`)
2. Required tools present on `PATH` (`esptool.py`, `esp-matter-mfg-tool`)
3. Tool version compatibility matrix (esptool 3.x–5.x, mfg-tool 1.x–2.x)
4. Optional `ESP_IDF_PATH` / `version.txt` check (5.x/6.x)
5. Optional `ESP_MATTER_PATH` / `version.txt` check (1.x/2.x)
6. Partition offset & size alignment (`4096`-byte sector aligned, sane bounds)
7. Local artifact root exists and is `0o700` writable
8. Development attestation files check (when `development` profile configured)
9. Serial port exists and is readable/writable (for `esptool`/`esp-matter`)
10. Control plane `/api/agent/provisioning-jobs/claim` auth probe (distinguishes `401 UNAUTHORIZED` FAIL from `409 NO_JOB_AVAILABLE` PASS!)

### R3.3 Bench Artifact `--cleanup` CLI Mode
Add `--cleanup [--apply] [--days=N]` to `cli.ts`:
- Dry-run by default (lists candidate job directories and reclaimable bytes without deleting).
- `--apply` deletes directories older than `days` (default `MANUFACTURING_ARTIFACT_RETENTION_DAYS`).
- Skips any job ID listed in `AURA_AGENT_ACTIVE_JOB_IDS` and refuses to follow symlinks (`lstatSync().isSymbolicLink()`).

### R3.4 Structured Bench Logging & Operator Ergonomics
- Emit structured JSONL logs (with timestamp, `agentId`, `jobId`, `phase`, `durationMs`) to stdout in daemon mode, plus clean human-readable summary tables for `--toolchain`, `--preflight`, and `--dry-run` (with `--json` flag for machine parsing).
- Verify all unit tests cover retry backoff, timeout abort, 10-point preflight failure modes, and symlink-safe cleanup.

---

## Phase R4 — Elaborative Documentation & README

### R4.1 Production-Grade Root `README.md`
Rewrite the root [README.md](file:///Users/jrsarath/Documents/GitHub/Aura-Console/README.md) into a comprehensive, scannable entry point:
- **What Aura Console Is:** Clear value proposition + target hardware/protocol stack (ESP32-C6/S3, Matter 1.x, ECDSA P-256 firmware signing).
- **Architecture Diagram (Mermaid):** Control Plane (`@aura/api`), Operations Dashboard (`@aura/web`), Execution Plane (`@aura/manufacturing-agent`), Shared Packages (`@aura/contracts`, `@aura/matter-codec`), and PostgreSQL 16.
- **Five HTTP Surfaces & Security Invariants:** Concise summary table + non-negotiable guarantees (identity separation, honest-state, zero HSM secret storage, append-only audit).
- **5-Minute Quickstart:** Step-by-step local dev setup (Docker Postgres → `.env` → `db:migrate` → `cli:create-admin` / `db:seed` → `cli:doctor` → `pnpm dev`) AND Docker `full` profile deployment.
- **Complete CLI Reference:** Table of every workspace script (`cli:create-admin`, `cli:create-agent`, `cli:signing-generate-key`, `cli:doctor`, `db:seed`, `openapi:generate`, and `aura-manufacturing-agent` modes).
- **Testing & Verification Matrix:** Unit, PostgreSQL Testcontainers integration, module-structure enforcement, Matter codec vectors, and Playwright E2E.
- **Documentation Index:** Direct links to specsheet, implementation plan, refinement plan, engineering guidelines, deployment/backup runbooks, bench setup, HIL checklist, and STRIDE threat model.

### R4.2 Workspace READMEs & API Guide
- Add concise READMEs in `apps/api/README.md`, `apps/web/README.md`, `apps/manufacturing-agent/README.md`, and `packages/matter-codec/README.md` so each package is self-documenting.

---

## Phase R5 — Release Readiness & Verification Gate

### R5.1 Rich Development Seed (`pnpm --filter @aura/api db:seed`)
Expand `apps/api/scripts/seed/index.ts` (strictly refusing `NODE_ENV=production`) to idempotently seed a realistic demo environment:
- Admin + Operator + Viewer accounts (dev credentials printed once)
- 2 sample products (`AURA-SW1` Smart Switch, `AURA-SN1` Climate Sensor), hardware revisions, manufacturing profiles, and a manufacturing batch
- 5 sample devices across lifecycle states (`registered`, `provisioning_ready`, `provisioned`, `ready`), with sample telemetry check-ins across `healthy`, `warning`, and `error` states
- 1 mock agent credential (`bench-demo-01`)

### R5.2 ★21 Playwright End-to-End Smoke Suite
Add `tests/e2e/` with Playwright (`@playwright/test`) verifying the real browser experience against the running API + Web UI:
1. Unauthenticated redirect → Login with cookie + CSRF → Overview loads live KPIs.
2. `⌘K` global search locates a seeded device and navigates to `/devices/:publicDeviceId`.
3. Create Product → Hardware Revision → Device → Transition to `provisioning_ready`.
4. Upload `.bin` firmware (quarantined) → Sign → Import Artifact → Create & Promote Release.
5. Create Provisioning Job → Verify in queue; Register/Issue/Verify Matter Identity; Preview Label Studio SVG; Verify Fleet Health dashboard renders telemetry.
6. Viewer RBAC check: write buttons and admin-only navigation entries are hidden.

### R5.3 Versioning, Changelog & Docker Smoke Gate
- Initialize `CHANGELOG.md` for **`v3.0.0`** following Keep a Changelog format.
- Verify `docker build -t aura-console:v3.0.0 .` builds cleanly, runs as non-root `node` under `tini`, passes `HEALTHCHECK` (`GET /`), and serves `/admin` SPA + `/api/admin/**` + `/aura/**`.
- Execute a full **Release Sign-Off Checklist**:
  - [ ] `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` 100% green
  - [ ] Playwright E2E smoke suite green
  - [ ] `pnpm --filter @aura/api cli:doctor` returns `"ok": true`
  - [ ] `pnpm --filter @aura/api openapi:generate` produces clean diff
  - [ ] `apps/web` initial JS chunk <250 kB gzipped
  - [ ] `pnpm audit --prod --audit-level=high` clean
  - [ ] `docker build` & container healthcheck verified
  - [ ] `graphify update .` current
