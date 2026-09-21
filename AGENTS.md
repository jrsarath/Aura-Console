# AGENTS.md — aura-ota

Guidance for AI coding agents working in this repository. Facts below were verified against the working
tree: `turbo run lint typecheck build` and both test suites were executed, plus a smoke test of the
production build against an in-memory MongoDB.

## 1. What this project is

`aura-ota` is a **firmware OTA (over-the-air) distribution server** for connected devices (currently a
`climate` device family), plus an **internal operations dashboard** for managing the fleet. It:

- Serves firmware binaries (`.bin`) from a filesystem tree over HTTP.
- Resolves the "latest" firmware per device + hardware revision.
- Records every download to a text log **and** a MongoDB `Download` collection.
- Provides a session-authenticated dashboard (`/admin`) over an admin API (`/api/admin`) for firmware
  inventory, download logs, operators, an audit trail, and firmware signing.
- Maintains the **product catalogue** — `Product` → `HardwareRevision` → `ManufacturingProfile` — which
  describes what the fleet is made of and how it is manufactured.

The dashboard's design, threat model and roadmap live in [`docs/webui-design.md`](docs/webui-design.md).

### 1.1 Domain model

| Entity | What it is | What it is **not** |
| --- | --- | --- |
| `Product` | A device **family** definition: `code` (uppercase, unique, immutable — `AURS`), `name`, derived `slug`, `description`, `status`, optional `matterVendorId` | Not an individual device, not a stock item, not a sale |
| `HardwareRevision` | One **physical design** of a product: `chip`, `flashSize`, `partitionScheme`, `espIdfVersion`, `espMatterVersion`, `active`. Belongs to exactly one product, `(productId, code)` unique | Not a device, not a batch, not an inventory row |
| `ManufacturingProfile` | **How** one product + hardware revision pair is manufactured: `provisioningProvider`, `firmwareReference`, `matter` (VID/PID/device type), `tooling`, `commissioning` (mode only), `active` | Not a device, not a provisioning job, and **not a secret store** — no discriminator, passcode, verifier, key or DAC material |

The three are **configuration records**. Nothing in this repository tracks an individual physical device
yet: there is no `Device`, no `ManufacturingBatch`, no `MatterIdentity`, no `ProvisioningJob`, no label or
QR generation, and no firmware-release table (firmware remains the filesystem tree, §7). Matter
**commissioning stays outside Aura's control plane** — an external controller (Home Assistant today)
commissions a device that Aura manufactured; Aura records the manufacturing configuration, never fabric
credentials.

The next pass adds device identity to the chain below `ManufacturingProfile`. Keep these identities
separate when it does:

```text
publicDeviceId != internal database ID != serial number != MAC/eFuse identity != Matter identity
```

`Product.code` is the stable prefix for the human-readable public device ID (`AURS-000001`); it is a
label, never a cryptographic identity.

Two invariants are enforced in the services, not merely in DTOs: a `HardwareRevision` referenced by a
`ManufacturingProfile` must belong to that profile's `Product` (otherwise `400`), and catalogue entries
are never deleted — lifecycle is `Product.status` plus `HardwareRevision.active` / `ManufacturingProfile.active`.
Uniqueness includes inactive records on purpose: a retired code stays reserved because firmware folders,
profiles and labels still point at it.

## 2. Repository layout (Turborepo workspaces)

```
turbo.json                    # task graph: build, test, lint, typecheck, dev, …
package.json                  # workspace root — delegates every task to `turbo run`
apps/api/                     # @aura/api  — NestJS application (this is "the server")
apps/web/                     # @aura/web  — Vite + React dashboard, built to apps/web/dist
packages/contracts/           # @aura/contracts — types shared by both apps (no build step)
```

| Concern | Choice |
| --- | --- |
| Monorepo | Turborepo 2 + npm workspaces (`apps/*`, `packages/*`) |
| API language | TypeScript 5.7 (CommonJS, target `es2019`), decorators + `emitDecoratorMetadata` |
| API framework | **NestJS 10 on Express 4** (see §4 for why Express 4) |
| Database | MongoDB via Mongoose 6 |
| API tests | Jest 29 + ts-jest + supertest; `mongodb-memory-server` for DB-backed suites |
| Dashboard | Vite 8 + React 18 + React Router 7 + TanStack Query 5 + Tailwind 3 + shadcn/ui |
| Dashboard tests | Vitest 5 + Testing Library (jsdom), `fetch` stubbed at the network boundary |
| Lint/format | ESLint (per workspace) + Prettier 2 (root `printWidth: 150`, single quotes, 150 cols) |
| Logging | winston + `winston-daily-rotate-file`, bridged into Nest's logger |
| Process mgmt | `nest start --watch` (dev), PM2 (`apps/api/ecosystem.config.js`) |
| Containers | Docker multi-stage (`Dockerfile`), `docker-compose.yml`, `nginx.conf` |

Node: local runtime observed as v24; the Docker image pins `node:20-alpine`. The lockfile is
`package-lock.json` at the root (npm 11). `dist/`, `.turbo/`, `firmwares/` and `keys/` are gitignored.

The API's own working files are relative to `apps/api`: `firmwares/` (artifacts + `logs/`),
`keys/firmware-signing.pem`, `.env.<env>.local`.

## 3. Commands (verified)

Everything runs from the repository root. Each root script is a thin `turbo run` wrapper, so
`--filter` and Turborepo's cache apply.

```bash
npm install            # installs all workspaces (root lockfile)

npm run build          # turbo run build      → apps/api/dist + apps/web/dist
npm run test           # turbo run test       → Jest (API) + Vitest (dashboard)
npm run lint           # turbo run lint
npm run typecheck      # turbo run typecheck  (tsc --noEmit in both apps)
npm run dev            # turbo run dev        → API (watch) + Vite dev server together
npm run clean          # turbo run clean
```

Per workspace, when working on one side only (note: **always use `turbo run`, never the `turbo`
shorthand, inside scripts**):

```bash
npx turbo run test --filter=@aura/api
npx turbo run test --filter=@aura/web
npx turbo run build --filter=@aura/api
npx turbo run dev --filter=@aura/web
```

Inside `apps/api`: `npm run test:unit`, `npm run test:integration`, `npm run test:coverage`.
Inside `apps/web`: `npm run test:watch`, `npm run test:coverage`.

`test:unit` and `test:integration` are the two halves of `npm test` and the two that CI runs, so a new API
suite belongs in `src/tests/unit/` or `src/tests/integration/` — a file left directly under `src/tests/`
would pass locally and never run in CI.

Operations (from the root; each forwards to the API workspace):

```bash
npm run create-admin            # create/reset an operator account (prints a one-time password)
npm run signing:generate-key    # generate the ECDSA P-256 firmware signing key
npm run deploy:prod             # build, then pm2 start apps/api/ecosystem.config.js --only prod
```

Those that take flags need npm's `--` **and** turbo's own trailing `--` (already baked into the root
scripts, so just use one `--` after the script name):

```bash
npm run create-admin -- --email=ops@example.com --name="Ops" --role=admin
npm run signing:generate-key -- --force
```

Without the trailing `--` in the script definition, turbo parses the flags itself and fails with
`unexpected argument '--email' found`. Adding a flag-taking root script? End it with `--`.

MongoDB via compose: `docker compose up -d mongo` (service `mongo`, host port 27017). The pinned image is
`linux/amd64`, so on Apple Silicon Docker prints a platform warning and runs it emulated; it works, but it
is slower than a native `mongod`. Test suites do **not** need it — `mongodb-memory-server` starts an
ephemeral instance, so `npm test` works on a clean machine (the first run downloads a `mongod` binary and
caches it). Full stack: `docker compose up` — the API listens on container port 3000, published on host
port **9000**, and receives `DB_HOST=mongo`.

Firmware metadata: there is no registration step. The inventory is derived from the filesystem on every
read (see §10), so adding or removing a `.bin` under `apps/api/firmwares/<device>/<hardwareRevision>/` is
the whole workflow.

## 4. Request / data flow

```mermaid
flowchart LR
  C[OTA client] --> R[OtaModule /aura]
  R --> CT[OTAController]
  CT --> S[OTAService]
  S --> FS[(apps/api/firmwares/<br/>device/hardware/*.bin)]
  S --> LOG[(firmwares/logs/&lt;device&gt;.log)]
  S --> DB[(MongoDB Download)]
  B[Operator browser] --> W[WebUiModule /admin<br/>static SPA]
  B --> A["/api/admin auth chain<br/>session + CSRF + no-store"]
  A --> G[CapabilityGuard<br/>per-route capability + audit]
  G --> DB
  G --> FS
  G --> SG[[SigningService<br/>ECDSA P-256, key in memory]]
  G --> CAT[[Catalogue<br/>Product / HardwareRevision<br/>/ ManufacturingProfile]]
```

`apps/api/src/main.ts` → `createApplication()` → `startApplication()`.

`createApplication()`:
1. `validateEnv()` (envalid: `NODE_ENV`, `PORT`).
2. `NestFactory.create(AppModule, { bodyParser: false })` — body parsing is done by the platform
   middleware so the 1 MiB limits are preserved.
3. `configureSecuritySettings()` (`trust proxy`, `x-powered-by` off) and `configurePlatform()`
   (middleware stack, §6).
4. Global exception filter + body-validation pipe.
5. `app.init()`.

**The database connection is started, not awaited.** `DatabaseConnection.onModuleInit` calls
`connect()` without awaiting, so `createApplication()` resolves immediately and Mongoose buffers
operations until the connection resolves. Anything needing a usable connection (tests, scripts) must
`await mongoose.connection.asPromise()` itself.

**Start-up fails fast, with a message that says what to do.**

- **Port already in use** — the `error` listener in `startApplication` names the port, prints the `lsof`
  command to find the holder, and points at `PORT` (in `apps/api/.env.<env>.local`) plus the Vite proxy
  target, then exits 1.
- **MongoDB unreachable** — `DatabaseConnection` reports a credential-redacted URL
  (`@utils/url.util`), the driver error, and the `docker compose up -d mongo` remedy, then exits 1.
  Failing fast is deliberate: the admin API, the audit trail and download logging all need the database.
  The exit is skipped under Jest (`JEST_WORKER_ID`) so a broken harness reports its own failures.

**Module composition order is load-bearing** (`src/app.module.ts`):

1. `WebUiModule` — `/admin/**`. Claims nothing unless `apps/web/dist/index.html` exists, so an API-only
   deployment behaves exactly as it did before the dashboard existed.
2. `AuthModule` — owns the `/api/admin` auth chain (middleware, so it applies to unregistered paths too)
   and `AuthController`.
3. `OtaModule` — `/aura/**`, unchanged and unauthenticated.
4. `HealthModule` — `/`, health check.

The remaining modules (`FirmwareModule`, `SigningModule`, `LogsModule`, `UsersModule`, `AuditModule`,
`ProductsModule`, `HardwareRevisionsModule`, `ManufacturingProfilesModule`) only expose protected admin
routes, so their relative order does not matter. The three catalogue modules export their Mongoose model
so a sibling can validate a reference (`HardwareRevisionsModule` owns the product-existence check,
`ManufacturingProfilesModule` owns the product↔revision ownership check).

**Why Nest 10 / Express 4:** the device route `/aura/:device/:hardware/:file?` uses an optional path
segment. Express 5 (Nest 11+) replaced that syntax with `{/:file}` and changed other routing semantics.
Keeping Express 4 means the device-facing contract — including the trailing-slash and
`/admin` → `/admin/` behaviours — did not have to change. Moving to Express 5 is a deliberate,
separately-testable change, not a side effect of the framework migration.

## 5. Route surface

| Method | Path | Handler | Notes |
| --- | --- | --- | --- |
| GET | `/` | `HealthController.index` | health check, 200 with empty body |
| GET | `/aura/:device/versions` | `OTAController.getVersions` | JSON list of `{hardwareRevision, filename, size}` |
| GET | `/aura/:device/:hardware` | `OTAController.getFirmware` | streams latest firmware for that revision |
| GET | `/aura/:device/:hardware/:file` | `OTAController.getFirmware` | streams a specific `.bin` |
| GET | `/admin`, `/admin/**` | `WebUiMiddleware` → `WebUIRoute` | dashboard shell and hashed assets |
| POST | `/api/admin/auth/login` | `AuthController.login` | rate limited by IP **then** IP+account; sets session + CSRF cookies |
| POST | `/api/admin/auth/logout` | `AuthController.logout` | revokes the session |
| GET | `/api/admin/auth/session` | `AuthController.session` | current identity + capabilities |
| POST | `/api/admin/auth/password` | `AuthController.changePassword` | revokes the operator's other sessions |
| GET | `/api/admin/devices` | `FirmwareController.listDevices` | `devices:read` |
| GET/POST | `/api/admin/products` | `ProductsController` | `products:read` / `products:write` |
| GET/PATCH | `/api/admin/products/:id` | `ProductsController` | `products:read` / `products:write` |
| GET/POST | `/api/admin/hardware-revisions` | `HardwareRevisionsController` | `hardware-revisions:read` / `:write` |
| GET/PATCH | `/api/admin/hardware-revisions/:id` | `HardwareRevisionsController` | `hardware-revisions:read` / `:write` |
| GET/POST | `/api/admin/manufacturing-profiles` | `ManufacturingProfilesController` | `manufacturing-profiles:read` / `:write` |
| GET/PATCH | `/api/admin/manufacturing-profiles/:id` | `ManufacturingProfilesController` | `manufacturing-profiles:read` / `:write` |
| GET | `/api/admin/firmwares` | `FirmwareController.list` | `firmwares:read`, filtered + paginated in memory |
| GET | `/api/admin/firmwares/:id/download` | `FirmwareController.download` | `firmwares:read`, audited |
| GET | `/api/admin/signing/key` | `SigningController.getKey` | `signing:read`, public key only |
| POST | `/api/admin/signing/sign` | `SigningController.sign` | `signing:sign`, rate limited, audit is fail-closed |
| POST | `/api/admin/signing/verify` | `SigningController.verify` | `signing:read` |
| GET | `/api/admin/downloads` | `LogsController.listDownloads` | `downloads:read` |
| GET | `/api/admin/downloads/stats` | `LogsController.downloadStats` | `downloads:read` |
| GET | `/api/admin/audit-logs` | `LogsController.listAuditLogs` | `audit:read` (admin) |
| GET/POST/PATCH | `/api/admin/users[/:id]` | `UsersController` | `users:read` / `users:manage` (admin) |

Route order matters: the `versions` route is declared **before** the `:hardware` route so that
`/aura/climate/versions` is not captured as a hardware revision. Do not reorder these.

Firmware responses set `Content-Type: application/octet-stream`, `Content-Disposition: attachment`,
`Cache-Control: no-cache`, plus `X-Device`, `X-Device-HW-Revision`, `X-Firmware-Name`. Missing firmware
returns `404 {"message": "..."}` from the controller; thrown errors go to `AllExceptionsFilter`, which
responds `{ message, requestId? }` with the status from `HttpException` (default 500).

The catalogue groups have **no DELETE**. Lifecycle is a flag: `PATCH` a product's `status`
(`active`/`inactive`) or a revision/profile's `active`. The three list endpoints share the query shape
`page`, `pageSize`, `search`, plus `status` (products) / `productId` + `active` (revisions) /
`productId` + `hardwareRevisionId` + `active` (profiles). `Product.code`+`slug`, `HardwareRevision.productId`
+`code` and `ManufacturingProfile.productId`+`hardwareRevisionId` are immutable — a change is rejected as
an unknown property by `forbidNonWhitelisted`. Requesting a `null` section clears it (rather than
replacing it with an empty object), and `active` may only be set through `PATCH`, never on `POST`.

Manual request examples live in `apps/api/http/ota.http`.

## 6. Middleware and guards (the admin surface)

The order below is the security design; each step exists because the previous one can be bypassed
without it. `docs/webui-design.md` §4 is the authoritative description.

Platform middleware (`bootstrap/configure-platform.ts`, runs before routing):

`requestContext` (correlation id) → `morgan` → `cors` (scoped to `/aura`) → `hpp` → `helmet` →
`compression` → `express.json` (1 MiB) → `urlencoded` (1 MiB) → `cookieParser`

Then the two prefix limiters, mounted with `forRoutes` at the end of `configurePlatform` so they see the
final path: `adminApiLimiter` on `api/admin` and `deviceApiLimiter` on `aura`
(`common/middleware/rate-limit.middleware.ts`). Each is a per-IP sliding window read from configuration at
construction time; a limit of `0` means the limiter is **not mounted at all**. The limiter sits on the
prefix — not on individual handlers — so a route added later is covered by default instead of silently
escaping the quota.

Admin chain (`AuthModule.configure`, middleware because it must cover **unregistered** paths):

`SessionMiddleware` (resolve the session cookie → `req.auth`; clears stale cookies, 401 on failure) →
`CsrfMiddleware` (mutating methods only: origin check, then a double-submit token bound to the session) →
`NoStoreMiddleware` (`Cache-Control: no-store`)

`POST /api/admin/auth/login` is **excluded** from that chain — it is the endpoint that issues a session.
It stays rate limited: the IP limiter runs as an interceptor *before* body validation, and the
account limiter is charged inside the handler *after* validation, which is what keeps a malformed body
from consuming an account's budget.

Per-route authorization: `@UseGuards(CapabilityGuard)` on the controller plus `@RequireCapability(...)`
on each handler. The guard fails closed when a route declares no capability. The single source of truth
for the capability vocabulary is `apps/api/src/utils/rbac.ts`:

| Capability group | viewer | operator | admin |
| --- | --- | --- | --- |
| `devices:read`, `firmwares:read`, `downloads:read`, `signing:read` | ✓ | ✓ | ✓ |
| `products:read`, `hardware-revisions:read`, `manufacturing-profiles:read` | ✓ | ✓ | ✓ |
| `firmwares:upload`, `signing:sign` | — | ✓ | ✓ |
| `products:write`, `hardware-revisions:write`, `manufacturing-profiles:write` | — | ✓ | ✓ |
| `audit:read`, `users:read`, `users:manage`, `signing:manage` | — | — | ✓ |

Catalogue **reads** are viewer-level (looking at the product catalogue is not privileged) while
catalogue **writes** are operator-level, matching `firmwares:upload`. There is deliberately no
separate manufacturing-admin role yet; if manufacturing needs its own approval tier, extend the roles
in `rbac.ts` rather than branching inside a service. The dashboard mirrors this table through
`VIEWER_CAPABILITIES` / `ALL_CAPABILITIES` in `apps/web/src/test/test-utils.tsx`, and
`docs/webui-design.md` §6 carries the human-readable matrix — update all three together.

## 7. Firmware storage layout and resolution rules

`OTAService` resolves its base directory with `resolveBaseDir(FIRMWARE_DIR)` → the API's project root
(`apps/api`), so relative `FIRMWARE_DIR` values are rooted there and absolute ones are honoured. It also
creates `firmwares/` and `firmwares/logs/` if they do not exist.

> Historical note: this used to be `join(__dirname, '..', '..', FIRMWARE_DIR)`, which silently pointed
> somewhere else once the file moved a directory deeper and could not accept an absolute path at all
> (`path.join` concatenates rather than resetting). The shared helper is now used by both `OTAService`
> and the dashboard's `FirmwareInventoryService`, so the two cannot disagree about where the tree is.

Two supported layouts:

```
firmwares/<device>/<hardwareRevision>/*.bin   # preferred
firmwares/<device>/*.bin                      # legacy, hardwareRevision = null
```

Only files whose name ends in `.bin` (case-insensitive) are considered. Ordering/"latest" is decided by
`compareVersionStrings`, which splits version strings on non-digits and compares each component
numerically, falling back to `localeCompare` when all components tie. Consequences: `10` sorts above
`2`, and `1.10.0` sorts above `1.9.0`. Entries are sorted **descending** on `hardwareRevision`, so
`findLatest` returns the numerically greatest revision folder/file — folders are compared by revision
name, not by the version embedded in the filename.

That comparator lives in `@utils/version` and is used by both `OTAService` and
`FirmwareInventoryService`. This is deliberate: if the two disagreed, the UI would report a different
"latest" than the one devices actually download. Two consequences are worth knowing before changing it —
it is **not** zero-padding (`1.0` and `1.0.0` are not equal, the `localeCompare` fallback decides), and
existing devices already depend on the current ordering. `src/tests/unit/version.test.ts` pins the
behaviour, including a test asserting the extracted function matches the expression it replaced.

The dashboard also skips a firmware-root child directory literally named `logs`, which is where
`OTAService` writes download logs, so it is not presented as a device.

Download logging (`logDownload`) is best-effort and never blocks the response: failures are logged, not
thrown. It writes an ISO-timestamped line to `firmwares/logs/<device>.log` and creates a `Download`
document (`device`, `hardwareRevision`, `filename`, `clientIp`, `userAgent`, `headers`, `size`,
`durationMs`, `status`, `errorMessage`).

Two things about that path are deliberate and must not regress:

- **`headers` is an allowlist, not the raw header set.** `pickDiagnosticHeaders` in
  `@utils/request.util` keeps `accept`, `accept-encoding`, `content-type`, `range`, `if-none-match` and
  `x-request-id` (values truncated to 200 chars). `Authorization`, `Cookie` and the browser-fingerprinting
  headers are never persisted. Adding a field to that list is a data-protection decision.
- **The log file name is contained.** `<device>` has already passed `assertSafePathSegment` and the log
  directory itself comes from `resolveDirectoryWithinBase`, so a device name can neither escape
  `firmwares/logs/` nor append to an unrelated file.

### Device-facing `/aura/**` security model

`/aura/**` is **unauthenticated on purpose**. Devices in the field poll it with whatever HTTP client the
firmware ships, have no credential to present, and the URL contract cannot change without bricking the
fleet — so the operator auth chain (session + CSRF) is deliberately *not* applied here. What protects the
endpoint instead:

| Control | Implementation |
| --- | --- |
| Parameter validation | `assertSafePathSegment` on device, hardware revision and filename: a single path component, no `.`/`..`, no leading dot, no `/`, `\\`, NUL or control characters, ≤ 64 chars. Rejected with `400`, no filesystem detail in the body |
| Path containment | `resolveWithinBase` / `resolveDirectoryWithinBase` (`@utils/safe-path`): resolve the configured root, resolve the candidate, then `fs.realpath` it and require the result to stay inside the real root — which is what defeats symlink escapes. Missing/non-directory targets resolve to `null` and become `404`s |
| Layout discovery | `scanFirmwareTree` (`@utils/firmware-tree`) walks non-hidden entries and only accepts `.bin` files, so probing cannot turn up a log, source file or unrelated extension |
| Log-write containment | The per-device text log path is built from a validated segment under a contained directory, so a device name cannot append to an arbitrary file |
| Rate limiting | `deviceApiLimiter` on the whole prefix (default 600/min per IP). Generous by design: a large fleet behind one NAT must not be blocked |
| Error shape | `{ message }` with no absolute paths, no `errno`, no stack |
| Monitoring | Every rejection is logged with the request id, client IP and raw path; successful downloads write the OTA log line and a `Download` record |

**There is no device authentication.** Adding it (device identity, per-device credentials, signed
manifests) is a later pass; nothing in the code or docs pretends otherwise.
`src/tests/integration/ota-security.test.ts` is the regression suite — 44 cases covering raw-socket
`../` and `%2e%2e` probes, absolute paths, NUL bytes, symlink escapes, log-write escapes and header
minimisation. Any change to `safe-path.ts`, `firmware-tree.ts` or the OTA controller must keep it green.

### Three log stores, kept separate

| Store | What it is | Written by | Notes |
| --- | --- | --- | --- |
| Application log | winston, `join(__dirname, LOG_DIR)`, rotated by `LOG_MAX_FILES` | `bootstrap/logger` | process/HTTP diagnostics; not a security record |
| Audit log | `AuditLog` MongoDB collection, append-only in application code | `AuditService`, called by the admin modules | who did what, with actor, IP, user agent, target and result. This is the security record |
| Firmware download / OTA log | free-text `firmwares/logs/<device>.log` + `Download` documents | `OTAService.logDownload` | device-facing traffic. Deliberately *not* merged into the audit log: it is high-volume, unauthenticated and has a different retention story |

Device diagnostics (telemetry pushed *from* devices) do **not** exist and are not part of this pass.

Retention is expressed in configuration and enforced by nothing yet — no automatic deletion runs:

| Variable | Default | Applies to |
| --- | --- | --- |
| `LOG_MAX_FILES` | 30 | winston rotation (the only existing pruning mechanism) |
| `OTA_LOG_RETENTION_DAYS` | 0 = keep forever | `firmwares/logs/<device>.log` |
| `DOWNLOAD_RECORD_RETENTION_DAYS` | 0 = keep forever | `Download` collection |
| `AUDIT_LOG_RETENTION_DAYS` | 0 = keep forever | `AuditLog` collection |

`@utils/retention` turns those into a policy object (`retentionPolicy`, `retentionWindow`, `retentionCutoff`,
`describeRetention`) so a future deletion job — and the dashboard's explanation of it — cannot disagree
about what a window means. Zero always means "keep", never "delete immediately".

## 8. Configuration

`apps/api/src/config/index.ts` loads `.env.${NODE_ENV || 'development'}.local` at import time, so every
module that imports `@config` depends on that side effect. Files present in `apps/api/`:
`.env.development.local`, `.env.test.local`, `.env.production.local` — all three are **tracked in git**
(the corresponding `.gitignore` lines are commented out). They are configuration templates and contain no
secrets: real values arrive through the process environment, and dotenv never overrides a variable that is
already set. Any other `.env*` file is ignored. Do not add secrets to the tracked three.

| Variable | Used by | Notes |
| --- | --- | --- |
| `NODE_ENV`, `PORT` | `validateEnv` (envalid) | the only two required vars |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE` | `database/index.ts` | composed into `mongodb://host:port/db` |
| `DB_URI` | `database/index.ts` | takes precedence when set; used by tests and needed for Atlas/replica sets |
| `LOG_FORMAT` | morgan | e.g. `dev` |
| `LOG_DIR` | winston | default `../logs`, resolved relative to the compiled module dir |
| `LOG_MAX_FILES` | winston | default 30; rotated file count |
| `OTA_LOG_RETENTION_DAYS` | `OTAService` / `@utils/retention` | default 0 = keep forever; nothing deletes automatically yet |
| `DOWNLOAD_RECORD_RETENTION_DAYS` | `@utils/retention` | default 0 = keep forever |
| `AUDIT_LOG_RETENTION_DAYS` | `@utils/retention` | default 0 = keep forever |
| `RATE_LIMIT_ADMIN_PER_MINUTE` | `adminApiLimiter` on `/api/admin` | default 300, per client IP; **0 disables the limiter entirely**. Login routes are inside this budget as well as their own |
| `RATE_LIMIT_DEVICE_PER_MINUTE` | `deviceApiLimiter` on `/aura` | default 600, per client IP; device fleet traffic is chatty, keep it generous. 0 disables |
| `ORIGIN`, `CREDENTIALS` | cors | `CREDENTIALS === 'true'`; CORS applies **only** to `/aura` |
| `FIRMWARE_DIR` | `@config` | optional, default `firmwares`; not present in `.env` files |
| `SESSION_TTL_MINUTES` | session idle expiry | default 480 |
| `SESSION_ABSOLUTE_TTL_HOURS` | session hard ceiling | default 24 |
| `COOKIE_SECURE` | cookie flags | defaults to on when `NODE_ENV=production` |
| `COOKIE_DOMAIN` | cookie flags | optional |
| `TRUST_PROXY` | Express `trust proxy` | **off by default** — trusting `X-Forwarded-For` without a proxy lets clients spoof their IP for rate limits and audit rows. Set to the hop count behind nginx |
| `ADMIN_ALLOWED_ORIGINS` | CSRF origin check | optional comma-separated allowlist; same-origin is always permitted |
| `WEBUI_DIST_DIR` | `WebUIRoute` | default `../web/dist` (relative to `apps/api`) |
| `SIGNING_KEY_PATH` | `SigningService` | PKCS#8 PEM, default `keys/firmware-signing.pem`; must be mode 0600 in production |
| `SIGNING_KEY_PASSPHRASE` | `SigningService` | required if the key is encrypted |
| `SCRYPT_COST`, `SCRYPT_BLOCK_SIZE`, `SCRYPT_PARALLELIZATION` | `@utils/password.util` | defaults `2^17 / 8 / 1` (OWASP); lower `SCRYPT_COST` on memory-constrained hosts |

Jest sets `NODE_ENV=test` when it is unset, so the API suites load `.env.test.local`.

## 9. Code conventions

### API (`apps/api`)

- Path aliases are mandatory: `@/*`, `@config`, `@common/*`, `@database`, `@database/*`,
  `@modules/*`, `@utils/*`, `@bootstrap/*`, `@aura/contracts`. Adding an alias means updating **two**
  places — `tsconfig.json` and (for Jest) nothing, because `jest.config.js` derives its mapper from
  `tsconfig.json` via `pathsToModuleNameMapper`.
- Feature modules own their controller, service, model, DTO and middleware. A module exposes what other
  modules may inject; nothing reaches across a feature into its internals. The catalogue follows the
  same shape three times over — `@modules/products`, `@modules/hardware-revisions`,
  `@modules/manufacturing-profiles`, each `<name>.model.ts` + `<name>.dto.ts` + `<name>.service.ts` +
  `<name>.controller.ts` + `<name>.module.ts`, registered in `app.module.ts`. Cross-entity rules
  (existence checks, product↔revision ownership) live in the **consuming** service, which injects the
  other model through its module's exports — not in a shared "catalogue service".
- Controllers are thin: validate the DTO, delegate to a service, shape the response. They never touch
  Mongoose directly (`UsersController` and the rest call services).
- Services throw `HttpException(status, message)`; the filter maps it to the response. Non-deliberate
  errors become a generic 500 plus a `requestId` — internal detail never reaches the client.
- `HttpException` lives in `common/exceptions` and deliberately *does not* extend Nest's
  `HttpException`: the filter and every service assert on `status`, and keeping the app's own type means
  the status semantics stayed identical through the migration. The filter understands Nest's exception
  too, so framework-thrown errors (validation, 404) keep their status and message.
- Models are Mongoose schemas with an exported `I<Name> extends Document` interface,
  `timestamps: { createdAt: true, updatedAt: false }` where appropriate, and explicit indexes.
- Use the shared `logger` from `@utils/logger`; never `console.log` in app code (the only exceptions are
  the intentional `console.error` in `main.ts` and the disconnect notice in `DatabaseConnection`).
- Only deliberately thrown errors have their message returned to the client.
- `req.requestId` (from `requestContext`) is available on every request and echoed as `X-Request-Id`;
  include it in support output rather than inventing another correlation id.
- Prettier: 150 print width, 2-space indent, single quotes, trailing commas, semicolons,
  `arrowParens: 'avoid'`. A husky + lint-staged hook (`.husky/pre-commit`) lints staged files in
  whichever workspace they belong to.

### Dashboard (`apps/web`)

- `src/components/ui/**` is **generated shadcn code and is never hand-edited.** Compose it in
  `src/components/app/**`, `src/routes/**` or features, and customise through `className`, `variant` or
  the CSS tokens in `src/index.css`.
- All HTTP goes through `src/lib/api.ts`. It is the single place that sends cookies, attaches the CSRF
  header, and converts non-2xx responses into a typed `ApiError` — never call `fetch` directly from a
  component.
- Server state is TanStack Query only; no `useEffect` fetching. Query keys are arrays whose first element
  is the resource name (e.g. `['firmwares', { page }]`).
- Capability checks in the UI (`CapabilityGate`, `useAuth().can`) are presentation only. The server
  authorises every request independently; never treat a hidden button as a control.
- API types come from `@aura/contracts` via `src/types/api.ts`.
- Catalogue pages (`src/features/{products,hardware-revisions,manufacturing-profiles}/`) share one recipe:
  `PageHeader` → `FilterBar` (`SearchField` + `SelectField`) → `DataTable` with `Column<T>[]` →
  `Pagination`, plus `ErrorPanel` for failures, `CapabilityGate` for write actions, and dialogs kept in a
  sibling `*-dialogs.tsx`. Debounce text filters with `useDebouncedValue(search, 300)` so the query key
  changes at most once per typing pause.
- **Never call `form.watch()`.** It breaks the React Compiler lint rules; read values with
  `useWatch({ control, name })` and hoist the call above any early return. A module in `components/`,
  `routes/` or `features/` must not export non-component values alongside components (that is why
  `productOptionLabel` lives in `src/lib/format.ts`).
- Client-side passwords are submitted over the same-origin API and never persisted; no tokens or
  credentials belong in `localStorage`.

### Shared (`packages/contracts`)

Types only — no runtime code, no build step, no dependencies. Both a CommonJS Nest build and a Vite
build consume the single `index.d.ts`. If a type needs a runtime value, it belongs in the application
that owns the behaviour, not here.

## 10. Known gotchas

- **Port 3000/3010 is contended.** If the API dies immediately, another dev server is holding the port —
  `lsof -nP -iTCP:<port> -sTCP:LISTEN` names the process. The app exits with that explanation. Fixes:
  stop the other server, or change `PORT` in `apps/api/.env.development.local` **and** the `/api` proxy
  target in `apps/web/vite.config.ts`. The proxy matters: if another backend owns the port while Vite
  points there, the dashboard sends its admin API calls to the wrong application.
- **Test suites own their database.** Every suite that needs one (`index`, `ota`, `admin-api`,
  `bootstrap`) starts its own `mongodb-memory-server` and points the app at it via `DB_URI`. Each suite
  also **restores the environment variables it changes** on teardown (`restoreEnv()`), because Jest
  reuses a worker process across files and `process.env` is shared — a suite that lowers `SCRYPT_COST`
  would otherwise change the behaviour of whatever runs next in the same worker.
- The suites set `FIRMWARE_DIR`, `SIGNING_KEY_PATH`, `SCRYPT_COST` and `DB_URI` **before** requiring the
  bootstrap, because `@config` reads `process.env` at import time. That is why they use `require` instead
  of top-level `import` (imports are hoisted above those assignments). Follow the same pattern for any
  new suite that needs different configuration. `@typescript-eslint/no-require-imports` is disabled
  globally for this reason.
- **`forRoutes('*')` does not mount middleware reliably.** The WebUI fallback uses the explicit
  `{ path: '*', method: RequestMethod.ALL }` form; the shorthand silently did nothing in this
  Nest/Express combination, which left the dashboard unserved. `src/tests/integration/bootstrap.test.ts`
  asserts `/admin/` is served, so the failure cannot come back unnoticed.
- Middleware path patterns must be given as **both** `api/admin` and `api/admin/*`
  (`AuthModule.configure`) or nested admin routes escape the auth chain.
- `src/scripts/register-firmware.ts` used to import `minimist`; both are gone (the `Firmware` model was
  never read by the application — firmware is discovered from disk — so the script only ever wrote rows
  nothing consumed).
- `@types/hpp` and `@types/compression` are built against a different Express request type. They are
  cast through `RequestHandler` with a comment saying why (`configure-platform.ts`); without the cast,
  `app.use(...)` fails overload resolution.
- The repository's root-level `swagger.yaml` documents `/users` endpoints that do not exist (the real
  ones are under `/api/admin/users`), and `swagger-jsdoc`/`swagger-ui-express` are not installed. It is
  left over from the starter and is not served by anything; treat it as stale unless you are explicitly
  asked to wire it up.
- The root-level `bin/cli.js` is the *upstream starter's* project scaffolder, kept for reference; it
  clones a different template and is not part of the OTA runtime. It is not referenced by any workspace
  script, so do not modify it when changing app behaviour.
- `npm run build` output (`apps/api/dist`) contains copied non-TS assets. `apps/api/firmwares/` is
  gitignored, so firmware binaries and download logs are not versioned.
- `OTAController.getFirmware` currently does not pass `durationMs` to `logDownload`, so that field is
  always undefined in stored download records. The dashboard must not present it as meaningful.
- `.env.development.local` ships `ORIGIN=*` together with `CREDENTIALS=true`. Browsers reject a wildcard
  origin on credentialled requests, so cross-origin device clients are effectively non-credentialled.
  Left as-is to avoid changing device-facing behaviour.
- **`.gitignore` patterns are anchored, and that is deliberate.** An unanchored `logs`, `firmwares` or
  `keys` also matches source directories — it had already silently excluded `apps/api/src/modules/logs/**`
  and `apps/web/src/features/firmwares/**` from git while `LogsModule` imported them, so a fresh clone
  could not compile. The rules are now `/logs/`, `/firmwares/`, `/keys/` at the repository root and
  `/firmwares`, `/keys`, `/logs` inside `apps/api`. Adding an unanchored pattern whose name could also be a
  directory name is how that comes back. Related: `.env.*.local` is ignored except for the three tracked
  defaults, so a machine-specific env file cannot be committed by accident.
- **Unmatched routes now return a JSON error body.** Express's `finalhandler` used to serve an HTML page
  (`Cannot GET /missing`) and replaced helmet's CSP with its own `default-src 'none'`; Nest's not-found
  path returns the exception filter's `{ message, requestId }` and leaves the application CSP in place.
  Same status codes, better-shaped body, and one consistent security policy — pinned by
  `src/tests/integration/admin-api.test.ts`.
- **`typescript-eslint` is v8 while ESLint is v8**, and Prettier is pinned to v2 because v3 would
  reformat the whole codebase (`eslint-plugin-prettier` is pinned to the v4 line that supports
  Prettier 2).
- The dashboard's `vitest` is installed at the **workspace root** as well as in `apps/web`. That is not
  redundancy: npm hoists `@testing-library/jest-dom` to the root, and its `vitest` import must resolve
  from there. Removing the root `vitest` breaks the dashboard tests with
  `Cannot find package 'vitest'`.
- `apps/web/src/test/vitest-matchers.d.ts` exists because `@testing-library/jest-dom` declares its
  Vitest assertion augmentation with one type parameter while Vitest 5's `Assertion` takes two. The
  mismatch is invisible under `skipLibCheck`, so the augmentation is restated locally with the right
  arity. jest-dom 7 has the same one-parameter declaration, so upgrading does not remove the need.
- The repo has a single branch, `main`.
- **Catalogue codes are unique across inactive records too.** `Product.code`, `Product.slug` and
  `(productId, code)` on hardware revisions are plain unique indexes — no partial filter — so a
  deactivated product still holds its code, and re-creating a retired code returns `409`. That is
  intentional (existing firmware folders, profiles and labels reference those codes), so a "reuse this
  code" feature must be an explicit reactivation, not a new row. The same reasoning applies to
  `(productId, hardwareRevisionId, name)` on manufacturing profiles.
- **A `ManufacturingProfile` must not become a secret store.** The model has no discriminator, passcode,
  verifier, key, certificate or DAC field, and `commissioning` carries only *modes* (policy strings).
  The DTOs are `forbidNonWhitelisted`, so an attempt to smuggle credentials in is rejected as an unknown
  property rather than quietly persisted. If a later pass needs to reference credential material, store a
  **reference** to a secret owned elsewhere — never the material itself.
- The `ManufacturingProfile` `firmwareReference` is all-or-nothing: `{ device, hardwareRevision, filename }`
  must be supplied together or omitted entirely (`class-validator` conditional validation in the DTO), and
  it points at the filesystem layout of §7 — it is not a database foreign key to a firmware table.
- `PATCH` semantics for the catalogue are "absent key leaves the value alone, explicit `null` clears it"
  for optional scalars and the profile's `matter`/`tooling`/`commissioning`/`firmwareReference` sections;
  `code`, `slug`, `productId` and `hardwareRevisionId` are immutable and rejected as unknown properties if
  sent. Do not "helpfully" accept them.
- `BodyValidationPipe` flattens `ValidationError`s including nested `children`; the recursion was added in
  Pass 1 and an un-nested error would surface as a bare `{}` 400 with no field path.
- The audit vocabulary is `<entity>.<base verb>` (`product.create`, `hardwareRevision.activate`, …) —
  the entity name is camelCase for the new catalogue actions, matching the existing `firmware.upload`
  style. `/api/admin/audit-logs` filters by `actor`, `action`, `result`, `from` and `to` only — **there is
  no `targetId` filter**, so a test asserting on one record's audit trail must fetch by action and match
  the target id client-side.

## 11. Deployment

- `Dockerfile` builds from the **repository root** (the workspace install needs `turbo.json` and
  `packages/contracts`): `build-stage` runs `npx turbo run build --filter=@aura/api`,
  `production-build-stage` installs production dependencies for that workspace only and runs
  `node apps/api/dist/main.js`, and `development-build-stage` runs `npm run dev`. `Makefile` targets
  `build`, `build-dev`, `run`, `clean`, `up`, `down`. The image does **not** build `web/` — build it
  first (`npm run build --filter=@aura/web`) and mount/ship `apps/web/dist` if you want the dashboard.
- `docker-compose.yml`: `server` (host 9000 → 3000, mounted source, `DB_HOST=mongo`,
  `WEBUI_DIST_DIR=../web/dist`) and `mongo` (host 27017).
- `apps/api/ecosystem.config.js`: PM2 `prod` (runs `dist/main.js`, cluster, 2 instances) and `dev`
  (runs `nest start --watch`, fork, 1 instance). Note that rate limiting is per-process, so with 2
  instances the effective limits are up to 2× the configured values.
- `nginx.conf`: reverse proxy `location /` → `upstream api-server` (`server:3000`) with the
  `X-Forwarded-*` headers the app's `TRUST_PROXY` setting depends on, and `proxy_buffering off` so
  firmware streams are not buffered to disk twice. Set `TRUST_PROXY` to the hop count or every request
  will be attributed to the proxy.
- Before serving the dashboard in production: `npm run build`, then set `COOKIE_SECURE=true`, a real
  `TRUST_PROXY` value, and a mode-0600 `SIGNING_KEY_PATH` outside version control.
- The catalogue suites are `src/tests/integration/product-catalogue-api.test.ts` (products, hardware
  revisions, manufacturing profiles, RBAC, filters, audit) and `src/tests/unit/identifiers.util.test.ts`
  (`parseObjectId` / code+slug normalisation). The dashboard mirrors them with
  `src/features/*/*-page.test.tsx`.
- **CI:** `.github/workflows/ci.yml` runs on every push and pull request — Node 20, `npm ci`, then lint →
  typecheck → API unit tests → API integration tests → dashboard tests → `npm run build`. Integration
  suites use `mongodb-memory-server`, so the workflow needs no MongoDB service; `~/.cache/mongodb-binaries`
  is cached on the lockfile hash so the `mongod` download happens once per dependency change. The same six
  commands run locally (`npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integration`,
  `npm test --workspace @aura/web`, `npm run build`) — run them before opening a PR, since a green local
  `npm test` does **not** imply a green lint or build.
