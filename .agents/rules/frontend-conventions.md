# Frontend Structure & Naming Conventions (`apps/web`)

All code in `apps/web` MUST strictly follow these conventions (also documented in `docs/engineering/frontend-guidelines.md`).

## File Naming

**Components and context providers are `PascalCase`. Every other file is `camelCase`.**

| Kind | Name | Example |
| --- | --- | --- |
| Component, layout | `Name/Name.tsx` + `index.ts` | `DataTable/DataTable.tsx` |
| Page (route entry) | `pages/NamePage/NamePage.tsx` + `index.ts` | `DevicesPage/DevicesPage.tsx` |
| Page view or sub-view | `PascalCase`, one per file in `views/` | `views/DeviceCrossDomainCards.tsx` |
| Context provider | `NameProvider/NameProvider.tsx` + `index.ts` (including hooks that read it) | `ThemeProvider/ThemeProvider.tsx` |
| Component CSS | `Name.module.css` beside the component | `DataTable.module.css` |
| Module-wide CSS | `camelCase`, in `styles/` | `devices.module.css` |
| Theme styles | `*.styles.ts` | `brandSurface.styles.ts` |
| Hook | `use*.ts(x)` | `useDeviceFilters.ts` |
| Store | `*Store.ts` | `notificationStore.ts` |
| Backend calls | `*Api.ts` | `adminApi.ts` |
| TanStack Query hooks | `*Queries.ts` | `authQueries.ts` |
| Response mapper | `*Mapper.ts` | `usersMapper.ts` |
| View types, status lists | `*Model.ts` | `deviceModel.ts` |
| Form validation and values | `*Schema.ts` | `deviceFormSchema.ts` |
| Mocks | `*Handlers.ts`, `*Fixtures.ts` | `devicesHandlers.ts` |
| Utilities, constants | named for what they hold | `cn.ts`, `paths.ts` |
| Unit test | component name, or `camelCase` for a behaviour (in `tests/unit/`) | `App.test.tsx`, `signInFlow.test.tsx` |
| E2E test | `*.spec.ts` (in `tests/e2e/`) | `devices.spec.ts` |

- **Folders:** module folders under `src/modules/` are `kebab-case` (`agent-credentials/`), component/page/layout/provider folders are `PascalCase`, and role folders are lowercase (`pages/`, `views/`, `components/`, `layouts/`, `api/`, `types/`, `schemas/`, `hooks/`, `context/`, `utils/`, `styles/`, `mocks/`, `routes/`).
- **Suffixes:** only the part before the first dot follows the casing rule. Role words are part of the name: `orderSchema.ts`, not `order.schema.ts`.
- **Exceptions:** tool-fixed filenames (`README.md`, `vite.config.ts`, `package.json`, shadcn primitives in `src/shared/components/ui/`).
- **Identifiers:** components are `PascalCase`, hooks are `useX`, and constants are `UPPER_SNAKE_CASE`.
- **Case-only renames:** always use `git mv` on macOS/Windows so Linux CI sees the exact casing.

## Directory Layout

- `src/app/` — shell: `App/`, router, app layouts (`layouts/`), app-level components (`components/`), app-level pages (`pages/`)
- `src/modules/<kebab-case>/` — one folder per business capability; create role subfolders only when needed
- `src/shared/` — generic code: `api/`, `components/` (including shadcn `ui/`), `layouts/`, `context/`, `hooks/`, `utils/`, `types/`, `constants/`
- `src/infrastructure/` — API client (`api/`), authentication, configuration, i18n, logging
- `src/theme/` — `index.css`, `ThemeProvider/`
- `src/assets/` — static assets
- `src/main.tsx` — entry point
- `tests/unit/`, `tests/e2e/`, `tests/fixtures/` — all tests live outside `src/`

## Import & Boundary Rules (Enforced by ESLint & Vitest)

1. **Dependencies go one way:** `app` → `modules` → `shared`, `infrastructure`, `theme`.
2. **Modules are closed:** a module imports another only through its public `index.ts` (`@/modules/<other>`). `app` may import a module only via its `index.ts`, `routes/`, or `mocks/`. Register every new module in `BUSINESS_MODULES` in `apps/web/eslint.config.mjs`.
3. **All imports use `@/`** (mapped to `src/`), with no relative paths (`./`, `../`) or file extensions.
4. **Component, page, layout, and provider folders are imported by folder** from outside (`@/shared/components/IdentifierChip`). Files inside the folder (including its `index.ts`) import each other by full `@/` file path (`@/shared/components/IdentifierChip/IdentifierChip`).
5. **Domain code stays in its module**, even when several modules use it. Only generic code moves to `shared/`, plus backend calls shared by more than one module (`shared/api/`).

Automated checks: `apps/web/eslint.config.mjs` (import & boundary rules) and `apps/web/tests/unit/tooling/frontendStructure.test.ts` (folder layout, naming, and `BUSINESS_MODULES` sync).
