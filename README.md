# aura-ota

Firmware OTA (over-the-air) distribution server for connected devices, with an internal operations
dashboard for managing the fleet.

- **`/aura/**`** — device-facing API. Lists and streams firmware binaries; unauthenticated by design, and
  the contract has not changed.
- **`/admin`** — the operations dashboard (React SPA): firmware inventory, download activity, operators,
  audit trail and firmware signing.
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

Firmware binaries live in `apps/api/firmwares/<device>/<hardwareRevision>/*.bin`. To see what the server
would register without writing to the database:

```bash
npx ts-node -r tsconfig-paths/register apps/api/src/scripts/register-firmware.ts --dry-run
```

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

- Sessions are opaque tokens; only their SHA-256 digest is stored. Cookies are `HttpOnly`, `SameSite=Strict`
  and `Secure` in production.
- Mutating admin requests require a CSRF token bound to the session, and are origin-checked.
- Authorization is by capability (`apps/api/src/utils/rbac.ts`), enforced server-side on every route. The
  dashboard hides what you cannot do; it never decides it.
- Passwords are hashed with scrypt at OWASP parameters and never leave the browser in any persisted form.
- The firmware signing key is read from `SIGNING_KEY_PATH` (gitignored) and never returned, logged or
  written to an audit row. `docs/webui-design.md` §8 describes exactly what is and is not signed.
- `.env.*.local` files are tracked in this repository and must not contain real secrets.
