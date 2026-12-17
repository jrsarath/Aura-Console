# `@aura/api` — Aura Console Control Plane

NestJS 11 + Express 5 + PostgreSQL 16 (Drizzle ORM) control plane serving the 5 isolated HTTP surfaces (`GET /`, `/admin/**`, `/api/admin/**`, `/api/agent/**`, `/aura/**`).

## Key Conventions
- Strict `camelCase` filenames/folders inside `src/`, `scripts/`, and `tests/`.
- One file per kind (`<module>.{module,controller,service,repository,schema,dto,mapper,policy,utils}.ts`) enforced by `tests/unit/tooling/moduleStructure.test.ts`.
- 100% of `/api/admin/**` routes carry `@RequireCapability(...)` (except self-auth) enforced by `tests/unit/security/routeAuthCoverage.test.ts`.
- `src/config/env.schema.ts` is the sole reader of `process.env`.

## Commands
```bash
pnpm --filter @aura/api build
pnpm --filter @aura/api test
pnpm --filter @aura/api db:migrate
pnpm --filter @aura/api cli:doctor
pnpm --filter @aura/api openapi:generate
```
