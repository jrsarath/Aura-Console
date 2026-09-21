# aura-ota

Firmware OTA (over-the-air) distribution server and product/manufacturing control plane for connected
ESP32 devices, with an internal operations dashboard.

- **`/aura/**`** — device-facing API. Lists and streams firmware binaries; unauthenticated by design, and
  the contract has not changed.
- **`/admin`** — the operations dashboard (React SPA): the product catalogue, firmware inventory,
  download activity, operators, audit trail and firmware signing.
- **`/api/admin/**`** — the dashboard's API: session-authenticated, CSRF-protected, capability-checked,
  and fully audited.
- **`/`** — health check.

Design, threat model and roadmap: [`docs/webui-design.md`](docs/webui-design.md).
Working notes for AI coding agents (and useful orientation for humans): [`AGENTS.md`](AGENTS.md).

## Layout

```
apps/api             NestJS server — device API, admin API, signing (see apps/api/README notes in AGENTS.md)
apps/web             Vite + React dashboard, built to apps/web/dist and served at /admin
packages/contracts   Types shared by both applications (roles, capabilities, response shapes)
```

Tasks are orchestrated by Turborepo, so `--filter` and caching apply to everything below.

## Architecture at a glance

| Concern | Where it lives | Notes |
| --- | --- | --- |
| Frontend | `apps/web` | Vite + React + TypeScript SPA (TanStack Query, shadcn/ui), built to `apps/web/dist` and served by the API at `/admin` |
| Backend | `apps/api` | NestJS 10 on Express 4, one process. Device API, admin API and signing |
| Shared types | `packages/contracts` | Types only, no build step. The dashboard imports it, so dropping an API field is a compile error rather than an empty cell |
| Authentication | `apps/api/src/modules/auth` | Opaque session tokens — only the SHA-256 digest is stored — in `HttpOnly`, `SameSite=Strict` cookies, plus a session-bound CSRF token on mutating requests and scrypt password hashing. No JWT, no external IdP |
| RBAC | `apps/api/src/utils/rbac.ts` | Roles `viewer` / `operator` / `admin` map to capabilities, enforced per route by `CapabilityGuard` (fails closed). The dashboard only hides what you cannot do |
| Product catalogue | `apps/api/src/modules/{products,hardware-revisions,manufacturing-profiles}` | `Product` → `HardwareRevision` → `ManufacturingProfile`: what the fleet is made of and how it is manufactured. Configuration records only — no physical device is modelled yet (see below) |
| Firmware storage | `apps/api/firmwares/` | Derived from the filesystem on every read — no registration step. Paths are resolved through `apps/api/src/utils/safe-path.ts` and walked by `firmware-tree.ts` |
| Signing | `apps/api/src/modules/signing` | Detached ECDSA P-256 `.sig` beside the artifact; PKCS#8 key read from `SIGNING_KEY_PATH` and never returned, logged or audited |
| OTA transport | `GET /aura/**` | Plain HTTP download, unauthenticated by design for ESP32 compatibility — see the security model below |
| Logging | three stores | Application (winston → `LOG_DIR`), audit (`AuditLog` collection), OTA/download (text log under `firmwares/logs/` plus `Download` records). Kept separate on purpose — [docs/webui-design.md](docs/webui-design.md) §4.7 |
| Testing | Jest + supertest + `mongodb-memory-server` (API), Vitest + Testing Library (dashboard) | `npm test` runs both. Integration suites start their own ephemeral `mongod`, so no local MongoDB is needed for tests |
| Deployment | PM2 (`apps/api/ecosystem.config.js`) behind nginx | [`docs/webui-design.md`](docs/webui-design.md) §10 and `AGENTS.md` §11 |
| CI | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Node 20: lint → typecheck → API unit → API integration → dashboard tests → build |

## Product catalogue

The dashboard manages a three-level catalogue under `/admin/{products,hardware-revisions,manufacturing-profiles}`,
backed by `/api/admin/{products,hardware-revisions,manufacturing-profiles}`. All three are
**configuration**, not physical objects:

| Entity | What it defines | Key fields |
| --- | --- | --- |
| `Product` | A device **family** — `Aura Sensor`, `Aura Plug` | `code` (uppercase, unique, immutable — e.g. `AURS`), `name`, derived `slug`, `description`, `status`, optional `matterVendorId` |
| `HardwareRevision` | One **physical design** of a product | `productId` + `code` (unique per product), `chip`, `flashSize`, `partitionScheme`, `espIdfVersion`, `espMatterVersion`, `active` |
| `ManufacturingProfile` | **How** a product/revision pair is manufactured | `productId` + `hardwareRevisionId`, `provisioningProvider`, `firmwareReference` (device/revision/filename), `matter` (VID, PID, device type), `tooling` (IDF/esp-matter versions), `commissioning` modes, `active` |

```text
Product
   ├── HardwareRevision ── ManufacturingProfile
   └── HardwareRevision ── ManufacturingProfile
```

A manufacturing profile's hardware revision must belong to the same product as the profile — the API
rejects mismatches with `400` rather than storing an inconsistent row.

**Lifecycle.** Nothing is deleted. A product is deactivated through `status`, a revision or profile
through `active`; a status change is audited (`product.activate` / `product.deactivate`, …). Codes stay
reserved while inactive, because firmware directories, profiles and labels refer to them.

**Not a device.** None of these rows is an individual physical device. There is no `Device`,
`ManufacturingBatch`, `MatterIdentity`, `ProvisioningJob`, label/QR generation or firmware-release table
yet — firmware is still the filesystem tree described below, and the next pass adds device identity on top
of this catalogue. Similarly, a manufacturing profile is **not** a secret store: it holds no
discriminator, passcode, verifier or key material, and commissioning tokens are not persisted there.

**Identity separation.** These are deliberately distinct and must stay distinct:

```text
publicDeviceId  !=  internal database ID  !=  serial number  !=  MAC/eFuse identity  !=  Matter identity
```

`Product.code` is the stable prefix for the future human-readable public device ID
(`<PRODUCT_CODE>-<SEQUENCE>`, e.g. `AURS-000001`). It is a label, never a cryptographic identity.

**Commissioning stays outside Aura.** Aura records what was manufactured; the Matter fabric — pairing,
credentials, fabrics — belongs to the controller the operator uses. Home Assistant is the current
commissioning tool, but nothing in this repository depends on it.

## Getting started

```bash
npm install                 # installs all workspaces from the root lockfile

npm run dev                 # API (watch mode) + dashboard dev server together
```

Then:

- API: http://localhost:3010 (see `apps/api/.env.development.local`)
- Dashboard: http://localhost:5173/admin/ (Vite proxies `/api` to the API, keeping requests same-origin —
  which matters, because the session cookie is `SameSite=Strict`)

MongoDB is required. Either run it in Docker (`docker compose up -d mongo`) or point `DB_HOST`/`DB_PORT`
in `apps/api/.env.development.local` at an existing instance.

Create the first operator account:

```bash
npm run create-admin -- --email=you@example.com --name="Your Name"
```

The command prints a one-time password. Sign in at `/admin/`, then change it from the account page.

> The single `--` after the script name is npm's; the root script already ends with turbo's own `--`
> separator, so flags reach the script. Adding a new flag-taking root script? End it with `--` too,
> otherwise turbo parses the flags and rejects them.

## Everyday commands

```bash
npm run build          # apps/api/dist + apps/web/dist
npm run test           # Jest (API) + Vitest (dashboard)
npm run lint
npm run typecheck
npm run clean

npm run test -- --filter=@aura/api      # one workspace (Turborepo flags pass through)
npm run create-admin                    # create or reset an operator account
npm run signing:generate-key            # generate the firmware signing key
npm run deploy:prod                     # build, then start under PM2
```

Firmware binaries live in `apps/api/firmwares/<device>/<hardwareRevision>/*.bin`. Drop a new `.bin` in the
right directory and it appears in the dashboard and on `/aura` immediately — the inventory is derived from
the filesystem on every read, and files are addressed by an opaque id rather than by path.

## Serving a device

```bash
curl -s http://localhost:3010/aura/climate/versions          # available revisions and artifacts
curl -OJ http://localhost:3010/aura/climate/2                 # latest firmware for revision 2
curl -OJ http://localhost:3010/aura/climate/2/firmware-2.0.0.bin   # a specific artifact
```

Every download is recorded in `apps/api/firmwares/logs/<device>.log` and in the `Download` collection,
and appears in the dashboard's activity view.

## Docker

```bash
make build                     # production image
docker compose up              # API on host port 9000 + MongoDB on 27017
```

The image deliberately does not build the dashboard. Build it first (`npm run build --filter=@aura/web`)
and ship or mount `apps/web/dist`.

## Security notes

- **`/aura/**` is unauthenticated by design.** Devices in the field have no credential to present and the
  contract must not change, so this endpoint is hardened instead of gated: every URL parameter is
  validated, the resolved file has to stay inside `FIRMWARE_DIR` (symlinks included, checked after
  `realpath`), malformed and absolute paths are rejected, responses never disclose filesystem paths, and a
  per-IP device limit (`RATE_LIMIT_DEVICE_PER_MINUTE`, default 600/min) bounds probing. Rejections are
  logged. **There is no device authentication today** — device identity and authenticated OTA are a later
  pass; nothing in this repository should be read as claiming otherwise. Details:
  [`docs/webui-design.md`](docs/webui-design.md) §4.6.
- Sessions are opaque tokens; only their SHA-256 digest is stored. Cookies are `HttpOnly`, `SameSite=Strict`
  and `Secure` in production.
- Mutating admin requests require a CSRF token bound to the session, and are origin-checked.
- Authorization is by capability (`apps/api/src/utils/rbac.ts`), enforced server-side on every route. The
  dashboard hides what you cannot do; it never decides it.
- Passwords are hashed with scrypt at OWASP parameters and never leave the browser in any persisted form.
- The firmware signing key is read from `SIGNING_KEY_PATH` (gitignored) and never returned, logged or
  written to an audit row. `docs/webui-design.md` §8 describes exactly what is and is not signed.
- `.env.*.local` files are tracked in this repository and must not contain real secrets — they are
  configuration templates, and deploy-time values arrive through the process environment, which dotenv
  never overrides. Any other `.env*` file is gitignored.
- Download records keep a small allowlist of diagnostic request headers (`Accept`, `Accept-Encoding`,
  `Content-Type`, `Range`, `If-None-Match`, `X-Request-Id`) rather than the full header set, so
  `Authorization`, cookies and browser fingerprinting headers are never persisted.
- Retention windows (`OTA_LOG_RETENTION_DAYS`, `DOWNLOAD_RECORD_RETENTION_DAYS`, `AUDIT_LOG_RETENTION_DAYS`)
  are configurable and disabled by default; nothing is deleted automatically yet —
  [`docs/webui-design.md`](docs/webui-design.md) §4.7.
