# Aura OTA — Internal Web UI Design

Status: **draft for review**. Decisions below were made autonomously (the requester was unavailable)
and are all reversible; each section states the rationale so they can be challenged.

Scope of this iteration: the **foundation** — authentication, authorization, audit, the hardened
serving model, firmware signing, and read-only views over data that already exists. Firmware
**upload**, device **actions**, and key **rotation/import** are specified here but deliberately left
to later phases.

---

## 1. Decisions

| # | Decision | Rationale | Reversible? |
| --- | --- | --- | --- |
| D1 | **Vite + React + TypeScript SPA**, built to static assets | No second runtime to patch; same-origin serving makes strict CSP, SameSite cookies and CSRF straightforward. SSR buys nothing for an internal tool. | Yes — the API contract is UI-agnostic |
| D2 | UI lives in **`web/`** in this repo, standalone `package.json` (no npm workspace hoisting) | Shares the repo and CI with the API; hoisting a workspace over the existing `node_modules` risks the working swc/jest setup | Yes |
| D3 | SPA is served at **`/admin/**`**, API at **`/api/admin/**`** | Keeps `/` (health) and `/aura/**` (device contract) byte-for-byte unchanged. Lets nginx/IP allowlist the dashboard without touching device traffic | Yes |
| D4 | **Local users + opaque session cookies** (Argon2-class KDF) | Self-contained: no IdP registration needed for the tool to work today. Opaque server-side sessions are instantly revocable, unlike JWTs | Yes — an OIDC provider can be added behind the same session layer |
| D5 | Password hashing with **Node's built-in `crypto.scrypt`** | Argon2id would mean a native addon (node-gyp/napi) and extra supply-chain surface. scrypt is the OWASP-accepted second choice and is already on disk | Yes — hash format is self-describing |
| D6 | **Detached ECDSA P-256 `.sig`** over the firmware image | Secure Boot v2 compatible curve, compact, verifiable with `openssl`/`espsecure.py`. Private key never leaves the server | Yes — signer is an interface |
| D7 | Firmware signing **and** existing download logging share the honest threat model in §3 | Signing is only as trustworthy as the artifact it signs | — |

### Explicit non-goals for this iteration

- No firmware **upload/delete** endpoints yet (needs its own hardening: size limits, checksum
  computation, quarantine, optional AV scan, signed-manifest generation).
- No **device-initiated actions** (there is no device control channel today — devices poll `/aura`).
- No **ESP-IDF Secure Boot v2 signature *block*** generation. Detached signatures are produced and
  verified now; the appended-block format (magic `0xE7`, version 2, padded to 4096 bytes) is a
  pluggable follow-up because getting it subtly wrong is unverifiable without hardware. See §8.
- No MFA/WebAuthn (noted in §9).

---

## 2. Architecture

```mermaid
flowchart TB
  subgraph Browser
    SPA["React SPA /admin/**<br/>TanStack Query + shadcn"]
  end
  subgraph Server["NestJS on Express 4 (single process)"]
    WEB["WebUiModule<br/>static + history fallback"]
    API["admin modules /api/admin/**<br/>session + CSRF + RBAC + audit"]
    OTA["OtaModule /aura/**<br/>unchanged, device-facing"]
    IDX["HealthModule /<br/>health check"]
  end
  SPA -->|fetch, SameSite cookie| API
  API --> M[(MongoDB)]
  API --> FS[(firmwares/ tree)]
  API --> SIGN[[SigningModule<br/>ECDSA P-256, in-memory key]]
  OTA --> FS
  OTA --> M
  CONTRACTS[("@aura/contracts<br/>shared types")] -.->|types| SPA
  CONTRACTS -.->|types| API
```

Application composition order (order is load-bearing):

1. `WebUiModule` — `/admin/**`; responds only if `apps/web/dist` exists, otherwise `next()`
2. `AuthModule` — owns the `/api/admin/**` auth chain, which runs before any admin route
3. `OtaModule` — `/aura/**` (untouched)
4. `HealthModule` — `/` health check (untouched)

The SPA mount never claims `/aura/**` or `/api/**`, so a history fallback cannot swallow device
traffic.

Repository layout — three workspaces under Turborepo:

| Workspace | Contents |
| --- | --- |
| `apps/api` | NestJS application: the device API, the admin API, the signing service |
| `apps/web` | Vite/React dashboard, built to `apps/web/dist` and served by the API at `/admin` |
| `packages/contracts` | Types shared by both applications (roles, capabilities, response shapes) |

The shared contracts package is types-only and has no build step, so neither application needs to
compile it. `apps/api/src/tests/unit/contracts.test.ts` asserts at runtime that the API's own role and
capability definitions still match what the package declares.

---

## 3. Threat model

Internal-only means **"reachable by fewer people"**, not "trusted". The dashboard can sign firmware
that boots on every ESP32 in the field, so it is a high-value target even on a private network.

| Threat | Mitigation |
| --- | --- |
| Credential theft via network sniffing | TLS terminated upstream (nginx); `Secure` cookies; no credentials in `localStorage` |
| Credential theft via XSS | No tokens in JS-accessible storage (session is `HttpOnly`); strict CSP; React's escaping; no `dangerouslySetInnerHTML` |
| XSS via injected firmware/device metadata | All rendered as text; filenames are validated and never interpolated into `innerHTML` |
| CSRF | `SameSite=Strict` **plus** session-bound double-submit token **plus** `Origin` check on mutating verbs |
| Session fixation | Fresh token on every login; all prior sessions revocable |
| Session replay after theft | Idle + absolute expiry, `lastSeenAt` tracking, revoke-all on password change |
| Brute force / credential stuffing | Per-IP and per-account sliding-window rate limits, exponential lockout, constant-time-ish failure path |
| User enumeration | Identical error message and comparable timing for unknown-user vs wrong-password |
| Privilege escalation | Server-side capability checks on every route; the client never decides authorization |
| Path traversal into signing | Firmware resolved under `FIRMWARE_DIR` with resolve + `realpath` containment and `.bin` allowlist |
| Malicious firmware substituted for signing | Signature response includes the SHA-256 of the exact bytes signed; audit record links artifact hash to actor |
| Private key exfiltration | Key loaded from a 0600 file, held in memory, never serialized; permission check at startup; responses expose only public material |
| Repudiation | Append-only `AuditLog` for every login and mutation, with actor, IP, user agent, target, result |
| DoS against the KDF | Login rate limits bound concurrent 128 MiB scrypt invocations; `maxmem` is bounded |
| Dependency supply chain | Lockfile committed for `web/`; `npm audit` in CI; shadcn sources are vendored and reviewed, not fetched at runtime |

### Accepted residual risks

- **Rate limiting is per-process.** `ecosystem.config.js` runs 2 PM2 instances, so effective limits
  are ~2× and not shared. Acceptable for an internal tool; swap the limiter store for Redis if the
  instance count grows.
- **No DB-level immutability** for audit rows — an attacker with DB credentials could rewrite them.
  Mitigated by application-level append-only rules and (recommended) a DB user without `update` on
  the audit collection.
- **`style-src 'unsafe-inline'`** is required because Radix (shadcn's primitive layer) positions
  popovers with inline `style` attributes. Script execution is still locked to `'self'`, which is
  where the risk actually lives.
- **scrypt at 128 MiB/login** is a deliberate memory-hard trade-off; lower `N` via env on
  memory-constrained hosts.

---

## 4. Security specifications

### 4.1 Sessions

| Property | Value |
| --- | --- |
| Token | 32 random bytes, base64url (256 bits) |
| Storage | SHA-256 of the token only — a DB leak does not yield usable sessions |
| Cookie | `aura_session`, `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` in production |
| Idle expiry | `SESSION_TTL_MINUTES` (default 480) — sliding, refreshed at most once per 60 s |
| Absolute expiry | `SESSION_ABSOLUTE_TTL_HOURS` (default 24) — sliding refresh can never exceed it |
| Cleanup | MongoDB TTL index on `expiresAt` |
| Revocation | Logout, account disable, role change, password change |

### 4.2 Passwords

Format `scrypt$N$r$p$saltB64$hashB64` — self-describing so parameters can be raised later without
invalidating existing hashes. Defaults `N=2^17, r=8, p=1`, 32-byte key, 16-byte salt,
`maxmem=256 MiB` (exceeds Node's 32 MiB default, which would otherwise throw).

Verification uses `crypto.timingSafeEqual`. Unknown users are verified against a fixed dummy hash so
the failure path costs the same as a real one.

### 4.3 CSRF

On login the server issues `aura_csrf` (readable by JS, `SameSite=Strict`) and stores the SHA-256 of
its value on the session row. Every `POST`/`PUT`/`PATCH`/`DELETE` must send it back in
`X-CSRF-Token`; the server compares against the **session-bound** hash with `timingSafeEqual` and
validates `Origin`. Binding to the session means a subdomain or sibling-port attacker cannot satisfy
the check by planting a cookie.

### 4.4 CSP and headers

```
default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data:; font-src 'self'; connect-src 'self';
form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'
```

Plus `nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`,
`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, and HSTS in
production. `no-store` on API responses so operator data never lands in a shared cache.

### 4.5 Rate limits (sliding window, per process)

| Scope | Limit | Configurable | Enforced by |
| --- | --- | :-: | --- |
| Login per IP + email | 10 / 15 min | no | `enforceRateLimit` inside the login handler, after validation |
| Login per IP | 30 / 15 min | no | interceptor, before validation |
| Account lockout | 5 failures → exponential lock (1, 2, 4 … 15 min cap) | no | `AuthService` |
| Signing per user | 20 / min | no | `enforceRateLimit` in `SigningController` |
| Admin API per IP | 300 / min | `RATE_LIMIT_ADMIN_PER_MINUTE` | `adminApiLimiter`, mounted on the `/api/admin` prefix |
| Device API per IP (`/aura`) | 600 / min | `RATE_LIMIT_DEVICE_PER_MINUTE` | `deviceApiLimiter`, mounted on the `/aura` prefix |

Both prefix limiters are mounted in `configurePlatform` (`common/middleware/rate-limit.middleware.ts`) and
`0` disables one entirely. Two consequences are intentional and tested
(`src/tests/integration/rate-limit.test.ts`):

- **Login traffic is inside the admin budget too.** `/api/admin/auth/login` is under the `/api/admin`
  prefix, so a login attempt charges the prefix counter *and* the two login counters. Configure the admin
  limit well above the login budgets (the default 300 vs. 30/10 leaves plenty of headroom); if it is not,
  the prefix limiter — not the login limiter — is what a human hits, and the response headers will say so.
- **`/aura` is limited per IP, generously.** Fleet devices frequently share a NAT or a test rig, so a
  failed download or a `404` polling loop must not be able to lock a site out. The limit exists to bound
  scanning, not to shape normal traffic.

`loginIpLimiter` and `loginAccountLimiter` are fixed in code rather than configurable: loosening a
credential-stuffing control should be a code review, not an env change. The signing and login counters are
per user/IP; the two prefix limiters are per client IP and, like all of the above, per process — with PM2
running 2 instances the effective ceiling is up to 2× (§3, residual risks).

### 4.6 Device-facing `/aura/**` security model

The device contract is **unauthenticated**, and that is a deliberate compatibility decision rather than an
oversight. Devices in the field run firmware that polls a fixed URL over plain HTTP; they hold no
credential and cannot be given one without an OTA that changes the contract — which is precisely the
system the endpoint serves. The operator auth chain (session, CSRF, capability guard) therefore does not
apply here, and no *device* authentication exists yet. Device identity, per-device credentials and signed
manifests are a later pass; until then the endpoint is protected by controls that do not require the
device to change:

| Control | Behaviour |
| --- | --- |
| Input validation | `device`, `hardware` and `file` must each be a single path component (`assertSafePathSegment`): no `.`/`..`, no leading dot, no separators, no NUL/control characters, ≤ 64 characters. Violations return `400` |
| Containment, not string munging | The configured root is resolved once, the candidate path is resolved, and the result is `realpath`-ed and required to remain inside the real root. This is what stops `../`, encoded traversal, absolute paths and symlinked directories; rejected values are never "cleaned up" and retried |
| Extension and layout allowlist | Only non-hidden `.bin` files inside `firmwares/<device>/<hardwareRevision>/` or the legacy flat `firmwares/<device>/` are reachable. The dashboard's `logs/` directory is skipped |
| Log-write containment | The per-device download log path is derived from a validated segment under a contained directory, so it cannot be redirected to an arbitrary file |
| Rate limiting | `deviceApiLimiter`, 600/min per IP by default (§4.5) |
| Error hygiene | `404 { message }`/`400 { message }` with no absolute path, `errno`, stack, or directory listing; unexpected paths fail identically to missing firmware, so the endpoint cannot be used to enumerate the filesystem |
| Monitoring | Rejections are logged with request id, client IP and the raw path; accepted downloads write an OTA log line and a `Download` record |

`src/tests/integration/ota-security.test.ts` is the regression suite: raw-socket `../`/`%2e%2e` probes
(WHATWG-URL clients normalise dot segments before sending, so an ordinary supertest case would not test
them), absolute paths, NUL bytes, traversal via device, hardware and filename, symlink escapes, log-write
escapes, and an assertion that no response ever contains the out-of-tree sentinel file's contents.

### 4.7 Log stores and retention

Three stores with three different audiences, kept separate on purpose — merging them would give a
high-volume, unauthenticated data source the same standing as the security record.

| Store | Contents | Storage | Retention |
| --- | --- | --- | --- |
| Application | process, HTTP and error diagnostics (winston + morgan) | `LOG_DIR`, default `../logs` | `LOG_MAX_FILES` (default 30, the one active pruning mechanism) |
| Audit | every login, mutation and privileged read: actor, IP, user agent, target, result | `AuditLog` collection | `AUDIT_LOG_RETENTION_DAYS`, default 0 = keep |
| Firmware download / OTA | one text line per served firmware plus a structured `Download` document | `firmwares/logs/<device>.log` and the `Download` collection | `OTA_LOG_RETENTION_DAYS` / `DOWNLOAD_RECORD_RETENTION_DAYS`, both default 0 = keep |

`Download` documents store a **fixed allowlist of request headers** — `accept`, `accept-encoding`,
`content-type`, `range`, `if-none-match`, `x-request-id`, each truncated to 200 characters — not the raw
header set. `Authorization`, cookies and browser-fingerprinting headers are never persisted; the same
allowlist applies to the text log line.

No deletion job exists yet, and adding one is not a small change: delete-by-age needs an owner, a schedule
and an operator-visible statement of what disappears. What this pass added is the vocabulary —
`@utils/retention` exposes `retentionPolicy` / `retentionWindow` / `retentionCutoff` / `describeRetention`,
and `0` consistently means *keep forever*, never *delete immediately*. Device-driven telemetry/diagnostics
is a separate future store and is **not** part of this design.

---

## 5. Data model

```mermaid
erDiagram
  User ||--o{ Session : "has"
  User ||--o{ AuditLog : "acts in"
  User ||--o{ Signature : "signs"
  Product ||--o{ HardwareRevision : "has"
  Product ||--o{ ManufacturingProfile : "has"
  HardwareRevision ||--o{ ManufacturingProfile : "has"
```

`User` — `email` (unique, lowercased), `name`, `passwordHash`, `role` (`admin|operator|viewer`),
`status` (`active|disabled`), `failedLoginAttempts`, `lockedUntil`, `lastLoginAt`,
`passwordChangedAt`, `timestamps`.

`Session` — `tokenHash` (unique), `csrfTokenHash`, `userId`, `expiresAt` (TTL index),
`absoluteExpiresAt`, `ip`, `userAgent`, `lastSeenAt`, `revokedAt`, `timestamps`.

`AuditLog` — `actorUserId`, `actorEmail` (denormalized so rows outlive the user), `action`,
`targetType`, `targetId`, `result`, `ip`, `userAgent`, `requestId`, `metadata` (sanitized),
`createdAt`. Indexes: `createdAt`, `actorUserId+createdAt`, `action+createdAt`.

`Signature` — `firmwareId`, `relativePath`, `algorithm` (`ecdsa-p256-sha256`), `keyFingerprint`,
`signatureB64`, `artifactSha256`, `size`, `signedByUserId`, `createdAt`. Unique on
`firmwareId+keyFingerprint`.

`Download` — `device`, `hardwareRevision`, `filename`, `version`, `clientIp`, `userAgent`,
`headers` (allowlisted diagnostics only, §4.7), `size`, `durationMs`, `status` (`success|failed`),
`errorMessage`, `createdAt`.

### Product catalogue (added in the catalogue pass)

```mermaid
flowchart TB
  P[Product<br/>AURS — Aura Sensor] --> R1[HardwareRevision<br/>REV-A · ESP32-C6]
  P --> R2[HardwareRevision<br/>REV-B · ESP32-S3]
  R1 --> M1[ManufacturingProfile<br/>Pilot build]
  R1 --> M2[ManufacturingProfile<br/>Production]
  R2 --> M3[ManufacturingProfile<br/>EU build]
```

`Product` — `code` (unique, uppercase, 2–12 chars), `name`, `slug` (unique, derived from the name),
`description`, `status` (`active|inactive`), `matterVendorId`. A product is a **device family
definition** — the thing a customer buys — not an individual device. Its `code` is the stable short
identifier that a future device ID generator will mint public IDs from (`AURS-000001`), which is why it
is immutable once created and why it is not a secret or a cryptographic identity.

`HardwareRevision` — `productId`, `code`, `name`, `chip`, `flashSize`, `partitionScheme`,
`espIdfVersion`, `espMatterVersion`, `active`. One **physical design** of a product: a board, a chip, a
partition layout, a toolchain. A revision belongs to exactly one product for good (re-parenting would
silently re-point firmware and profiles), so `productId` and `code` are immutable and `(productId, code)`
is unique. It is never deleted — the OTA tree is addressed as `firmwares/<device>/<revision>/` and
profiles reference it — so retiring a design flips `active`.

`ManufacturingProfile` — `productId`, `hardwareRevisionId`, `name`, `description`,
`provisioningProvider`, `firmwareReference` (`device`/`hardwareRevision`/`filename`), `matter`
(`vendorId`/`productId`/`deviceType`), `tooling` (`espIdfVersion`/`espMatterVersion`), `commissioning`
(`discriminatorMode`/`passcodeMode`), `active`. This is **how one product + revision pair is
manufactured**: the configuration boundary a future provisioning run resolves against. It stores
configuration, never credential material — no discriminator, no setup passcode, no SPAKE2+ verifier, no
DAC key — only the *mode* from which a future run should produce one. Sections are replaced wholesale on
update (a saved section overwrites the stored one, an all-blank section clears it), and
`(productId, hardwareRevisionId, name)` is unique.

Deletion is not offered anywhere in the catalogue: a product carries `status` (`active`/`inactive`) and a
revision or profile carries `active`, so retiring an entry is a reversible flag rather than a destructive
write. Two invariants are enforced server-side rather than trusted to the UI — a profile cannot reference
a revision belonging to a different product (`400`), and a duplicate `code`/`name` inside its scope is a
conflict (`409`).

None of the three represents an individual physical device, and none of them stores firmware bytes or
keys. Device identity — the internal ID, the serial, the eFuse/MAC identity and the Matter identity —
arrives in a later pass and will be a separate record referencing a hardware revision. The rule to keep
in mind when that land is built:

```text
publicDeviceId != internal database ID != serial number != MAC/eFuse identity != Matter identity
```

Uniqueness deliberately includes inactive records: a retired product code or revision code stays
reserved, because old firmware folders, labels and profile records still refer to it.

Matter **commissioning is not part of Aura's control plane.** Commissioning is performed by an external
controller — Home Assistant today, and any other Matter controller in principle — against a device that
Aura manufactured. Aura's role is to record the manufacturing configuration (vendor id, product id,
device type, commissioning-code policy) and, in a later pass, the per-device identity material a
provisioning run produced. Aura does not join fabrics, does not hold fabric credentials, does not push
commands to a controller, and does not model one ecosystem as another: ESP RainMaker is a separate
ecosystem, not a Matter subtype.

There is deliberately **no `Firmware` collection**. Firmware is the filesystem tree: the only persisted
state is what was *done* to it (signatures, downloads). The previous `Firmware` model and its
registration script were removed in this pass — nothing read the collection, the inventory is derived
from disk, and the future firmware-release model will be designed from scratch rather than grown out of
an unused table.

Firmware identity in the API is an opaque **`firmwareId` = base64url(relative path)**. This keeps
absolute server paths out of the browser and out of logs, and survives the firmware tree moving.

---

## 6. API surface (`/api/admin`)

| Method | Path | Capability | Notes |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | public (rate limited) | sets session + CSRF cookies |
| `POST` | `/auth/logout` | authenticated | revokes session, clears cookies |
| `GET` | `/auth/session` | authenticated | current user + capabilities |
| `POST` | `/auth/password` | authenticated | requires current password, revokes other sessions |
| `GET` | `/devices` | `devices:read` | inventory derived from tree + download aggregates |
| `GET` | `/firmwares` | `firmwares:read` | filter by device/revision/search, paginated |
| `GET` | `/firmwares/:id/download` | `firmwares:read` | streams bytes, audited |
| `GET` | `/downloads` | `downloads:read` | filter by device/status/date, paginated |
| `GET` | `/downloads/stats` | `downloads:read` | daily aggregates for charts |
| `GET` | `/audit-logs` | `audit:read` | admin only, paginated |
| `GET` | `/signing/key` | `signing:read` | public key + fingerprint, never private |
| `POST` | `/signing/sign` | `signing:sign` | writes `.sig`, records audit |
| `POST` | `/signing/verify` | `signing:read` | verifies file against stored/offered signature |
| `GET` | `/products` | `products:read` | filter by `search`/`status`, paginated; includes `hardwareRevisionCount` |
| `GET` | `/products/:id` | `products:read` | 404 when unknown |
| `POST` | `/products` | `products:write` | `code` uppercase + unique, `slug` derived; audited |
| `PATCH` | `/products/:id` | `products:write` | name/description/vendor id/`status`; `code` and `slug` immutable |
| `GET` | `/hardware-revisions` | `hardware-revisions:read` | filter by `search`/`productId`/`active`, paginated |
| `GET` | `/hardware-revisions/:id` | `hardware-revisions:read` | 404 when unknown |
| `POST` | `/hardware-revisions` | `hardware-revisions:write` | `productId` must exist; `(productId, code)` unique; audited |
| `PATCH` | `/hardware-revisions/:id` | `hardware-revisions:write` | technical fields + `active`; `productId`/`code` immutable |
| `GET` | `/manufacturing-profiles` | `manufacturing-profiles:read` | filter by `search`/`productId`/`hardwareRevisionId`/`active`, paginated |
| `GET` | `/manufacturing-profiles/:id` | `manufacturing-profiles:read` | 404 when unknown |
| `POST` | `/manufacturing-profiles` | `manufacturing-profiles:write` | rejects a revision that belongs to another product (`400`), duplicate name (`409`); audited |
| `PATCH` | `/manufacturing-profiles/:id` | `manufacturing-profiles:write` | sections replaced wholesale, `null` clears; `active`; audited |
| `GET` | `/users` | `users:read` | admin only |
| `POST` | `/users` | `users:manage` | admin only |
| `PATCH` | `/users/:id` | `users:manage` | role/status/name; revokes sessions on role or status change |
| `POST` | `/users/:id/password` | `users:manage` | admin reset, revokes target's sessions |

Envelopes: list responses are `{ items, page, pageSize, total, totalPages }`; errors are
`{ message, requestId? }` (from the global exception filter, `requestId` only when the request was
tagged). The response shapes are declared once in `packages/contracts`, which the dashboard imports, so
a field the API stops sending becomes a compile error rather than an empty cell in the UI.

### Capability matrix

| Capability | viewer | operator | admin |
| --- | :-: | :-: | :-: |
| `devices:read`, `firmwares:read`, `downloads:read`, `signing:read` | ● | ● | ● |
| `products:read`, `hardware-revisions:read`, `manufacturing-profiles:read` | ● | ● | ● |
| `firmwares:upload`, `firmwares:delete` *(phase 3)* | | ● | ● |
| `products:write`, `hardware-revisions:write`, `manufacturing-profiles:write` | | ● | ● |
| `signing:sign` | | ● | ● |
| `audit:read`, `users:read`, `users:manage`, `signing:manage` | | | ● |

Authorization is enforced by `CapabilityGuard` together with the `@RequireCapability()` decorator on
each route. A route with no declared capability is a bug: the guard fails closed and returns 403.
Authentication and CSRF are *not* guards — they run as middleware over the whole `/api/admin` prefix, so
an unregistered path answers 401 exactly like a registered one and the API does not leak which endpoints
exist.

---

## 7. Repository conventions for the UI

- `apps/web/src/components/ui/**` contains shadcn primitives and is **generated, not hand-edited**
  ("no modifications to vendor components"). Customisation happens in
  `apps/web/src/components/app/**` wrappers, `apps/web/src/index.css` tokens, or via
  `className`/`variant` props. A lint rule (`no-restricted-imports` on relative paths into
  `components/ui` outside the app layer) plus this doc keep the boundary honest.
- Server state goes through TanStack Query; no `useEffect` fetching.
- All API access goes through `apps/web/src/lib/api.ts` so CSRF, credentials, error mapping and 401
  handling live in exactly one place.
- Client-side validation (react-hook-form + zod) is a UX affordance only — the server re-validates
  every field with class-validator DTOs.
- Types that describe the API come from `@aura/contracts`, re-exported through
  `apps/web/src/types/api.ts`. Adding a new response shape means adding it to the contracts package, not
  to a component.

---

## 8. Signing: what is and is not produced

**Produced now.** A detached signature over the raw image bytes: ECDSA P-256, SHA-256 digest,
DER-encoded — the same primitive as `openssl dgst -sha256 -sign key.pem -out image.bin.sig image.bin`.
Alongside it, the artifact's SHA-256 so a consumer can bind *which* bytes were signed.

**Not produced yet.** The ESP-IDF Secure Boot v2 *signature block* that is appended to an image. It
requires correct magic/version fields, 4096-byte alignment and hashing rules; a near-miss yields an
image that fails to boot in the field, and we have no ESP32 in the loop to verify against. The
signer is therefore an interface (`FirmwareSigner`) with `detached-ecdsa-p256` implemented, leaving
room for `esp-idf-secure-boot-v2` once it can be validated on hardware.

**Key custody.** Key material is PKCS#8 PEM, optionally passphrase-encrypted, loaded from
`SIGNING_KEY_PATH` (default `keys/firmware-signing.pem`, gitignored). Startup fails in production if
the file is group/world-readable. The private key is never returned by an endpoint, never logged, and
never persisted in an audit row. An HSM/KMS signer is the natural upgrade and the interface is
shaped for it.

---

## 9. Roadmap

| Phase | Contents | Status |
| --- | --- | --- |
| 1 | Design, hardened serving, auth/session/RBAC/CSRF/rate-limit/audit, signing core, read-only dashboard, tests | **done** |
| 1b | Foundation pass: `/aura` path containment + traversal regression suite, applied rate limiting, secret-free tracked config, header minimisation, retention vocabulary, shared filesystem walker, strict TypeScript, CI, architecture docs | **done** |
| 1c | Catalogue pass: **Product → HardwareRevision → ManufacturingProfile** domain model, capability-guarded admin API, audit events, dashboard screens, contracts and tests | **done** |
| 2 | Firmware **upload** (size caps, checksum, quarantine, update-channel metadata), device actions |
| 3 | **Device identity** — physical device records, manufacturing batches, provisioning jobs, Matter identities and labels. Aura then owns the chain from hardware revision to a commissioned device |
| 4 | **Secure Boot v2 signature blocks** validated on real ESP32 hardware; device attestation reporting |
| 5 | Key rotation & multi-key trust sets; HSM/KMS-backed signer; hardware-backed operator MFA/WASM |
| 6 | Alerting on download anomalies, deployment rings / staged rollout controls |

Open questions for review:

1. **Identity provider** — local users first, or wire OIDC (Google/Entra/Okta) before onboarding
   more than a couple of operators?
2. **Signing key custody** — is a passphrase-protected file on the server acceptable, or is a
   KMS/HSM required from the start?
3. **Does the fleet need a signed manifest** (device → revision → artifact + signature) rather than
   per-file signatures?
4. **Update channels** — should firmware be tagged `stable`/`beta` per device, and does
   `findLatest` need to become channel-aware?

---

## 10. Testing, CI and deployment

### Test layout

| Runner | Where | Scope |
| --- | --- | --- |
| Jest (`apps/api`) | `src/tests/unit/**` | pure units: `safe-path`, `firmware-tree`, `version`, `request.util`, `retention`, rate limiting, RBAC/contracts, `signing.service`, session middleware, guards, filter and pipe |
| Jest + supertest (`apps/api`) | `src/tests/integration/**` | the real Nest application against a real HTTP socket and a real `mongodb-memory-server`: `index` (health), `ota`, `ota-security`, `admin-api`, `bootstrap`, `rate-limit` |
| Vitest + Testing Library (`apps/web`) | `src/**/*.test.tsx` | login/session UI, protected routing, firmware pages, the signing dialog, error states |

**Every API suite must live under `unit/` or `integration/`.** CI runs those two scripts rather than
`jest` itself so a failure says which kind of test broke; a suite placed at `src/tests/*.test.ts` would run
for `npm test` locally and be silently skipped in CI. The two scripts together are the full suite —
`jest --listTests` should show the same files as `test:unit` plus `test:integration`.

Integration suites own their database: each starts an ephemeral `mongod` via `mongodb-memory-server`, so
`npm test` works on a clean machine and CI needs no MongoDB service. Two conventions matter when adding
one:

- **Environment before import.** `@config` reads `process.env` when it is imported, and dotenv never
  overrides a value that is already set. Suites therefore pin their variables and then `require` the
  bootstrap lazily, restoring the previous values on teardown (Jest reuses worker processes).
- **Raw sockets for traversal.** WHATWG-URL clients normalise `..`/`%2e%2e` before the request leaves the
  process, so `ota-security.test.ts` uses an `http.request({ path })` helper for those cases. A supertest
  case would pass while testing nothing.

The security suites are the ones to keep green when touching path handling: `ota-security.test.ts`
(containment, log-write escapes, header allowlist, side effects) and `rate-limit.test.ts` (prefix budget
coupling). Note that raising `ADMIN_LIMIT` in that suite is not cosmetic — with a limit below the login
budget the *prefix* limiter answers first and the login assertions stop proving anything.

### CI

`.github/workflows/ci.yml` — one `verify` job on Node 20 with `npm ci`: lint → typecheck → backend unit
tests → backend integration tests → frontend tests → build, with `concurrency.cancel-in-progress` and a
25-minute cap. `~/.cache/mongodb-binaries` is cached on the lockfile hash so the `mongod` download is paid
once per dependency change rather than per run. The workflow runs on every pull request; the `push`
trigger is scoped to `main`.

Run the same six commands locally before opening a PR — `npm run lint`, `npm run typecheck`,
`npm run test:unit --workspace @aura/api`, `npm run test:integration --workspace @aura/api`,
`npm run test --workspace @aura/web`, `npm run build`. A green `npm test` does not imply a green lint or
build.

### Deployment

- **PM2** (`apps/api/ecosystem.config.js`): `prod` runs `dist/main.js` in cluster mode with **2 instances**,
  `dev` runs `nest start --watch` in fork mode. Rate limits and the sliding-window store are per process,
  so the effective limits are up to 2× the configured values — see §3.
- **nginx** (`nginx.conf`) terminates TLS and proxies to the API with `X-Forwarded-*` and
  `proxy_buffering off` (firmware streams must not be buffered to disk twice). `TRUST_PROXY` must match the
  hop count or every client IP — audit rows *and* rate-limit buckets — becomes the proxy's address.
- **Docker** (`Dockerfile`, `docker-compose.yml`) builds the API workspace from the repository root; the
  dashboard is built separately and served from `apps/web/dist` by `WebUiModule`.
- **Secrets.** The three tracked `.env.<env>.local` files are templates with no secret values; real values
  are supplied through the process environment, which dotenv does not override. `SIGNING_KEY_PATH` and the
  firmware tree live outside version control.
