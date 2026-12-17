# Module Development Guidelines — Aura Console

Authoritative code structure, naming, and test layout conventions enforced across Aura Console
backend and shared packages (`apps/api`, `apps/manufacturing-agent`, `packages/*`).
For the frontend app (`apps/web`), see [`docs/engineering/frontend-guidelines.md`](frontend-guidelines.md).

## 1. Project Layout (`apps/api`)

```text
apps/api/
├── src/
│   ├── main.ts                    process entry: env → app → listen → shutdown
│   ├── app.module.ts              root NestJS composition
│   ├── bootstrap/                 HTTP composition: middleware order, headers, pipes, filters
│   ├── config/env.schema.ts       the ONLY place that reads process.env
│   ├── common/                    shared by all modules, zero business rules
│   │   └── auth/ errors/ http/ middleware/ openapi/ types/ utils/
│   ├── infrastructure/            adapters to external systems
│   │   ├── database/ logger/ rate-limit/ storage/
│   │   └── integrations/<system>/ one folder per external system
│   └── modules/<module>/          one business capability each
├── scripts/<tool>/                seeds and dev/operator CLIs (new scripts live here, not src/)
└── tests/
    ├── unit/<area>/               unit tests (<subject>.test.ts)
    ├── integration/               integration tests (<feature>.int.test.ts)
    ├── e2e/                       end-to-end tests (<feature>.e2e.test.ts)
    ├── contracts/                 adapter contract suites (<port>.contract.ts)
    └── helpers/                   shared test harnesses & Testcontainers fixtures
```

## 2. Module Structure

```text
src/modules/<module>/
├── <module>.module.ts             NestJS module wiring
├── <module>.routes.ts             route declarations (if separated from controller)
├── <module>.controller.ts         <Module>Controller: HTTP in/out only
├── <module>.service.ts            <Module>Service: business rules, no Express/HTTP types
├── <module>.repository.ts         <Module>Repository: the ONLY database access
├── <module>.schema.ts             Drizzle table schema / Zod contracts + inferred types
├── <module>.dto.ts                request/response DTOs (whitelist + forbidNonWhitelisted)
├── <module>.types.ts              types not inferred from a schema
├── <module>.errors.ts             module-specific error classes
├── <module>.mapper.ts             DB row → DTO mappers
├── <module>.policy.ts             security/business policy rules & state machines
├── <module>.audit.ts              audit event helpers/definitions
├── <module>.utils.ts              small module-only helpers
└── <purpose>.ts                   other helpers, no kind suffix (e.g. layout.ts, templates/)
```

### Structural Rules

- **Create only what you need.** Do not create empty placeholder files (e.g., `health` has no repository).
- **One file of each kind per module**, at the module's top level and named `<module>.<kind>.ts`.
  If a second service or repository seems necessary, either extend the existing file or split into a
  separate module (e.g., `auth` vs `users`).
- **One-way dependencies:** `routes/controller → service → repository`. Services must never import
  Express request/response objects; controllers must never query Drizzle directly.
- **New capability = new module.** Add a new module for a capability with its own resources; extend an
  existing module for another operation on the same resource.
- **Automated enforcement:** `apps/api/tests/unit/tooling/moduleStructure.test.ts` fails `pnpm test`
  whenever the one-file-per-kind, `camelCase` (no `kebab-case` inside projects), or `apps/web/src/modules` rule is broken.

## 3. File Naming

| Item | Pattern | Example |
| --- | --- | --- |
| Monorepo workspaces (`apps/*`, `packages/*`) | `kebab-case` | `apps/manufacturing-agent`, `packages/matter-codec` |
| Source files inside projects | `camelCase.ts` / `camelCase.tsx` (no hyphens) | `connectionString.ts`, `commandPalette.tsx` |
| Module files | `<module>.<kind>.ts` | `agentCredentials.repository.ts` |
| Folders inside projects | `camelCase`, plural where natural; frontend uses `modules/` | `modules/agentCredentials`, `apps/web/src/modules/devices` |
| Unit tests | `tests/unit/<area>/<subject>.test.ts` | `products.service.test.ts` |
| Large test subjects | `<subject>.<flow>.test.ts` | `auth.service.signIn.test.ts` |
| Integration tests | `tests/integration/<feature>.int.test.ts` | `firmwareOta.int.test.ts` |
| End-to-end tests | `tests/e2e/<feature>.e2e.test.ts` | `provisioning.e2e.test.ts` |
| Contract suites | `tests/contracts/<port>.contract.ts` | `signer.contract.ts` |

## 4. Names Inside Files

| Item | Pattern | Example |
| --- | --- | --- |
| Classes | `PascalCase` + layer | `ProductsService`, `ProductsRepository` |
| Interfaces | no `I` prefix | `AuthContext`, `ProductRecord` |
| Functions | `camelCase`; `create…` / `build…` for factories & builders | `createRateLimiter`, `buildSpec` |
| Constants & env vars | `SCREAMING_SNAKE_CASE`; time units as env suffix | `SESSION_TTL_MINUTES`, `TOOL_TIMEOUT_MS` |
| Enums | `as const` tuple + `z.enum` / `CHECK` — **never** TS `enum` | `USER_ROLES` |
| Zod schemas | `<thing>Schema`, `<operation>Request` | `productSchema`, `createProductRequest` |
| Errors | `<Reason>Error` | `InvalidTransitionError` |
| Repository methods | `findById`, `find<What>By<Key>`, `create`, `list` | `findByCode`, `findByTokenHash` |
| DI names | `camelCase` of the class | `productsService` |
| Imports | `@/` outside the current folder, `./` inside, no extension (CJS/Bundler) | `@/common/http/route` |
