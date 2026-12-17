# Aura Console

Clean-room v3 implementation of **Aura Console** — the device lifecycle, product catalogue, factory
manufacturing & provisioning, Matter identity/onboarding/commissioning tracking, cryptographic firmware
signing, OTA delivery control plane, and fleet diagnostics platform for connected ESP32 / Matter devices.

The full engineering specification is in [`docs/aura-console-specsheet.md`](docs/aura-console-specsheet.md).

## Workspaces

| Package | Path | Stack |
| --- | --- | --- |
| `@aura/api` | `apps/api` | NestJS 11 + Express + PostgreSQL (Drizzle ORM) + Zod |
| `@aura/web` | `apps/web` | Vite + React 19 + TanStack Query + Tailwind v4 + shadcn/ui |
| `@aura/manufacturing-agent` | `apps/manufacturing-agent` | Standalone Node/TS CLI (zero framework, zero DB, zero HTTP server) |
| `@aura/contracts` | `packages/contracts` | Shared domain taxonomies, RBAC matrix, and security firewalls |

## Quickstart

```bash
# 1. Start PostgreSQL
docker compose up -d postgres

# 2. Install dependencies
pnpm install

# 3. Copy example environment files
cp apps/api/.env.example apps/api/.env
cp apps/manufacturing-agent/.env.example apps/manufacturing-agent/.env

# 4. Run checks
pnpm lint
pnpm typecheck
pnpm test
pnpm build

# 5. Start development servers
pnpm dev
```

## Notes

- The previous v2 codebase is archived on git branch `archive/v2-pre-clean-room`.
- Operations UI is served under `/admin/**`; API surfaces are isolated at `/api/admin/**`, `/api/agent/**`, `/aura/**`, and `GET /`.
