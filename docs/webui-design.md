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

| Scope | Limit |
| --- | --- |
| Login per IP+email | 10 / 15 min |
| Login per IP | 30 / 15 min |
| Account lockout | 5 failures → exponential lock (1, 2, 4 … 15 min cap) |
| Signing per user | 20 / min |
| Admin API per user | 300 / min |

---

## 5. Data model

```mermaid
erDiagram
  User ||--o{ Session : "has"
  User ||--o{ AuditLog : "acts in"
  Firmware ||--o{ Download : "served as"
  Firmware ||--o{ Signature : "signed by"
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

`Firmware` / `Download` — existing models, unchanged apart from indexes used by new queries.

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
| `firmwares:upload`, `firmwares:delete` *(phase 3)* | | ● | ● |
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
| 1 | Design, hardened serving, auth/session/RBAC/CSRF/rate-limit/audit, signing core, read-only dashboard, tests | **this iteration** |
| 2 | Firmware **upload** (size caps, checksum, quarantine, update-channel metadata), device actions |
| 3 | **Secure Boot v2 signature blocks** validated on real ESP32 hardware; device attestation reporting |
| 4 | Key rotation & multi-key trust sets; HSM/KMS-backed signer; hardware-backed operator MFA/WASM |
| 5 | Alerting on download anomalies, deployment rings / staged rollout controls |

Open questions for review:

1. **Identity provider** — local users first, or wire OIDC (Google/Entra/Okta) before onboarding
   more than a couple of operators?
2. **Signing key custody** — is a passphrase-protected file on the server acceptable, or is a
   KMS/HSM required from the start?
3. **Does the fleet need a signed manifest** (device → revision → artifact + signature) rather than
   per-file signatures?
4. **Update channels** — should firmware be tagged `stable`/`beta` per device, and does
   `findLatest` need to become channel-aware?
