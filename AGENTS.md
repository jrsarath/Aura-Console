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

Backend & packages MUST follow [`docs/engineering/module-development-guidelines.md`](docs/engineering/module-development-guidelines.md); the frontend (`apps/web`) MUST follow [`docs/engineering/frontend-guidelines.md`](docs/engineering/frontend-guidelines.md) (also enforced via `.agents/rules/frontend-conventions.md`).

### Backend & Packages (`apps/api`, `apps/manufacturing-agent`, `packages/*`)

- **Project layout:**
  - Monorepo workspace folders under `apps/*` and `packages/*` use `kebab-case` (e.g. `apps/manufacturing-agent`, `packages/matter-codec`).
  - **No `kebab-case` inside backend/package projects** (`apps/api/*`, `apps/manufacturing-agent/src`, `packages/*/src`): use `camelCase` for all folders and filenames (e.g. `modules/agentCredentials/agentCredentials.service.ts`).
  - `src/config/env.schema.ts` is the **only** place that reads `process.env`.
  - `src/common/` holds cross-module utilities with zero business rules; `src/infrastructure/` holds external adapters; `src/modules/<module>/` holds one business capability per folder.
  - New operator/dev scripts live in `scripts/<tool>/` (never in `src/`).
  - New tests live in `tests/unit/<area>/` (`<subject>.test.ts` or `<subject>.<flow>.test.ts`), `tests/integration/` (`<feature>.int.test.ts`), `tests/e2e/` (`<feature>.e2e.test.ts`), `tests/contracts/` (`<port>.contract.ts`), and `tests/helpers/`.
- **Module structure (`apps/api/src/modules/<module>/`):**
  - Allowed kinds: `<module>.{module,routes,controller,service,repository,schema,dto,types,errors,mapper,policy,audit,utils}.ts`, plus purpose-named helpers without a kind suffix.
  - **Create only what you need**, and **allow at most one file of each kind per module** named after the module (`<module>.<kind>.ts`). Enforced automatically by `apps/api/tests/unit/tooling/moduleStructure.test.ts`.
  - **One-way dependencies:** `routes/controller → service → repository`. Services never touch Express; controllers never query Drizzle directly.
- **Naming:**
  - Classes: `PascalCase` + layer (`ProductsService`). Interfaces: no `I` prefix (`AuthContext`).
  - Functions: `camelCase`; `create…` / `build…` for factories and builders.
  - Constants & env vars: `SCREAMING_SNAKE_CASE` with time-unit suffixes (`*_MS`, `*_MINUTES`, `*_DAYS`).
  - Enums: `as const` tuple + `z.enum` / DB `CHECK` — **never** TypeScript `enum`.
  - Zod schemas: `<thing>Schema`, `<operation>Request`. Errors: `<Reason>Error`.
  - Repository methods: `findById`, `find<What>By<Key>`, `create`, `list`. DI names: `camelCase` of class.
  - Imports: `@/` outside the current folder, `./` inside, no extension (in CJS/Bundler packages).

### Frontend (`apps/web`)

- **Top-level layout:** `src/{app,modules,shared,infrastructure,theme,assets}` + `src/main.tsx`; tests live in `tests/{unit,e2e,fixtures}` (never inside `src/`).
- **Naming:**
  - **Components, layouts, pages, views, and context providers are `PascalCase`** (`Name/Name.tsx` + `index.ts`, `pages/NamePage/NamePage.tsx` + `index.ts`, `views/OrderCard.tsx`, `NameProvider/NameProvider.tsx` + `index.ts`).
  - **Every other file is `camelCase`** before the first dot, with role words part of the name (`*Api.ts`, `*Queries.ts`, `*Mapper.ts`, `*Model.ts`, `*Schema.ts`, `*Store.ts`, `*Handlers.ts`, `*Fixtures.ts`, `use*.ts(x)` — never dotted like `order.schema.ts`).
  - **Folders:** module folders under `src/modules/` are `kebab-case` (`agent-credentials/`); component/page/layout/provider folders are `PascalCase`; role folders are lowercase (`pages/`, `views/`, `components/`, `layouts/`, `api/`, `types/`, `schemas/`, `hooks/`, `context/`, `utils/`, `styles/`, `mocks/`, `routes/`).
  - Use `git mv` for case-only renames so Linux CI stays consistent.
- **Import & boundary rules (enforced by `apps/web/eslint.config.mjs` & `apps/web/tests/unit/tooling/frontendStructure.test.ts`):**
  1. **One-way dependencies:** `app` → `modules` → `shared`, `infrastructure`, `theme`.
  2. **Modules are closed:** import another module only through its public `index.ts` (`@/modules/<other>`); `app` may also import `routes/` and `mocks/`. Register new modules in `BUSINESS_MODULES` in `apps/web/eslint.config.mjs`.
  3. **All imports use `@/`** with no relative paths (`./`, `../`) or file extensions.
  4. **Import component/page/layout/provider folders by folder** from outside (`@/shared/components/IdentifierChip`), and by full `@/` file path inside the folder.
  5. **Domain code stays in its module**; only generic code (and multi-module API calls in `shared/api/`) lives in `shared/`.
