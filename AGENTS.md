# AGENTS.md — Aura Console (v3 Clean-Room)

Guidance for AI coding agents working in this repository. The authoritative domain, security, API, and
protocol specification lives in [`docs/aura-console-specsheet.md`](docs/aura-console-specsheet.md).

## 1. Architecture & Plane Separation

Aura Console is strictly split into two independent runtime planes plus an operations web UI:

1. **Control Plane (`apps/api`, `@aura/api`):** NestJS 11 + Express + PostgreSQL (Drizzle ORM).
   Stores intent, configuration, identity metadata, firmware releases, deployments, jobs, evidence, and
   audit logs. **Hard constraint:** the API never spawns external tool subprocesses, opens serial/USB
   ports, or transmits shell commands/paths/arguments in provisioning job specifications.
2. **Execution Plane (`apps/manufacturing-agent`, `@aura/manufacturing-agent`):** Standalone Node/TS CLI
   with **zero framework, zero database, and zero HTTP server** (only `@aura/contracts`). Executes local
   hardware tools strictly via `execFile`, enforces local `TargetLock`, and keeps all commissioning/attestation
   secrets on local bench disk.
3. **Operations Dashboard (`apps/web`, `@aura/web`):** Vite + React 19 + TanStack Query + Tailwind v4 +
   shadcn/ui, served same-origin under `/admin/**`. Cookie + `X-CSRF-Token` auth only — zero `localStorage` tokens.
4. **Shared Contracts (`packages/contracts`, `@aura/contracts`):** Closed domain taxonomies, RBAC
   capabilities, identifier patterns, and the forbidden specification key firewall shared across all apps.

### Five HTTP Surfaces (Spec §1.3)

| Surface | Path Prefix | Authentication |
| --- | --- | --- |
| Health | `GET /` | None (`200 OK`, empty body) |
| Web UI | `GET /admin/**` | None (static SPA shell) |
| Admin API | `/api/admin/**` | Session cookie + session-bound CSRF + Origin + RBAC (prefix-isolated `401`) |
| Agent API | `/api/agent/**` | Hashed Bearer Token (isolated from operator RBAC/CSRF; uniform `401`) |
| Device API | `/aura/**` | None (unauthenticated by design for ESP32 OTA/diagnostics) |

## 2. Non-Negotiable Invariants

1. **Strict Identity Separation:** Never conflate `id`, `publicDeviceId`, `serialNumber`, `hardwareIdentity`
   (MAC/eFuse), and `MatterIdentity`.
2. **Honest-State / Non-Fabrication:** Never fake "green" states, never silently fall back from `production`
   to `development`/`mock`, and never add env override flags for hardware/controller verification.
3. **Control Plane Is Not an HSM:** Never persist private keys, passcodes, discriminators, SPAKE2+ verifiers,
   certificate bytes, IPKs, NOCs, or plaintext passwords/session/agent tokens. Global `ValidationPipe` keeps
   `whitelist: true` and `forbidNonWhitelisted: true`.
4. **Non-Destructive Lifecycle:** Never hard-delete catalogue, device, artifact, release, attempt, or print records.
5. **Provisioning ≠ Commissioning ≠ Credential Record:** Keep all three concepts separate.

## 3. Repository Layout & Commands

Monorepo: **Turborepo 2 + pnpm workspaces** (`apps/*`, `packages/*`).

Always use `turbo run <task>` inside `package.json` scripts and CI (never the bare `turbo <task>` shorthand).

```bash
pnpm install              # install all workspaces
pnpm build                # turbo run build
pnpm test                 # turbo run test
pnpm lint                 # turbo run lint
pnpm typecheck            # turbo run typecheck
pnpm dev                  # turbo run dev
pnpm clean                # turbo run clean
```

Per-workspace examples:

```bash
pnpm turbo run test --filter=@aura/api
pnpm turbo run test --filter=@aura/web
pnpm turbo run test --filter=@aura/manufacturing-agent
pnpm turbo run test --filter=@aura/contracts
```

Database (PostgreSQL 16 via Docker Compose):

```bash
docker compose up -d postgres
pnpm --filter @aura/api db:generate
pnpm --filter @aura/api db:migrate
```

## 4. Clean-Room Implementation Rules

- **Fail-Fast Environment Validation:** All critical API env vars are validated at startup in
  `apps/api/src/config/env.schema.ts` via Zod. Keep production invariants enforced there.
- **UI Conventions (`apps/web`):** Follow `.agents/skills/shadcn/SKILL.md`: install shadcn components via
  `pnpm dlx shadcn@latest add <component>` from `apps/web`, use semantic tokens (`bg-background`,
  `text-muted-foreground`), `flex`/`gap-*` instead of `space-y-*`, and gate write controls with capabilities.
- **Archive Reference:** The pre-reset v2 codebase is preserved on git branch `archive/v2-pre-clean-room`.

## 5. Module & Code Structure Conventions

All new modules and refactors MUST follow [`docs/engineering/module-development-guidelines.md`](docs/engineering/module-development-guidelines.md):

- **Project layout (`apps/api` & `apps/web`):**
  - Monorepo workspace folders under `apps/*` and `packages/*` may use `kebab-case` (e.g. `apps/manufacturing-agent`, `packages/matter-codec`).
  - **No `kebab-case` inside projects** (`apps/*/src`, `apps/*/scripts`, `apps/*/tests`, `packages/*/src`): use `camelCase` for all folders and filenames (e.g. `modules/agentCredentials/agentCredentials.service.ts`, `components/commandPalette.tsx`).
  - Frontend (`apps/web/src/`) organizes domain pages under `src/modules/<module>/` (matching backend `apps/api/src/modules/<module>/`, never `features/`).
  - `src/config/env.schema.ts` is the **only** place that reads `process.env`.
  - `src/common/` holds cross-module utilities with zero business rules; `src/infrastructure/` holds external adapters; `src/modules/<module>/` holds one business capability per folder.
  - New operator/dev scripts live in `scripts/<tool>/` (never in `src/`).
  - New tests live in `tests/unit/<area>/` (`<subject>.test.ts` or `<subject>.<flow>.test.ts`), `tests/integration/` (`<feature>.int.test.ts`), `tests/e2e/` (`<feature>.e2e.test.ts`), `tests/contracts/` (`<port>.contract.ts`), and `tests/helpers/`.
- **Module structure (`src/modules/<module>/`):**
  - Allowed kinds: `<module>.{module,routes,controller,service,repository,schema,dto,types,errors,mapper,policy,audit,utils}.ts`, plus purpose-named helpers without a kind suffix.
  - **Create only what you need**, and **allow at most one file of each kind per module** named after the module (`<module>.<kind>.ts`). Enforced automatically by `apps/api/tests/unit/tooling/moduleStructure.test.ts`.
  - **One-way dependencies:** `routes/controller → service → repository`. Services never touch Express; controllers never query Drizzle directly.
- **Naming:**
  - Monorepo workspaces (`apps/*`, `packages/*`): `kebab-case`.
  - Files & folders inside projects: `camelCase` (no hyphens `-`).
  - Classes: `PascalCase` + layer (`ProductsService`). Interfaces: no `I` prefix (`AuthContext`).
  - Functions: `camelCase`; `create…` / `build…` for factories and builders.
  - Constants & env vars: `SCREAMING_SNAKE_CASE` with time-unit suffixes (`*_MS`, `*_MINUTES`, `*_DAYS`).
  - Enums: `as const` tuple + `z.enum` / DB `CHECK` — **never** TypeScript `enum`.
  - Zod schemas: `<thing>Schema`, `<operation>Request`. Errors: `<Reason>Error`.
  - Repository methods: `findById`, `find<What>By<Key>`, `create`, `list`. DI names: `camelCase` of class.
  - Imports: `@/` outside the current folder, `./` inside, no extension (in CJS/Bundler packages).
