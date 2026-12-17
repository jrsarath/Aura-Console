# Aura Console v3 — Module-by-Module Implementation Plan

**Status:** Draft for review · **Baseline:** clean-room scaffold on `main` (see `AGENTS.md`)
**Source of truth:** [`aura-console-specsheet.md`](./aura-console-specsheet.md). Where this plan and the
specsheet disagree, the specsheet wins unless a deviation is explicitly listed in
[§3 Spec Clarifications](#3-spec-clarifications--deviations).

Legend: **★ = feature added beyond the specsheet** (summarised in [§2](#2-added-features-beyond-the-specsheet)).

---

## Table of Contents

1. [Delivery Strategy & Phases](#1-delivery-strategy--phases)
2. [Added Features Beyond the Specsheet](#2-added-features-beyond-the-specsheet)
3. [Spec Clarifications & Deviations](#3-spec-clarifications--deviations)
4. [Cross-Cutting Engineering Conventions](#4-cross-cutting-engineering-conventions)
5. Modules
   - [M0 Platform Foundation](#m0--platform-foundation)
   - [M1 Identity, Sessions & RBAC](#m1--identity-sessions--rbac)
   - [M2 Audit Log](#m2--audit-log)
   - [M3 Operations Dashboard Shell](#m3--operations-dashboard-shell)
   - [M4 Product Catalogue](#m4--product-catalogue)
   - [M5 Physical Units & Traceability](#m5--physical-units--traceability)
   - [M6 Legacy OTA Filesystem & Download Logs](#m6--legacy-ota-filesystem--download-logs)
   - [M7 Firmware Signing](#m7--firmware-signing)
   - [M8 Firmware Artifacts & Releases](#m8--firmware-artifacts--releases)
   - [M9 OTA Delivery Control Plane](#m9--ota-delivery-control-plane)
   - [M10 Agent Credentials & Agent API Auth](#m10--agent-credentials--agent-api-auth)
   - [M11 Provisioning Control Plane](#m11--provisioning-control-plane)
   - [M12 Manufacturing Evidence](#m12--manufacturing-evidence-matter-manufacturing-credentials)
   - [M13 Manufacturing Agent (Execution Plane)](#m13--manufacturing-agent-execution-plane)
   - [M14 Matter Identity](#m14--matter-identity)
   - [M15 Matter Codecs & Onboarding Assets](#m15--matter-codecs--onboarding-assets)
   - [M16 Label Studio & Print Jobs](#m16--label-studio--print-jobs)
   - [M17 Matter Commissioning Control Plane](#m17--matter-commissioning-control-plane)
   - [M18 Device Diagnostics & Fleet Health](#m18--device-diagnostics--fleet-health)
   - [M19 Retention & Background Workers](#m19--retention--background-workers)
   - [M20 Deployment, Operations & Release Engineering](#m20--deployment-operations--release-engineering)
6. [Testing Strategy](#6-testing-strategy)
7. [Decisions](#7-decisions)

---

## 1. Delivery Strategy & Phases

Each module is a vertical slice: **schema + migration → service + state machine → controller + DTOs →
audit actions → UI pages → tests**. A module is "done" only when every acceptance criterion in its section
passes in CI.

### 1.1 Module Dependency Graph

```mermaid
flowchart TD
  M0["M0 Platform Foundation"] --> M1["M1 Identity & RBAC"]
  M0 --> M2["M2 Audit Log"]
  M1 --> M2
  M1 --> M3["M3 Dashboard Shell"]
  M2 --> M4["M4 Product Catalogue"]
  M4 --> M5["M5 Physical Units"]
  M0 --> M6["M6 Legacy OTA Filesystem"]
  M6 --> M7["M7 Firmware Signing"]
  M7 --> M8["M8 Artifacts & Releases"]
  M4 --> M8
  M5 --> M9["M9 OTA Delivery"]
  M8 --> M9
  M1 --> M10["M10 Agent Credentials"]
  M5 --> M11["M11 Provisioning"]
  M10 --> M11
  M8 --> M11
  M11 --> M12["M12 Manufacturing Evidence"]
  M11 --> M13["M13 Manufacturing Agent"]
  M12 --> M14["M14 Matter Identity"]
  M14 --> M15["M15 Codecs & Onboarding"]
  M15 --> M16["M16 Label Studio"]
  M14 --> M17["M17 Commissioning"]
  M5 --> M18["M18 Diagnostics"]
  M9 --> M18
  M17 --> M18
  M0 --> M19["M19 Retention Workers"]
  M18 --> M19
  M19 --> M20["M20 Deployment & Ops"]
```

### 1.2 Phases & Milestones

| Phase | Modules | Milestone / Exit Criteria |
| --- | --- | --- |
| **P0 — Foundation** | M0 (finish), M3 shell skeleton | Error envelope, request IDs, structured logging, rate limiter, Testcontainers CI green. |
| **P1 — Access & Audit** | M1, M2, M3 (login, layout, operators) | Admin can bootstrap via `create-admin`, log in, manage operators; every mutation audited. |
| **P2 — Catalogue & Units** | M4, M5 | Products → revisions → profiles → batches → devices with atomic `publicDeviceId` minting. |
| **P3 — Firmware & OTA** | M6, M7, M8, M9 | Import + sign artifacts, promote releases with deep verification, single-device OTA with device reports. |
| **P4 — Manufacturing** | M10, M11, M12, M13 | Bench agent claims jobs, runs `mock` + `esp-matter` providers, reports evidence; no secret crosses the boundary. |
| **P5 — Matter** | M14, M15, M16, M17 | Identity lifecycle, spec-verified codecs, label printing, operator-recorded commissioning with reconciliation. |
| **P6 — Fleet & Ops** | M18, M19, M20 | Diagnostics ingestion + fleet health, retention workers, production deployment runbook. |

Suggested sizing (1 full-time engineer, AI-assisted): P0 ~1 wk, P1 ~2 wk, P2 ~2 wk, P3 ~3 wk, P4 ~3 wk,
P5 ~3 wk, P6 ~2 wk. Phases P3 and P4 can run in parallel with two engineers after P2.

---

## 2. Added Features Beyond the Specsheet

These are proposals. None of them weaken a spec invariant. Items marked **Needs decision** touch an area
where the specsheet is strict and require explicit sign-off before implementation.

| # | Feature | Module | Why it is useful | Spec impact |
| --- | --- | --- | --- | --- |
| ★1 | **Request ID correlation** (`X-Request-Id` accept/generate, echoed in response, logs, audit `requestId`) | M0 | End-to-end tracing across UI → API → audit → logs. Spec already has `AuditLog.requestId` but no generator. | None — fills a gap. |
| ★2 | **Stable error envelope with machine codes** (`{ statusCode, error, code, message, details, requestId }`) | M0 | UI and agent can branch on `code` (`OUTCOME_REQUIRES_RECONCILIATION`, `IDENTITY_CONFLICT` …) instead of parsing messages. | None. |
| ★3 | **OpenAPI 3.1 documents per surface** (admin, agent, device) generated at build time, not served publicly | M0 | Contract review, typed clients, firmware team reference for `/aura/**`. | None — artifacts only, no new HTTP route. |
| ★4 | **Shared response types in `@aura/contracts`** + typed web API client | M0/M3 | Compile-time API drift detection between `apps/api` and `apps/web`. | None. |
| ★5 | **"My sessions" view** — list own active sessions (IP, UA, last seen) and revoke individually | M1 | Operators can kill a forgotten session on a shared bench PC. Uses existing `Session` entity. | Adds `GET/DELETE /api/admin/auth/sessions[/:id]` (self-scoped). |
| ★6 | **DB-enforced append-only audit** (PostgreSQL trigger rejecting `UPDATE`/`DELETE` on `audit_logs` except by retention role) | M2 | Defence in depth: application bugs cannot rewrite history. | Strengthens §2.2. |
| ★7 | **Audit log CSV/NDJSON export** (admin, filtered, streamed, itself audited) | M2 | Compliance hand-off and offline review; precursor to roadmap WORM export. | Adds `GET /api/admin/audit-logs/export`. |
| ★8 | **Global search / command palette (⌘K)** by `publicDeviceId`, serial, MAC, eFuse, batch code, release version | M3 | Fastest path for bench operators holding a physical unit. Results keep the five identifiers visually distinct. | Adds `GET /api/admin/search?q=` (capability-filtered). |
| ★9 | **Unified device timeline** — chronological merge of lifecycle transitions, provisioning attempts, identity changes, OTA attempts, commissioning attempts, diagnostics, audit entries | M5/M18 | One place to answer "what happened to this unit?". Read-only projection, no new storage. | Adds `GET /api/admin/devices/:id/timeline`. |
| ★10 | **Bulk device registration via CSV** into a batch (serials optional, dry-run preview, all-or-nothing transaction) | M5 | Registering 200 units one by one is impractical. Still traceability-only (no stock quantities). | Adds `POST /api/admin/manufacturing-batches/:id/devices/import`. |
| ★11 | **URL-synced table state** (filters, sort, pagination in query string) + cursor pagination on all list endpoints | M3 | Shareable links ("all failed jobs in batch B-042"), stable paging on large tables. | None. |
| ★12 | **Bench / agent fleet status panel** (agents with `lastSeenAt`, effective status, current job, last error) | M10 | Shows whether a bench is alive before an operator queues work. Uses existing fields. | Read-only UI over existing data. |
| ★13 | **Stale provisioning job detector** (flags `claimed`/`running` jobs older than a threshold as `stale` in UI + audit warning; never auto-fails) | M11/M19 | Spec roadmap §10.3 #8 asks for timeout sweeps; honest-state forbids silent auto-transition, so we *flag* rather than mutate. | Derived field only; no new status. |
| ★14 | **Batch label printing** — one multi-page/sheet SVG for N devices, each sub-label validated individually | M16 | Printing a whole batch at once on the line. Every included device still gets its own `LabelPrintJob`. | Adds `POST /api/admin/label-print-jobs/batch`. |
| ★15 | **Development seed CLI** (`db:seed`) creating demo catalogue, devices, mock-signed firmware, mock agent | M0 | Instant realistic local environment for UI work and demos. Refuses to run in `production`. | None. |
| ★16 | **`aura doctor` CLI** for the API host — checks DB connectivity/migrations, signing key mode `0600` & parse, `FIRMWARE_DIR` writability, web dist presence | M20 | Pre-deploy readiness check without adding a new HTTP surface. | None. |
| ★17 | **Dark mode + density toggle** persisted in a non-sensitive cookie/`localStorage` preference (never tokens) | M3 | Factory floors vs offices. | None (preference only). |
| ★18 | **Release readiness checklist UI** — live per-reason blocker list before promoting `testing → released` | M8 | Turns the `409` blocker list into a pre-flight view. Backed by a dry-run endpoint. | Adds `GET /api/admin/firmware-releases/:id/readiness`. |
| ★19 | **Agent `--dry-run` job mode** — claims nothing; fetches a job's spec by ID (read-only agent endpoint) and prints the planned 7-step sequence | M13 | Bench engineers can verify configuration before touching silicon. | **Needs decision:** adds read-only `GET /api/agent/provisioning-jobs/:id/plan`. |
| ★20 | **Prometheus metrics on a separate, non-public port** (`METRICS_PORT`, disabled by default, bind `127.0.0.1`) | M20 | Ops visibility (request rates, job queue depth, OTA outcomes). | **Needs decision:** spec §1.3 defines exactly five surfaces; this would be a sixth listener (off by default). |
| ★21 | **Playwright end-to-end smoke suite** (login, create product → device, sign + release, mock provisioning) | Testing | Catches cross-module regressions the unit tests cannot. | None. |
| ★22 | **Firmware upload with quarantine** (spec roadmap §10.3 #1, capabilities already reserved) | M6/M8 | Removes the need for shell access to `FIRMWARE_DIR`. | Pulls a roadmap item forward — **Needs decision** on scheduling. |

---

## 3. Spec Clarifications & Deviations

The specsheet was written against a document database (MongoDB terms: `$inc`, TTL indexes, ObjectId).
We chose **PostgreSQL 16 + Drizzle ORM**. The table below records how each concept is translated, plus minor
spec inconsistencies and the resolution adopted.

### 3.1 MongoDB → PostgreSQL Translation

| Spec concept | PostgreSQL implementation |
| --- | --- |
| Primary key `id` (ObjectId) | `uuid` **UUIDv7** generated app-side (time-ordered, index-friendly). Lookup routes still test `PUBLIC_DEVICE_ID_PATTERN` **before** UUID parsing (spec §2.4 rule is kept even though ObjectId collision no longer applies). |
| Partial unique index (`terminal: false`, `current: true`) | Native partial unique index: ``uniqueIndex('…').on(t.deviceId).where(sql`${t.terminal} = false`)``. |
| Partial unique on non-null string (`serialNumber`, MAC, eFuse) | ``uniqueIndex(...).where(sql`... IS NOT NULL`)`` (Postgres already treats NULLs as distinct, but the explicit predicate documents intent). |
| Atomic `$inc` on `DeviceSequence` | `INSERT … ON CONFLICT (product_id) DO UPDATE SET last_sequence = device_sequences.last_sequence + 1 RETURNING last_sequence`, capped at 999999 (`409 SEQUENCE_EXHAUSTED`). |
| Atomic `attemptCount` `$inc` | `UPDATE … SET attempt_count = attempt_count + 1 … RETURNING attempt_count` inside the same transaction that inserts the attempt. |
| Conditional updates (e.g. `credentialKind: 'none'` guard) | Compare-and-set: `UPDATE … WHERE id = $1 AND status = $expected RETURNING *`; zero rows → `409`. |
| Atomic job claim | `SELECT … WHERE status = 'requested' ORDER BY requested_at FOR UPDATE SKIP LOCKED LIMIT 1` then update in one transaction. |
| TTL index on `Session.expiresAt` | Expiry enforced on every read; physical deletion by retention worker (M19). |
| TTL index on `DeviceDiagnosticEvent.createdAt` (30 days) | Retention worker deletes in bounded batches; optionally monthly range partitions (decision D4). |
| Embedded sub-documents (`matter`, `tooling`, `verification.steps[]`, `artifacts[]`) | `jsonb` columns validated by Zod schemas at the repository boundary; frequently filtered fields (e.g. `verification_status`) are promoted to real columns. |
| Closed enums | `text` columns + `CHECK (col IN (…))` generated from `@aura/contracts` arrays (avoids painful `ALTER TYPE` migrations of `pgEnum`). |
| `email` lowercase uniqueness | Normalise to lowercase in DTO transform + unique index on `lower(email)`. |
| Timestamps | `timestamptz` everywhere; server clock authoritative. |

### 3.2 Spec Inconsistencies Resolved

| Location | Issue | Resolution |
| --- | --- | --- |
| §2.9 vs §6 | Diagnostic event `message` is ≤256 in §2.9 but "≤256–500" in §6. | Use **256** (stricter). |
| §5.4 | Mock provider verifies to `self_consistency`; MatterIdentity enum uses `self_consistent`. | Use `self_consistent` everywhere. |
| §2.3 | Product `code` regex allows lowercase (`^[A-Za-z]…`) but says "uppercase". | Accept any case on input, **normalise to uppercase**, validate with `^[A-Z][A-Z0-9]{1,7}$`. |
| §2.4 | ObjectId collision note for 12-char IDs. | Irrelevant with UUIDs, but the regex-first lookup order is retained and tested. |
| §3.7 | Rotating file application logs. | Structured JSON to stdout (12-factor) **plus** optional rotating file transport when `LOG_DIR` is set; `LOG_MAX_FILES` honoured. |
| §9.1 | `DB_URI`/`DB_HOST`… naming. | `DATABASE_URL` preferred; discrete `DB_*` vars supported as fallback (already implemented). |

---

## 4. Cross-Cutting Engineering Conventions

### 4.1 API Module Layout (NestJS)

```text
apps/api/src/modules/<module>/
  <module>.module.ts
  <module>.controller.ts        # thin: DTO in, service call, response mapping
  <module>.service.ts           # business rules + state machines
  <module>.repository.ts        # Drizzle queries only; returns plain domain objects
  <module>.dto.ts               # class-validator DTOs (whitelist + forbidNonWhitelisted)
  <module>.state-machine.ts     # pure transition tables, unit-tested exhaustively
  <module>.schema.ts            # Drizzle table definitions (re-exported by database/schema/index.ts)
  <module>.spec.ts              # integration tests (Testcontainers Postgres)
```

### 4.2 State Machines

Every lifecycle entity gets a pure `TRANSITIONS: Record<Status, readonly Status[]>` table and an
`assertTransition(from, to)` helper that throws `409 INVALID_TRANSITION` with `{ from, to, allowed }`.
Tables live in `@aura/contracts` so the web UI renders only valid action buttons. Tests enumerate the full
cartesian product of states.

### 4.3 Error Codes

`ApiException(status, code, message, details?)` with codes defined as a closed union in `@aura/contracts`
(`VALIDATION_FAILED`, `INVALID_TRANSITION`, `IMMUTABLE_FIELD`, `PARENT_MISMATCH`, `NOT_FOUND`,
`CONFLICT_DUPLICATE`, `SEQUENCE_EXHAUSTED`, `RELEASE_NOT_READY`, `IDENTITY_CONFLICT`,
`PRODUCTION_PROVIDER_UNAVAILABLE`, `CONTROLLER_INTEGRATION_UNAVAILABLE`, `OUTCOME_REQUIRES_RECONCILIATION`,
`COMMISSIONING_DATA_BLOCKED`, `RATE_LIMITED`, …).

### 4.4 Audit Actions

A closed `AUDIT_ACTIONS` union in `@aura/contracts`, named `<domain>.<verb>` (e.g. `product.create`,
`firmware.sign`, `matterIdentity.issueRequested`). Each module section lists its actions. Services call
`audit.record()` inside the same DB transaction as the mutation for fail-closed actions; fail-open actions
are recorded after commit and errors are logged, never thrown.

### 4.5 Pagination, Filtering, Sorting

All list endpoints: `?limit=` (default 50, max 200), `?cursor=` (opaque base64url of `(createdAt, id)`),
module-specific filters, `?sort=` from an allowlist. Response: `{ items, nextCursor }`.

### 4.6 Capability Enforcement

`@RequireCapability('products:write')` on every handler. `CapabilityGuard` is registered globally for
`/api/admin/**` and fails closed (`403`) when metadata is missing — a lint/test asserts every admin route
declares exactly one capability.

### 4.7 Web Feature Layout

```text
apps/web/src/features/<module>/
  api.ts            # TanStack Query hooks (query keys namespaced by module)
  <entity>-list-page.tsx
  <entity>-detail-page.tsx
  <entity>-dialogs.tsx
  <entity>-status-badge.tsx
  *.test.tsx
```

UI rules (from `.agents/skills/shadcn`): semantic tokens, `flex gap-*`, `FieldGroup`/`Field` forms, `Badge`
for statuses, `Alert` for honest-state disclosures, `Empty` for empty states, `Skeleton` for loading,
capability-gated write controls.

---

## M0 — Platform Foundation

**Spec refs:** §1.3, §3.5, §3.6, §3.7, §9.1 · **Depends on:** — · **Status:** partially scaffolded.

### Goal
Provide every shared primitive later modules need, so feature modules contain only domain logic.

### Scope
1. **Config** — `env.schema.ts` (done). Add `REQUEST_ID_HEADER`, log transport options, worker toggles.
2. **Database** — Drizzle + `pg` pool (done). Add migration runner on boot (opt-in `DB_MIGRATE_ON_BOOT`, default off in prod), transaction helper `db.tx(fn)`, UUIDv7 generator, `text`+CHECK enum helper built from contract arrays.
3. **Request context** ★1 — `AsyncLocalStorage` holding `requestId`, `actor`, `ip`, `userAgent`; accepts inbound `X-Request-Id` (validated `^[A-Za-z0-9._-]{8,64}$`) or generates UUIDv7; echoes it in responses.
4. **Client IP resolution** — `req.ip` only, honouring `TRUST_PROXY` (done in platform setup); helper `clientIp(req)`.
5. **Error envelope** ★2 — global exception filter mapping `ApiException`, `HttpException`, class-validator errors (`VALIDATION_FAILED` with field paths), Drizzle unique violations (`23505` → `409 CONFLICT_DUPLICATE`), and unknown errors (`500`, message hidden in production).
6. **Structured logging** — `pino` (via `nestjs-pino`) JSON logs with `requestId`; redaction paths for `authorization`, `cookie`, `set-cookie`, `password`, `token`; optional rotating file transport (`LOG_DIR`, `LOG_MAX_FILES`).
7. **Rate limiter** — in-process sliding-window limiter (`RateLimiterService`) with named policies matching §3.6; prefix middlewares for `/api/admin`, `/aura`, `/api/agent` (`0` disables); per-route decorators `@RateLimit('login-ip')`. Returns `429 RATE_LIMITED` with `Retry-After`. Interface allows a Redis/Postgres backend later (roadmap §10.3 #10).
8. **Security headers & surfaces** — done; add `Cache-Control: no-store` on all `/api/**` responses after auth middleware is real.
9. **OpenAPI generation** ★3 — `@nestjs/swagger` decorators; build step writes `openapi/admin.json`, `openapi/agent.json`, `openapi/device.json`. Never mounted as an HTTP route.
10. **Seed CLI** ★15 — `pnpm --filter @aura/api db:seed` (refuses when `NODE_ENV=production`).
11. **Test harness** — Testcontainers PostgreSQL fixture, per-test-file schema reset via migrations, `createTestApp()` helper wiring `configurePlatform`.

### Acceptance Criteria
- Unknown error returns `{ statusCode: 500, code: 'INTERNAL', requestId }` with no stack trace in production mode.
- `X-Request-Id` round-trips; invalid inbound IDs are replaced, not echoed.
- Rate-limit tests prove 31st login attempt per IP in 15 min returns `429` (fake clock).
- Logs never contain `Authorization`/`Cookie` values (snapshot test of redaction).
- CI runs integration tests against a real Postgres container.

---

## M1 — Identity, Sessions & RBAC

**Spec refs:** §2.2 (User, Session), §3.1, §3.2, §4.3 Auth/Operators, §9.3 `create-admin` · **Depends on:** M0.

### Data Model

**`users`**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | UUIDv7 |
| `email` | text | lowercase; unique index on `lower(email)` |
| `name` | text | ≤120 |
| `password_hash` | text | `scrypt$N$r$p$salt$hash`; **excluded from default select** (repository exposes `findWithPasswordHash` separately) |
| `role` | text CHECK | `viewer \| operator \| admin` |
| `status` | text CHECK | `active \| disabled` |
| `failed_login_attempts` | int | default 0 |
| `locked_until` | timestamptz null | |
| `last_login_at`, `password_changed_at`, `created_at`, `updated_at` | timestamptz | |

**`sessions`**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `token_hash` | char(64) unique | SHA-256 hex of 32-byte token |
| `csrf_token_hash` | char(64) | |
| `user_id` | uuid FK → users | index `(user_id, revoked_at)` |
| `expires_at` | timestamptz | sliding idle expiry; index for sweeper |
| `absolute_expires_at` | timestamptz | hard ceiling |
| `last_seen_at`, `revoked_at` | timestamptz | |
| `ip` | inet/text | |
| `user_agent` | text ≤512 | |

### Services
- **`PasswordService`** — scrypt (`N = SCRYPT_COST`, `r=8`, `p=1`, keylen 32, salt 16, `maxmem 256 MiB`), self-describing format, `timingSafeEqual`; `verifyDummy()` against a precomputed hash for unknown emails; `needsRehash()` when stored `N` differs from config (rehash transparently on successful login).
- **`PasswordPolicy`** — length 12–128; reject single repeated character; reject containing email local-part or name tokens ≥3 chars (case-insensitive); denylist (bundled top-10k common passwords + `auraotaadmin`, `auraconsoleadmin`); returns all violations at once.
- **`LockoutPolicy`** — 5 consecutive failures → lock for `1m, 2m, 4m, 8m, 15m (cap)` based on overflow count; generic `401 INVALID_CREDENTIALS` for unknown user, wrong password, disabled, or locked accounts — locked responses never reveal lock state or `Retry-After`, to prevent enumeration.
- **`SessionService`** — mint 32-byte token + CSRF token, store hashes; `resolve(token)` checks `revoked_at`, `expires_at`, `absolute_expires_at`; slides `expires_at` at most once per 60 s; `revokeAllForUser(userId, exceptSessionId?)`.
- **`CsrfMiddleware`** — non-safe verbs require `X-CSRF-Token` matching session `csrf_token_hash` (`timingSafeEqual` on hashes) **and** `Origin` ∈ `ADMIN_ALLOWED_ORIGINS` or same-origin; missing Origin on non-safe verbs → reject.
- **`AdminAuthMiddleware`** — replaces the current fail-closed stub; applies to all `/api/admin/**` except `POST /api/admin/auth/login`; attaches `req.actor = { userId, email, role, capabilities, sessionId }`.
- **`CapabilityGuard`** + `@RequireCapability()` — global; missing metadata → `403`.

### Cookies
- `aura_session`: `HttpOnly; SameSite=Strict; Path=/; Secure` (when `cookieSecure`); `Domain` from `COOKIE_DOMAIN`; `Max-Age` = absolute TTL.
- `aura_csrf`: same but **not** HttpOnly (readable by SPA).

### API (`/api/admin`)

| Method & Path | Capability | Behaviour |
| --- | --- | --- |
| `POST /auth/login` | public, rate-limited (IP 30/15m, IP+email 10/15m) | Verify, reset counters, set cookies, return `{ user, capabilities, session: { expiresAt, absoluteExpiresAt } }`. |
| `POST /auth/logout` | any session | Revoke current, clear cookies, `204`. |
| `GET /auth/session` | any session | Current user, capabilities, expiries. |
| `POST /auth/password` | any session | Requires current password; policy check; revokes all *other* sessions; `204`. |
| `GET /auth/sessions` ★5 | any session | Own active sessions (current flagged). |
| `DELETE /auth/sessions/:id` ★5 | any session | Revoke own session by ID. |
| `GET /users`, `GET /users/:id` | `users:read` | Never returns `password_hash`. |
| `POST /users` | `users:manage` | Creates user; if password omitted, generates 32-char unambiguous password returned **once**. |
| `PATCH /users/:id` | `users:manage` | name/role/status. Self role/status change → `400`. Demote/disable last active admin → `409`. Role/status change revokes all sessions of target. |
| `POST /users/:id/password` | `users:manage` | Admin reset; generated or supplied; revokes all target sessions; returns generated password once. |

### CLI — `create-admin`
`pnpm --filter @aura/api cli create-admin --email … --name … [--role admin] [--update] [--password-stdin]`.
Password sources: stdin or `ADMIN_PASSWORD`; never a flag. Generated password printed once to stdout.
Applies policy and revokes sessions on `--update`.

### Audit Actions
`auth.login` (success/failure), `auth.logout`, `auth.lockout`, `auth.passwordChange`, `auth.sessionRevoke`,
`user.create`, `user.update`, `user.roleChange`, `user.statusChange`, `user.passwordReset`.

### UI
`/login` (FieldGroup form, generic errors, preserves `?next=`), `/account` (profile, change password, ★5
sessions list), `/users` (admin: table, create dialog, edit dialog, reset-password dialog with one-time
secret modal requiring acknowledgement).

### Acceptance Criteria
- Login timing for unknown email vs wrong password differs by < 10 % (statistical test over 50 runs, tolerance documented).
- 6th failed login locks for 1 min; locked account with correct password still gets generic `401`.
- `POST` without CSRF header → `403`; with wrong Origin → `403`; `GET` without CSRF → OK.
- Unknown `/api/admin/whatever` without session → `401`, with session → `404`.
- Disabling a user immediately invalidates their open sessions.
- Last-admin protection covered for both demote and disable.

---

## M2 — Audit Log

**Spec refs:** §2.2 AuditLog, §3.7, §4.3 Logs & Audit · **Depends on:** M0, M1.

### Data Model — `audit_logs`
`id`, `actor_user_id` (nullable — system/agent/device), `actor_email`, `actor_type` (`user | agent | device | system`) ★,
`action` (CHECK against `AUDIT_ACTIONS`), `result` (`success | failure`), `target_type`, `target_id`,
`ip`, `user_agent`, `request_id`, `metadata jsonb`, `created_at`.
Indexes: `(created_at DESC)`, `(actor_user_id, created_at DESC)`, `(action, created_at DESC)`,
`(target_type, target_id, created_at DESC)` ★ (needed for device timeline ★9).

### Behaviour
- **Sanitiser** — recursive, depth ≤3, ≤50 keys/items per level, strings ≤512 chars, drops keys matching `/pass|secret|token|cookie|authorization|api[-_]?key|credential|session|private[-_]?key|hash/i`. Fuzz-tested.
- **Fail-open** default: write after commit; on failure log `audit.write_failed` at `error` level.
- **Fail-closed** for `firmware.sign` and `matterIdentity.issueRequested`: audit row inserted in the same transaction *before* the side effect; if it fails the operation aborts with `503 AUDIT_UNAVAILABLE`.
- **Append-only** — no update/delete API; ★6 trigger `BEFORE UPDATE OR DELETE ON audit_logs` raising unless `current_setting('aura.retention', true) = 'on'` (set only by the retention worker, which is a no-op while `AUDIT_LOG_RETENTION_DAYS=0`).

### API
- `GET /api/admin/audit-logs` (`audit:read`) — filters `actor`, `action`, `result`, `targetType`, `targetId`, `from`, `to`; cursor pagination.
- `GET /api/admin/audit-logs/export?format=csv|ndjson` ★7 (`audit:read`) — streamed, same filters, max 100k rows, records `audit.export`.

### UI
`/audit-logs` (admin): filter bar, table with expandable sanitised metadata JSON, link-outs to targets, export button.

### Acceptance Criteria
- Sanitiser test corpus: nested secrets at depth 1–4, arrays of 60 items, 10 KB strings.
- Signing with audit DB failure injected → signature not written, `503`.
- Direct SQL `UPDATE audit_logs` fails under the application role.

---

## M3 — Operations Dashboard Shell

**Spec refs:** §1.2 (3), §8 · **Depends on:** M1 (for auth flows) · Runs in parallel with M1/M2.

### Scope
- **Routing** — TanStack Router (decision D2) with `basepath: '/admin'`; route tree mirrors §8.1. Route-level `beforeLoad` guard: no session → redirect `/login?next=…`; missing capability → in-app "Not permitted" page (server still authoritative).
- **Session bootstrap** — `useSession()` query on `GET /auth/session`; capabilities exposed via `useCan('devices:write')` and `<Can capability="…">` wrapper.
- **API client** — existing `adminFetch` extended with: typed responses (★4), `ApiError.code`, global `401` handler (clear query cache → redirect to login preserving destination), blob download helper for firmware/SVG (§8.2).
- **Layout** — shadcn `Sidebar` (primary, Firmware group, Catalogue group, secondary/admin group per §8.1), top bar with ★8 command palette, user menu (account, logout), ★17 theme toggle.
- **Shared components** — `DataTable` (TanStack Table + ★11 URL state + cursor paging), `StatusBadge` factory driven by contract state tables, `IdentifierChip` (distinct icon/colour per identifier kind: internal ID, `publicDeviceId`, serial, MAC, eFuse, OTA namespace), `HonestStateAlert`, `OneTimeSecretDialog` (requires checkbox acknowledgement before close), `ConfirmDialog` (AlertDialog), `EmptyState`, `JsonViewer`.
- **Overview page** — counts per device status, recent failed jobs, releases in testing, fleet health summary (filled incrementally as modules land).
- **Command palette** ★8 — `GET /api/admin/search?q=` returning grouped results; recognises patterns (`PUBLIC_DEVICE_ID_PATTERN`, MAC, eFuse hex, semver) to rank exact matches first.

### Acceptance Criteria
- No token or session data ever written to `localStorage`/`sessionStorage` (test spies on Storage).
- Logout clears TanStack Query cache entirely.
- Each write button hidden for a viewer fixture (snapshot tests per page).
- Lighthouse accessibility ≥ 90 on login and devices list.

---

## M4 — Product Catalogue

**Spec refs:** §2.3, §4.3 Product Catalogue · **Depends on:** M1, M2.

### Data Model
**`products`** — `id`, `code` (unique, uppercase), `name`, `slug` (unique, derived lowercase ≤80), `description` ≤2000, `status` (`active|inactive`), `matter_vendor_id` int CHECK 1..65535, timestamps.

**`hardware_revisions`** — `id`, `product_id` FK, `code` (uppercase ≤32), `name`, `chip` ≤32, `flash_size` bigint CHECK 1..1 GiB, `partition_scheme` ≤64, `esp_idf_version` ≤40, `esp_matter_version` ≤40, `active` bool, timestamps. Unique `(product_id, code)`.

**`manufacturing_profiles`** — `id`, `product_id`, `hardware_revision_id`, `name`, `description`, `provisioning_provider` (lowercase slug ≤64), `firmware_reference jsonb` (`{device, hardwareRevision, filename}` or null), `matter jsonb` (`{vendorId, productId, deviceType, credentialProvider}`), `tooling jsonb`, `commissioning jsonb` (`{discriminatorMode, passcodeMode}` ∈ random/fixed/derived), `esp_matter jsonb` (`{credentialProfile default 'development', manufacturingPartitionLabel}`), `active`, timestamps. Unique `(product_id, hardware_revision_id, name)`; index `hardware_revision_id`.

### Rules
- `code`/`slug` immutable (`400 IMMUTABLE_FIELD` if present in PATCH DTO — PATCH DTOs deliberately include these fields only to reject them with a clear message).
- Slug derived from name at creation; collision → `409` (no auto-suffix; codes and slugs are permanently reserved).
- Revision: `product_id`, `code` immutable; parent must exist.
- Profile: `product_id`, `hardware_revision_id` immutable; `revision.product_id === product_id` else `400 PARENT_MISMATCH`; nested sections replaced wholesale on PATCH (`null` clears); `firmwareReference` all-or-nothing; zero secret fields (DTO + a test that scans DTO property names against the forbidden-secret regex).
- No deletes — status toggles only.
- `fixed` passcode/discriminator mode is *metadata only*; the actual values never reach the control plane (enforced by DTO shape).

### API
Standard `GET list / POST / GET :id / PATCH :id` for `/products`, `/hardware-revisions` (filter `productId`, `active`), `/manufacturing-profiles` (filters `productId`, `hardwareRevisionId`, `active`).

### Audit Actions
`product.create|update|statusChange`, `hardwareRevision.create|update|statusChange`,
`manufacturingProfile.create|update|statusChange`.

### UI
`/products`, `/hardware-revisions`, `/manufacturing-profiles`: list + create/edit dialogs; profile editor uses sectioned form (Matter, Tooling, Commissioning, ESP-Matter) with explicit "clear section" actions; product detail shows child revisions and profiles.

### Acceptance Criteria
- `code: 'aurs'` stored as `AURS`; `code: 'A'` rejected; PATCH containing `code` → `400`.
- Profile with revision from another product → `400 PARENT_MISMATCH`.
- PATCH `{ matter: null }` clears section; partial `firmwareReference` → `400`.
- Unknown field `passcode` in profile DTO → `400` (forbidNonWhitelisted).

---

## M5 — Physical Units & Traceability

**Spec refs:** §2.4, §4.3 Physical Units · **Depends on:** M4.

### Data Model
**`manufacturing_batches`** — `id`, `code` (unique uppercase ≤64), `name`, `notes` ≤2000, `product_id`, `hardware_revision_id`, `manufacturing_profile_id`, `firmware_reference jsonb`, `status` (`draft|active|completed|cancelled`), timestamps. Indexes `(created_at DESC)`, `(product_id, created_at DESC)`. `device_count` is computed (`COUNT(*)` subquery / grouped join), never stored.

**`device_sequences`** — `product_id` PK, `last_sequence` int, `created_at`.

**`devices`** — `id`, `public_device_id` (unique), `serial_number` (partial unique non-null, uppercase ≤64), `product_id`, `hardware_revision_id`, `manufacturing_profile_id` null, `manufacturing_batch_id` null, `status`, `provisioning_status`, `commissioning_status`, `mac_address` (partial unique, lowercase EUI-48), `efuse_id` (partial unique, uppercase 12/16 hex), `current_firmware jsonb` (legacy OTA ref), `current_firmware_release_id` null, `manufacturing_credential_id` null, `matter_identity_id` null, timestamps. Indexes per spec.

> `hardwareIdentity` is flattened into two columns so partial unique indexes are trivial; the API still exposes `hardwareIdentity: { macAddress, efuseId }`.

### Rules
- **Batch transitions:** `draft → active|cancelled`, `active → completed|cancelled`; terminal otherwise. Immutables: `code`, `product_id`, `hardware_revision_id`, `manufacturing_profile_id`. Parent consistency checked across all three.
- **Device creation:** mint `publicDeviceId` = `<PRODUCT.CODE>-<6-digit>` via atomic sequence in the same transaction as the insert; product must be `active`; revision must belong to product; optional profile/batch must match product + revision; batch must be `draft|active`.
- **Device status ladder:** exactly the spec table; `retired` terminal and immutable (any mutation except idempotent re-retire → `409`).
- **Editable only in `registered`:** `manufacturingProfileId`, `manufacturingBatchId`, `serialNumber`.
- **Write-once hardware identity:** MAC/eFuse may go `null → value` once; any change → `409 IDENTITY_CONFLICT`. Normalisation: MAC accepts `AA:BB:..`, `aa-bb-..`, `aabb..` → `aa:bb:cc:dd:ee:ff`.
- **`currentFirmwareReleaseId` admin override:** requires release `released`, product match, revision ∈ `hardwareRevisionIds`, **deep** signature verification (M7/M8). Recorded as `device.firmwareOverride`.
- **Lookup `:id`:** test `PUBLIC_DEVICE_ID_PATTERN` first, else UUID, else `404`.

### API
`/manufacturing-batches` (list/create/get/patch; `?status`, `?productId`), `/devices` (list with filters `status`, `productId`, `batchId`, `provisioningStatus`, `commissioningStatus`, `q`; create; get; patch).
★10 `POST /manufacturing-batches/:id/devices/import` — CSV (`serialNumber` optional, max 1000 rows) with `?dryRun=true`; transactional; returns minted IDs.
★9 `GET /devices/:id/timeline` — merged read model (added to as later modules land).

### Audit Actions
`batch.create|update|transition`, `device.create|update|transition|retire|identityRecord|firmwareOverride|bulkImport`.

### UI
`/manufacturing-batches` (list, create, transition actions, detail with device table), `/devices` (list with
filters, register dialog, ★10 bulk import with preview), `/devices/:deviceRef` — the unified detail page
built progressively: Identity card (five identifiers via `IdentifierChip`), Hardware, Lifecycle controls
(only valid transitions; `devices:write` gated — spec clean-room fix #1), placeholders for Firmware,
Provisioning, Manufacturing Material, Matter Identity, Commissioning, Onboarding & Label, Live Diagnostics,
and ★9 Timeline tab. **No legacy "Diagnostics" placeholder card** (spec clean-room fix #2).

### Acceptance Criteria
- 50 concurrent device creations for one product yield 50 unique sequential IDs, no gaps from contention (gaps from rolled-back transactions are acceptable and documented).
- Sequence 999999 reached → `409 SEQUENCE_EXHAUSTED`.
- Every illegal device transition (enumerated) → `409`.
- `GET /devices/AURA5-000001` resolves via public ID path even though it is 12 characters.

---

## M6 — Legacy OTA Filesystem & Download Logs

**Spec refs:** §2.2 Download, §3.5 filesystem containment, §3.7 (3), §4.1 GET routes, §4.3 Legacy OTA · **Depends on:** M0.

### Scope
- **`FirmwareFsService`** — root = `realpath(FIRMWARE_DIR)`; `resolveSafe(...segments)` applying `assertSafePathSegment` to every segment, `.bin` allowlist, `realpath` containment check (defeats symlink escape); directory layout `<device>/<file>.bin` or `<device>/<rev>/<file>.bin`.
- **Device routes (`/aura/**`, unauthenticated):**
  - `GET /aura/:device/versions` — registered **before** `:hardware`; lists revisions and files.
  - `GET /aura/:device/:hardware` — latest `.bin` by semantic version parsed from filename, falling back to mtime (documented rule).
  - `GET /aura/:device/:hardware/:file` — specific file.
  - Streaming with `application/octet-stream`, `Content-Disposition: attachment`, `Cache-Control: no-cache`, `X-Device`, `X-Device-HW-Revision`, `X-Firmware-Name`; support `Range` requests ★ (ESP32 `esp_https_ota` resume friendliness).
  - Best-effort logging: append line to `firmwares/logs/<device>.log` and insert `downloads` row (allowlisted headers only, ≤200 chars each), recording `durationMs`, `size`, `status`, `errorMessage` on stream error/abort.
- **`downloads` table** — per spec; indexes `device`, `(created_at DESC)`, `(device, hardware_revision, created_at DESC)`.
- **Admin routes:** `GET /firmware-devices`, `GET /firmwares`, `GET /firmwares/:id/download` (`firmwares:read`; `:id` = `base64url(storageKey)`), `GET /downloads`, `GET /downloads/stats?days=` (`downloads:read`).
- ★22 (if approved) `POST /firmwares/upload` (`firmwares:upload`) → quarantine dir → hash → promote; `DELETE` = archive move (`firmwares:delete`), never unlink.

### Honest-State Rule
UI copy for downloads explicitly says *"Bytes served — not proof of install"* (§1.4.2).

### UI
`/firmwares` (file list with signing state badges once M7 lands, authenticated blob download), `/firmware-devices` (namespaces + download stats chart), `/downloads` (log table, filters, 7/30/90-day stats).

### Acceptance Criteria
- Path traversal corpus (`..`, `%2e%2e`, symlink outside root, `.hidden`, `a\\b`, NUL) all → `400`/`404`, never served.
- `/aura/x/versions` is not captured by `:hardware`.
- Download row failure never breaks the stream (inject DB error).

---

## M7 — Firmware Signing

**Spec refs:** §2.2 Signature, §3.4, §4.3 signing routes, §9.3 `signing:generate-key` · **Depends on:** M6, M2.

### Scope
- **`SigningKeyService`** — loads PKCS#8 PEM from `SIGNING_KEY_PATH` (optional passphrase); in production refuses to start signing if file mode is not `0600` (reports `signing_key_unavailable` rather than crashing the API); derives SPKI public key + SHA-256 fingerprint; private key object never serialised/logged.
- **`SignatureService`** — ECDSA P-256 / SHA-256 over file bytes (streamed hash then `sign` with `dsaEncoding: 'der'`), base64 written to sidecar `<file>.bin.sig` (atomic write: temp file + rename), DB upsert in `signatures`.
- **Derived signing state** (never stored): `unsigned`, `signed`, `stale` (`signature_digest_mismatch`), `invalid` (`artifact_bytes_changed | signature_invalid | artifact_file_missing | signing_key_unavailable`). Shallow (DB-only, `verified: false`) for lists; deep (re-hash + crypto verify) for detail, verify endpoint, release promotion, OTA, device override.
- **Re-sign rule:** valid existing `(firmwareId, keyFingerprint, artifactSha256)` → `409`; stale → upsert.

### Data Model — `signatures`
Per spec; unique `(firmware_id, key_fingerprint)`; index `(created_at DESC)`.

### API
`GET /signing/key` (`signing:read`) → `{ algorithm, publicKeyPem, fingerprint, available }`;
`POST /signing/sign` (`signing:sign`, 20/min/user, **fail-closed audit**); `POST /signing/verify` (`signing:read`, deep).

### CLI
`signing:generate-key [--out path] [--passphrase-stdin] [--force]` — writes `0600`, refuses overwrite without `--force`, prints fingerprint.

### Audit Actions
`firmware.sign` (fail-closed), `firmware.verify`.

### UI
`/signing` — key card (fingerprint, availability alert if missing), sign dialog from firmware list, verify action showing deep result with reason codes.

### Acceptance Criteria
- Signature verifies with `openssl dgst -sha256 -verify pub.pem -signature sig.der file.bin` (CI test decodes base64 sidecar).
- Modify one byte → deep state `invalid/artifact_bytes_changed`; replace sidecar with garbage → `signature_invalid`.
- Key file `0644` in production mode → `available: false`, signing `503`.

---

## M8 — Firmware Artifacts & Releases

**Spec refs:** §2.5, §4.3 Firmware Domain · **Depends on:** M4, M7.

### Data Model
**`firmware_artifacts`** — per spec (`filename`, `storage_key` unique, `sha256` unique, `size_bytes`, `device_target`, `hardware_target`, `build jsonb`, `source = 'import'`, `created_at`). Immutable after import.

**`firmware_releases`** — `product_id`, `version` (semver ≤64), `name`, `channel`, `status`, `artifact_id`, `hardware_revision_ids uuid[]` (GIN index), `release_notes` ≤4000, `released_at`, `retired_at`, timestamps. Unique `(product_id, version, channel)`.

### Rules
- **Import:** `{ storageKey, expectedSha256?, build? }` → containment + `.bin` + 2/3-segment check → server-side SHA-256 & size → mismatch `409` → insert.
- **Release transitions:** `draft → testing|retired`, `testing → draft|released|retired`, `released → retired`. Identity fields frozen outside `draft`.
- **All `hardwareRevisionIds` belong to `productId`** (`400`).
- **Promotion `testing → released`:** `ReleaseReadinessService.evaluate(release, { deep: true })` → collects **all** blockers (`artifact_missing`, `artifact_file_missing`, `artifact_bytes_changed`, `unsigned`, `signature_stale`, `signature_invalid`, `incompatible_hardware`) → `409 RELEASE_NOT_READY { reasons }`.
- ★18 `GET /firmware-releases/:id/readiness` — same evaluation, no mutation.

### API
Artifacts: `GET list` (shallow signing), `GET :id` (deep), `POST import`. Releases: list/create/get/patch,
`GET :id/devices` (devices whose `currentFirmwareReleaseId` = release), ★18 readiness.

### Audit Actions
`firmwareArtifact.import`, `firmwareRelease.create|update|transition`, `firmwareRelease.promotionBlocked`.

### UI
`/firmware-artifacts` (+ detail with deep integrity panel), `/firmware-releases` (+ detail with ★18 readiness
checklist, transition buttons from contract state table, devices-on-release table).

### Acceptance Criteria
- Promotion with unsigned artifact and revision from other product → single `409` listing both reasons.
- Editing `version` of a `testing` release → `409`.
- Import of identical bytes under a second path → `409 CONFLICT_DUPLICATE` on `sha256`.

---

## M9 — OTA Delivery Control Plane

**Spec refs:** §2.6, §4.1 `POST /aura/ota-result`, §4.3 OTA · **Depends on:** M5, M8.

### Data Model
**`ota_deployments`** — per spec; partial unique `(device_id) WHERE terminal = false`.
**`ota_attempts`** — per spec; partial unique `(device_id) WHERE terminal = false`; unique `(deployment_id, attempt_number)`; `http_delivery jsonb` (`downloadId` always `null`), `device_report jsonb`, `error jsonb`.

### Rules
- **Delivery gate** (create + retry): device not retired; release `released`; product match; device revision ∈ release revisions; deep signature ready. Failures → `409` with reasons.
- **Deployment transitions:** `requested → awaiting_confirmation|succeeded|failed|cancelled`; `awaiting_confirmation → succeeded|failed|cancelled`; `failed → requested` (retry; `terminal = false`, new attempt); `succeeded`/`cancelled` terminal.
- **Attempt transitions:** `started → delivered|reported_success|reported_failure|failed`; `delivered → reported_*|failed`; immutable once terminal.
- **`POST /aura/ota-result`** (60/min/IP): resolve device by `publicDeviceId`; pick live deployment (or match `deploymentId` if given; mismatch → `recorded: false`); `downloaded` → attempt `delivered`, deployment `awaiting_confirmation`; `success` + `runningVersion === release.version` → attempt `reported_success`, deployment `succeeded`, **then and only then** `device.current_firmware_release_id` updated; `success` + mismatch → attempt `failed (version_mismatch)`, deployment `failed`, device untouched; `failure` → `reported_failure` + deployment `failed`. Duplicate reports → `{ recorded: false }`. Unknown device → `{ recorded: false }` with `202` (avoid enumeration) and rejection audited.
- **How devices learn of a deployment:** out of scope for v3 (devices keep pulling via `/aura/:device/:hardware`). Documented explicitly in UI: *"Deployment requested — the device must pull and report."*

### API
`GET/POST /ota-deployments`, `GET :id`, `GET :id/attempts`, `POST :id/cancel`, `POST :id/retry`, `GET /ota-attempts/:id`.

### Audit Actions
`otaDeployment.create|cancel|retry`, `otaDeployment.deviceReport` (`success|failure`), `otaDeployment.reportRejected`.

### UI
`/ota-deployments` list + detail (attempt timeline, device report payloads, honest notices); "Deploy firmware" action on device detail and release detail.

### Acceptance Criteria
- Two concurrent create requests for same device → exactly one succeeds (partial unique index), other `409`.
- `success` with wrong version never updates device firmware (assert column unchanged).
- Retry after failure re-checks deep signature (corrupt file between → retry `409`).

---

## M10 — Agent Credentials & Agent API Auth

**Spec refs:** §2.7 AgentCredential, §3.3, §4.3 agent-credentials, §9.3 `create-agent` · **Depends on:** M1.

### Data Model — `agent_credentials`
Per spec: `agent_id` unique (pattern), `name`, `token_hash` unique, `status`, `expires_at` null, `last_seen_at`, `last_rotated_at`, `revoked_at`, `revoked_by_email`, `created_by_email`, timestamps. Indexes `(status, created_at DESC)`, `expires_at`.

### Rules
- Token: 32 random bytes base64url, prefixed `aura_agt_` ★ (prefix enables secret scanners like GitHub push protection to detect leaks); only SHA-256 stored.
- TTL: default `AGENT_CREDENTIAL_TTL_DAYS`; request above max is **capped** (response says so); `expiresInDays: 0` only if `AGENT_CREDENTIAL_ALLOW_NO_EXPIRY`.
- Effective status: `expired` derived when `expires_at < now`.
- Rotate: replace hash in place (zero overlap), new token shown once. Revoke: terminal.
- **`AgentAuthMiddleware`** on `/api/agent/**` (replaces stub): parse `Bearer`, hash, lookup active + unexpired, uniform `401` for every failure, throttle `last_seen_at` writes to 1/min, attach `req.agent`.

### API
`GET /agent-credentials/policy`, `GET /agent-credentials`, `POST`, `GET :id`, `POST :id/rotate`, `POST :id/revoke` (admin only).

### CLI — `create-agent`
`--agent-id --name [--expires-in-days] | --rotate <agentId> | --revoke <agentId> | --list`; same policy service as API.

### Audit Actions
`agentCredential.create|rotate|revoke`, `agentAuth.failure` (sampled/rate-limited to avoid log flooding).

### UI
`/agent-credentials` (admin): table with effective status, ★12 bench status panel (online = `last_seen_at` < 2× poll interval, current claimed job), create/rotate with `OneTimeSecretDialog`, revoke confirm.

### Acceptance Criteria
- Revoked, expired, malformed, missing, and unknown tokens produce byte-identical `401` bodies.
- Requesting 9999 days returns credential capped at 365 with `capped: true`.

---

## M11 — Provisioning Control Plane

**Spec refs:** §2.7 ProvisioningJob/Attempt, §4.2, §4.3 Provisioning, §7.1 · **Depends on:** M5, M8, M10.

### Data Model
**`provisioning_jobs`** — per spec; partial unique `(device_id) WHERE terminal = false`. Note `failed` keeps `terminal = false`.
**`provisioning_attempts`** — per spec; partial unique `(device_id) WHERE terminal = false`; unique `(provisioning_job_id, attempt_number)`; `result jsonb`, `error jsonb`.

### Specification Resolution (live, never stored)
`ProvisioningSpecResolver.resolve(job)` builds a typed object from current DB state:
```ts
{
  jobId, deviceId, publicDeviceId, serialNumber,
  product: { code, matterVendorId },
  hardwareRevision: { code, chip, flashSize, partitionScheme },
  profile: { id, provisioningProvider, matter: {...}, tooling: {...}, commissioning: {...}, espMatter: {...} },
  firmware: { releaseId, version, artifactSha256, storageKey } | null,
  expectedIdentity: { macAddress, efuseId }
}
```
then `assertSafeProvisioningSpecification()` (contracts firewall) before returning. A unit test snapshots
the resolved shape and fails if any forbidden key ever appears.

### Rules
- **Create/retry gate:** device `provisioning_ready`; profile active and matching product/revision; optional release `released` + deep ready.
- **Job transitions:** `requested → claimed|cancelled`; `claimed → running|failed|cancelled`; `running → succeeded|failed|cancelled`; `failed → requested|cancelled`.
- **Claim** — `FOR UPDATE SKIP LOCKED`, optional `providerId` filter; none → `409 NO_JOB_AVAILABLE`.
- **Start** — `claimed → running`, insert attempt, increment `attempt_count`, only by claiming agent.
- **Result** (60/min/agent) — validate MAC/eFuse format; compare with existing device identity (mismatch → attempt `failed` with `IDENTITY_CONFLICT`, no overwrite); on success: device identity write-once, `status → provisioned`, `provisioning_status = completed`; record `MatterManufacturingCredential` (M12); auto-register `MatterIdentity` (`registered`, M14) — all in one transaction; idempotent duplicates → `recorded: false`.
- **Fail** — `errorCode ∈ AGENT_REPORTABLE_ERROR_CODES` (`CANCELLED` rejected); job `failed` (non-terminal), device `provisioning_status = failed`; manufacturing codes write failed evidence record.
- **Cancel (operator)** — closes live attempt `failed/CANCELLED`, job `cancelled`.
- ★13 **Stale flag** — derived `stale: true` when `claimed`/`running` older than `PROVISIONING_STALE_AFTER_MINUTES` (default 30); surfaced in UI, never auto-transitions.

### API
Admin: list/create/get, `:id/attempts`, `:id/cancel`, `:id/retry`.
Agent: `POST /provisioning-jobs/claim`, `/:id/claim`, `/:id/start`, `/:id/result`, `/:id/fail`.

### Audit Actions
`provisioningJob.create|cancel|retry|claim|start|succeed|fail`, `provisioningJob.identityConflict`, `provisioningJob.specRejected`.

### UI
`/provisioning-jobs` (filters by status/batch/profile, ★13 stale badge), `/provisioning-jobs/:jobId` (attempt timeline, bounded diagnostics, tool versions, link to manufacturing record). Device detail Provisioning card with "Queue provisioning" (gated).

### Acceptance Criteria
- Two agents claiming concurrently never receive the same job (100-iteration race test).
- Profile containing `{ tooling: { cwd: '/tmp' } }` injected via raw SQL → resolver refuses (`CONFIGURATION_INVALID`), job not handed out.
- Agent B cannot start/report a job claimed by agent A (`409`).

---

## M12 — Manufacturing Evidence (Matter Manufacturing Credentials)

**Spec refs:** §2.7 MatterManufacturingCredential, §4.3 manufacturing-credentials, §7.5 · **Depends on:** M11.

### Data Model — `matter_manufacturing_credentials`
Per spec. Promoted columns: `device_id`, `provisioning_job_id`, `provisioning_attempt_id`, `provider`,
`credential_profile`, `status`, `current`, `verification_status`, `hardware_verification` (derived but
materialised at write time for filtering), `recorded_at`, `superseded_at`. JSONB: `attestation`, `custody`,
`verification`, `toolchain`, `target`, `artifacts`, `pre_write_identity`, `post_write_identity`, `error`.
Partial unique `(device_id) WHERE current = true`.

### Rules
- Written **only** by agent result/fail flows (no admin write capability exists).
- Every reference field validated with `MANUFACTURING_REFERENCE_PATTERN`; artifact `sha256` 64 hex; `target.targetId` 16 hex; executable names basename-only (reject any `/` or `\\`).
- `verification.checkedAt` server-stamped (agent value ignored).
- **`hardwareVerification` derivation:** `provider = mock` → `mock_only`; no real target / software path → `software_tested`; real target with `identity_confirmed|partition_read_back` → `hardware_tested`; `manufacturing_data_verified` → `manufacturing_verified`. Pure function with exhaustive tests.
- Rework: new `current = true`, prior → `current = false, superseded_at`.
- Viewer-safe `ManufacturingCredentialSummary` on device (`status`, `credentialProfile`, `hardwareVerification`, `verification.status`, `recordedAt`) — **no references**.

### API
`GET /manufacturing-credentials/profiles`, `GET /manufacturing-credentials/:deviceId`, `GET …/:deviceId/history` (`manufacturing-credentials:read`, operator+).

### UI
`/manufacturing-records/:deviceRef` (operator+): verification ladder stepper, artifacts table with digests, toolchain verdict, pre/post identity comparison, honest notices ("Development attestation — not production PKI", "Not physically validated" when `mock_only`/`software_tested`).

### Acceptance Criteria
- Report containing `credentialReference: '../keys/dac.pem'` → `400`.
- Report containing an unknown `privateKey` field → `400`.
- Viewer `GET /devices/:id` never contains reference strings (JSON scan test).

---

## M13 — Manufacturing Agent (Execution Plane)

**Spec refs:** §7 (all), §9.2 · **Depends on:** M11 (API contract), M12 (report shape).

### Architecture
```text
apps/manufacturing-agent/src/
  cli.ts                  # arg parsing, mode dispatch, exit codes
  config.ts               # (done) env validation
  api-client.ts           # fetch-based client, bearer auth, retries w/ jitter on 5xx/network only
  daemon.ts               # poll loop, SIGINT/SIGTERM graceful finish
  job-runner.ts           # validate spec → lock target → provider.run → report → release lock
  target-lock.ts          # (done)
  spec-validator.ts       # (done)
  exec/safe-exec.ts       # execFile wrapper: timeout, maxBuffer, no shell, env allowlist, bounded output capture
  storage/job-dir.ts      # per-job dir 0o700, realpath containment, single-segment refs
  hashing.ts              # streaming SHA-256
  toolchain/probe.ts      # version probes + compatibility matrix
  preflight.ts            # 10-point check
  cleanup.ts              # manufacturing:cleanup
  providers/
    provider.ts           # interface: id, validateConfig(), run(ctx) → Result
    mock.ts
    esptool.ts
    esp-matter.ts
  credential-profiles.ts  # mock | development | production(always refuse)
  errors.ts               # AgentError(code ∈ AGENT_REPORTABLE_ERROR_CODES)
```

### Key Behaviours
- **`safeExec(binary, argsTemplate)`** — `execFile` only; arguments built from typed values (numbers formatted, paths from job dir resolver); `timeout = AURA_AGENT_TOOL_TIMEOUT_MS` → `TIMEOUT`; `ENOENT` → `TOOL_NOT_FOUND`; non-zero → `TOOL_INVOCATION_FAILED` with ≤2000-char sanitised excerpt (passcode/discriminator patterns redacted).
- **Toolchain gate** — `esp-matter-mfg-tool --version` (1.x/2.x), `esptool version` (3.x/4.x/5.x); optional `version.txt` reads for ESP-IDF (5.x/6.x) and esp-matter (1.x/2.x); `unknown` fails closed.
- **esp-matter 7-step sequence** (order is a safety invariant, each step emits a `verification.steps[]` entry):
  1. `esptool --port <p> read_mac` → compare with `expectedIdentity` (record the **actual read value** as `preWriteIdentity` — spec clean-room fix #3).
  2. `esp-matter-mfg-tool` with CSPRNG discriminator (0–4095) + passcode (valid range, excluding the 12 forbidden values), `-v/-p` VID/PID, vendor/product names, hw-ver, `--serial-num`, `--no-secure-cert-bin` (per spec), optional `-cd` and `--pai -k -c` for `development`; output staged from `out/<vid>_<pid>/<uuid>/` into job root.
  3. Inventory artifacts with streaming SHA-256; re-hash partition immediately before flash (`ARTIFACT_HASH_MISMATCH`).
  4. `esptool write_flash <addr> <partition.bin>` (default `0x10000`, size `0x6000`).
  5. `read_mac` again (`READBACK_FAILED` / `IDENTITY_MISMATCH` if board swapped).
  6. `esptool read_flash <addr> <size> readback.bin` → byte-for-byte SHA-256 compare (`MANUFACTURING_DATA_MISMATCH`); read-back unavailable → honest downgrade to `identity_confirmed`.
  7. Parse public metadata (VID/PID/deviceType/serial) from tool output/CSV → mismatch `MANUFACTURING_DATA_MISMATCH`; pass → `manufacturing_data_verified`.
- **Secrets stay local** — passcode/discriminator/QR text written only into job dir (`0o600` files); report carries references + digests only. A test greps every outgoing request body for the generated passcode/discriminator.
- **CLI modes & exit codes** exactly per §7.2, plus ★19 `--dry-run --job=<id>` (if approved).
- **Preflight (10 checks):** tools present, tool versions supported, ESP-IDF root, esp-matter root + submodules, compatibility matrix, partition config (address/size sane & aligned), manufacturing root exists with `0o700`, credential files for `development`, serial port exists & accessible, API reachable + token valid (`401` → FAIL).
- **Cleanup:** dry-run default; `--apply`; `--days`; skips `AURA_AGENT_ACTIVE_JOB_IDS`; never follows symlinks.

### Acceptance Criteria
- Unit tests with fake `execFile` cover every error code in the taxonomy.
- Grep-based test: no `exec(`, `spawn(` with `shell: true`, or `child_process.exec` import in `src/`.
- Mock provider end-to-end against a real API (Testcontainers) completes a job and produces `mock_only` evidence.
- HIL checklist document for real ESP32 (spec §10.2 #2) produced; not automated.

---

## M14 — Matter Identity

**Spec refs:** §2.8 MatterIdentity, §4.3 Matter Identities, §5.4 · **Depends on:** M12.

### Data Model — `matter_identities`
Per spec. Promoted columns: `device_id`, `status`, `identity_type`, `current`, `supersedes_id`,
`provider`, `credential_profile`, `credential_kind`, `credential_reference`, `credential_version`,
`certificate_serial` (partial unique non-null), `verification_status`, `registered_by`, timestamps.
JSONB: `matter`, `hardware_binding`, `attestation`, `verification`, `last_error`.
Partial unique `(device_id) WHERE current = true`.

### Providers (`MatterCredentialProvider` interface)
- `mock` → synthetic references, `verify()` → `self_consistent`, `chainVerified: false`.
- `development` → references to bench-local ESP-Matter test material; `certificateSerial: null`, `issuerReference: null`; verify → `structural_only`.
- `production` → always throws `503 PRODUCTION_PROVIDER_UNAVAILABLE` (no env override exists; test asserts no fallback).
- Interface already shaped for the future production contract (§5.4 input/output) so an HSM/PKI adapter is drop-in.

### Rules
- Register: device must have MAC or eFuse; snapshot VID/PID/deviceType + hardware binding; replacing a current identity requires `supersedeCurrent: true`.
- Edit only before issuance.
- Transitions per spec; `issue` uses compare-and-set on `credential_kind = 'none'` to prevent double issuance; `issueRequested` audit is **fail-closed**.
- Supersede/revoke cascade: linked onboarding assets → `superseded` (M15).
- Provisioning success auto-registers (`registered_by = provisioning`) but never issues.

### API
Per §4.3 (providers, list, get, history, by-device, create, patch, issue, verify, revoke).

### Audit Actions
`matterIdentity.register|update|issueRequested(fail-closed)|issued|issueFailed|verify|revoke|supersede`.

### UI
`/matter-identities` (operator+) list + `/matter-identities/:identityId` detail: lifecycle stepper, attestation references, verification steps, prominent alert when `chainVerified: false` ("No real PAA/PAI chain"), issue/verify/revoke actions.

### Acceptance Criteria
- Concurrent double `issue` → exactly one `credential_issued`.
- Selecting `production` provider never produces a record in any state other than `failed` with `PRODUCTION_PROVIDER_UNAVAILABLE`.

---

## M15 — Matter Codecs & Onboarding Assets

**Spec refs:** §2.8 MatterOnboardingAsset, §5.1, §5.2, §4.3 Onboarding · **Depends on:** M14.

### Codecs (new package `packages/matter-codec`, `@aura/matter-codec`) ★
Pure TypeScript, zero dependencies, shared by API and (optionally) web preview.
- `encodeQrPayload({ version, vendorId, productId, customFlow, discoveryCapabilities, discriminator, passcode })` — 88-bit LSB-first packing, Base-38 (`0-9A-Z-.`; 3→5, 2→4, 1→2 chars), `MT:` prefix.
- `decodeQrPayload(str)` — independent decoder used for validation (round-trip is not enough: decoder is written from the spec separately and tested against vectors).
- `encodeManualCode({ discriminator, passcode })` — 11-digit: short discriminator `(d >> 8) & 0xF`, chunk packing, Verhoeff check digit; `formatManualCode` → `XXXX-XXX-XXXX`.
- `isValidPasscode(n)` — 1..99999998 excluding the 12 forbidden values.
- **Mandatory vectors** in tests: `MT:M5L90MP500K64J00000`, `MT:Y.K9042C00KA0648G00` (VID 0xFFF1, PID 0x8000, disc 3840, passcode 20202021, BLE) and its manual code `34970112332`, `24129507533`, Espressif fixture `MT:-24J06PF150QJ850Y10`. Cross-checked against CHIP SDK `SetupPayload.py` output in a one-off fixture script.

### Onboarding Asset Rules
- `generate` for non-fixture without bench-provided public payload → `blocked` (`COMMISSIONING_DATA_BLOCKED`) — honest state.
- Test fixtures (`isTestFixture: true`, e.g. 20202021/3840 on VID 0xFFF1) → `generated`; `validate` runs independent decoder → `validated` or `failed`.
- Partial unique `(device_id, asset_kind) WHERE status IN ('generated','validated')`.
- Revoke/supersede; cascades from identity changes.
- Future (spec §10.2 #3): agent uploads public QR/manual payload after manufacturing → `generated` non-fixture asset. API shape reserved now.

### API
Per §4.3 (`list?deviceId`, `summary/:deviceId`, `:id`, `generate`, `:id/validate`, `:id/revoke`).

### UI
Device detail "Onboarding & Label" card: asset states, validation results, `blocked` explanation alert, fixture watermark badge; QR rendered as inline SVG (no network).

---

## M16 — Label Studio & Print Jobs

**Spec refs:** §2.8 LabelTemplate/LabelPrintJob, §5.3, §4.3 Label Studio · **Depends on:** M15.

### Scope
- **`label_templates`** — versioned documents; unique `(template_id, version)`; PUT creates version+1; status `draft|active|retired`; ≤256 KiB content.
- **Seeds:** `matter-standard-box` v1, `matter-compact-device` v1 at boot (idempotent upsert by `(templateId, version)`).
- **Sanitiser** — parse SVG with a real XML parser (`@xmldom/xmldom` or `fast-xml-parser`) — not regex — and reject `<script>`, `on*` attributes, `<foreignObject>`, `<iframe>`, `javascript:`/`data:text/html` URLs in any attribute, external `href`s, DOCTYPE/entities (XXE), and unallowlisted `{{…}}` tokens.
- **Renderer** — XML-escape all values; `{{matter.qr}}` → inline `<path>` QR geometry (pure TS QR encoder, e.g. `qrcode-generator` or vendored), `{{label.previewWatermark}}` mandatory when fixture.
- **Print jobs** — immutable; artifact SVG stored in `artifact_content` (text) with SHA-256 digest + size; refuses retired templates; requires active `validated` assets if QR/manual variables used; fixtures need `allowTestFixture: true` and force watermark.
- ★14 **Batch print** — `POST /label-print-jobs/batch { deviceIds[], templateId, layout: { columns, rows, gapMm } }` → individual `LabelPrintJob` per device + combined sheet SVG; any device failing validation → whole request `409` listing per-device reasons (no partial sheets).

### API
Per §4.3 plus ★14.

### UI
`/label-templates` (list, version history, editor with live preview via `POST /label-studio/preview`, variable palette, sanitiser errors inline), print dialog on device detail, print history, authenticated SVG blob download.

### Acceptance Criteria
- OWASP SVG XSS corpus (≥30 payloads) all rejected.
- Value `"<script>"` in product name renders escaped.
- Rendered QR decodes (via test-time decoder such as `jsQR` on rasterised output) to the stored payload.

---

## M17 — Matter Commissioning Control Plane

**Spec refs:** §2.8 CommissioningSession/Attempt/MatterFabric, §5.5, §4.3 Commissioning · **Depends on:** M14.

### Scope
- Tables `commissioning_sessions` (partial unique live per device), `commissioning_attempts` (unique `(session_id, attempt_number)`), `matter_fabrics` (unique `(controller_id, external_reference)`).
- **Controllers registry:** `manual-operator` (available, `operator_recorded`), `home-assistant-controller` (registered but `available: false` → `503 CONTROLLER_INTEGRATION_UNAVAILABLE`). `GET /matter-controllers` lists them with availability.
- **Eligibility** — non-retired, `provisioned`+, current identity `credential_issued|verified`, no unreconciled `outcome_unknown`; `GET /commissioning-sessions/eligibility[/:deviceRef]` returns reasons.
- **Session transitions** per spec; `outcome_unknown` blocks retries/new sessions (`OUTCOME_REQUIRES_RECONCILIATION`) until `reconcile` (capability `commissioning-sessions:reconcile`, notes required) → `succeeded|failed`.
- **Never** mutates `Device.status` or firmware; updates `Device.commissioningStatus` only.
- Success with `fabricReference` → upsert `MatterFabric` (reference-only).
- Evidence `sourceType` always shown; `controller_verified` impossible today.

### Audit Actions
`commissioning.create|start|result|cancel|retry|reconcile`, `matterFabric.observe`.

### UI
Device detail Commissioning card (eligibility reasons, start/record result/reconcile dialogs, "Operator-recorded — not controller-verified" badge), sessions list, fabrics list, controllers list.

### Acceptance Criteria
- `outcome_unknown` session blocks new session creation (`409`) until reconciled.
- Request with `controllerId: 'home-assistant-controller'` → `503`, no session row created.

---

## M18 — Device Diagnostics & Fleet Health

**Spec refs:** §2.9, §6, §4.1 `POST /aura/diagnostics`, §4.3 Diagnostics · **Depends on:** M5, M9, M17.

### Scope
- **Ingestion** (`/aura/diagnostics`, 60/min/IP, `trustLevel: unauthenticated`): bounds per spec; ≤10 events; control chars stripped; retired device → `409`; unknown device → `202 { recorded: false }`; upsert `device_health_reports` (unique `device_id`), insert `device_diagnostic_events`; `rawReportDigest` = SHA-256 of canonical JSON; rejections audited, accepted check-ins not audited (log-exhaustion protection).
- **Clock skew** — `deviceTimestamp` > 15 min ahead ignored for freshness, `clockSkewSeconds` recorded.
- **Health derivation** (pure function, evaluated on read): unknown → error → warning → stale → healthy exactly per §6; thresholds as named constants in contracts.
- **Cross-domain view** `GET /diagnostics/devices/:id` → identity + derived health + latest OTA deployment + latest provisioning job + latest commissioning session + last 20 events.
- **Fleet list** with filters (`healthStatus`, `freshness`, `productId`, `search`) — health computed in SQL via `CASE` expression mirroring the TS function (parity test runs both over a fixture matrix).
- Operator notes: `POST /diagnostics/devices/:id/events` → `operator_note` event + audit.
- ★9 contributes diagnostics events to the device timeline.

### UI
`/diagnostics` fleet dashboard (health distribution cards, filterable table), device Live Diagnostics card (health badge, reasons, freshness, network/system metrics, recent events, "Unauthenticated telemetry" notice).

### Acceptance Criteria
- Fixture matrix (≥40 cases) for health derivation incl. boundary values (exactly 15 min, 24 h, 10 KiB, 20 KiB, −85 dBm).
- SQL vs TS derivation parity test passes.

---

## M19 — Retention & Background Workers

**Spec refs:** §2.2 Session TTL, §2.9 event TTL, §3.7, §10.3 #9 · **Depends on:** M0, M18.

### Scope
- **Worker framework** — `@nestjs/schedule` intervals; each job acquires a Postgres advisory lock (`pg_try_advisory_lock(hash(jobName))`) so only one API instance runs it; metrics + logs per run; disabled via `WORKERS_ENABLED=false`.
- **Jobs:**
  | Job | Interval | Action |
  | --- | --- | --- |
  | `sessions.purge` | 15 min | delete sessions expired or revoked > 7 days |
  | `diagnostics.purge` | 1 h | delete events older than 30 days in batches of 5k |
  | `downloads.purge` | daily | only if `DOWNLOAD_RECORD_RETENTION_DAYS > 0` |
  | `otaLogs.purge` | daily | only if `OTA_LOG_RETENTION_DAYS > 0` (text files) |
  | `audit.purge` | daily | only if `AUDIT_LOG_RETENTION_DAYS > 0` (sets `aura.retention` GUC for ★6 trigger) |
  | `provisioning.staleScan` ★13 | 5 min | emit audit warning once per stale job (no state change) |
- **Note:** Non-destructive lifecycle (§1.4.4) applies to domain records only; sessions, diagnostic events, and opt-in log retention are explicitly time-bounded by the spec.

### Acceptance Criteria
- Two app instances in a test → each job runs exactly once per interval.
- `0` retention values never delete anything.

---

## M20 — Deployment, Operations & Release Engineering

**Spec refs:** §9.4, §10.2 #5 · **Depends on:** all.

### Scope
- **Docker image** (exists) — add non-root user, read-only root FS compatible paths (`FIRMWARE_DIR`, `LOG_DIR`, `keys/` as volumes), `tini` init.
- **Compose profiles** — `dev` (postgres only), `full` (postgres + api + nginx).
- **nginx template** (exists) — finalise TLS, `proxy_buffering off` for `/aura/`, 300 s timeouts, `client_max_body_size` for uploads (★22).
- **Migrations in deploy** — `pnpm --filter @aura/api db:migrate` as a one-shot job before rollout.
- ★16 **`aura doctor`** CLI.
- **Backups runbook** — coordinated `pg_dump` + `FIRMWARE_DIR` + `keys/` snapshot with a single timestamp; restore drill checklist; shared storage requirement for multi-instance (NFS/EFS/PVC).
- **CI/CD** — existing CI + Docker build on `main`, image tagged with git SHA, SBOM (`syft`) and vulnerability scan (`grype`/Trivy) ★, `pnpm audit --prod` gate.
- **Release versioning** — Changesets ★ for workspace versioning and changelog.
- ★20 Metrics port (if approved).

### Documentation Deliverables
`docs/operations/deployment.md`, `docs/operations/backup-restore.md`, `docs/manufacturing/bench-setup.md`,
`docs/manufacturing/hil-checklist.md`, `docs/security/threat-model.md` (STRIDE per surface).

---

## 6. Testing Strategy

| Layer | Tooling | Scope |
| --- | --- | --- |
| Unit | Vitest | State machines (full cartesian), policies, sanitisers, codecs, health derivation, signing state. |
| Integration | Vitest + Testcontainers Postgres + Supertest | Every controller route: auth (401), capability (403), validation (400), happy path, conflict paths. |
| Contract | OpenAPI ★3 diff in CI | Breaking API changes require explicit approval. |
| Agent | Vitest + fake `execFile` | Every error code, 7-step ordering, secret non-exfiltration grep. |
| Web | Vitest + Testing Library | Capability gating, honest-state alerts, forms, one-time secret dialog. |
| E2E ★21 | Playwright against compose stack | Login → catalogue → device → sign/release → mock provisioning → label print. |
| Security | Custom suites | Path traversal corpus, SVG XSS corpus, CSRF/Origin matrix, timing test, forbidden-key firewall fuzzing. |

Coverage gates: 90 % lines on `packages/*` and `*.state-machine.ts`/policy files; 75 % overall.

---

## 7. Decisions

> [!NOTE]
> **Approved 2026-12-18 by the product owner:** PostgreSQL 16 + Drizzle ORM, all ★ additions (★1–★22)
> including the three "Needs decision" items (★19 agent dry-run endpoint, ★20 metrics port, ★22 firmware
> upload), and the recommendations below. Implementation starts with P0 (M0 Platform Foundation).

| ID | Decision | Recommendation |
| --- | --- | --- |
| D1 | Approve the "Needs decision" features: ★19 agent dry-run endpoint, ★20 metrics port, ★22 firmware upload pulled forward. | **Approved** — ★19 in M13, ★20 in M20 (off by default, loopback bind), ★22 in M6 after P3 core. |
| D2 | Web router: TanStack Router vs React Router v7. | **TanStack Router** — type-safe params/search (pairs with ★11 URL state and TanStack Query). |
| D3 | Primary keys: UUIDv7 vs bigint identity. | **UUIDv7** — non-enumerable, merge-safe, time-ordered. |
| D4 | Diagnostic events: plain table + batch delete vs monthly partitions. | Plain table first; partition when > 50 M rows. |
| D5 | Logging library: `pino` (`nestjs-pino`) vs Winston (v2 used Winston). | **pino** — faster, JSON-native, built-in redaction. |
| D6 | Matter codec as separate package `@aura/matter-codec`. | **Yes** — pure, reusable by web preview and future tools. |
| D7 | Agent distribution: plain Node install vs single executable (Node SEA) for bench PCs. | Node SEA build in P4 for easier bench rollout. |
| D8 | Audit action naming: `domain.verb` camelCase (as spec examples). | Keep spec style. |
