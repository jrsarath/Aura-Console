# Frontend Guidelines — Aura Console (`apps/web`)

Authoritative file structure, naming, and import boundary conventions enforced in `apps/web`.

## 1. File Naming

**Components and context providers are `PascalCase`. Every other file is `camelCase`.**

| Kind | Name | Example |
| --- | --- | --- |
| Component, layout | `Name/Name.tsx` + `index.ts` | `DataTable/DataTable.tsx` |
| Page (route entry) | `pages/NamePage/NamePage.tsx` + `index.ts` | `DevicesPage/DevicesPage.tsx` |
| Page view or sub-view | `PascalCase`, one per file in `views/` | `views/DeviceCrossDomainCards.tsx` |
| Context provider | `NameProvider/NameProvider.tsx` + `index.ts`, including the hooks that read it | `ThemeProvider/ThemeProvider.tsx` |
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
| Unit test | component name, or `camelCase` for a behaviour | `App.test.tsx`, `signInFlow.test.tsx` |
| E2E test | `*.spec.ts` | `devices.spec.ts` |

- **Folders:** module folders are `kebab-case` (`agent-credentials/`), component/page/layout/provider folders are `PascalCase`, and role folders are lowercase (`pages/`, `views/`, `components/`, `layouts/`, `api/`, `types/`, `schemas/`, `hooks/`, `context/`, `utils/`, `styles/`, `mocks/`, `routes/`).
- **Suffixes:** only the part before the first dot follows the casing rule. Role words are part of the name: `deviceSchema.ts`, not `device.schema.ts`.
- **Exceptions:** names fixed by tools stay as they are (`README.md`, `vite.config.ts`, `package.json`, shadcn primitives in `src/shared/components/ui/`).
- **Identifiers:** components are `PascalCase`, hooks are `useX`, and constants are `UPPER_SNAKE_CASE`.
- **Casing on macOS/Windows:** always use `git mv` for case-only renames so Linux CI stays consistent.

## 2. Module Structure

Create a folder only when there is something to put in it.

```text
src/modules/devices/
├── README.md
├── index.ts                  # public API; required when other modules or app import from it
├── routes/
│   └── index.ts              # route objects, with lazy-loaded pages
├── pages/
│   └── DevicesPage/
│       ├── index.ts
│       ├── DevicesPage.tsx   # route component: data, URL state, handlers
│       └── views/
│           ├── DevicesView.tsx
│           └── deviceColumns.tsx
├── components/               # used by 2+ pages, or exported to other modules
│   └── DeviceStatusBadge/
│       ├── index.ts
│       └── DeviceStatusBadge.tsx
├── layouts/                  # used only by this module's pages
├── api/
│   ├── devicesApi.ts
│   └── devicesQueries.ts
├── types/
│   └── deviceModel.ts
├── schemas/
│   └── deviceFormSchema.ts
├── hooks/
├── context/
├── utils/                    # messages, options, formatting; no validation
├── styles/
│   └── devices.module.css
└── mocks/
    ├── index.ts
    ├── deviceFixtures.ts
    └── devicesHandlers.ts
```

## 3. Around the Modules

```text
apps/web/
├── src/
│   ├── app/              # shell: App, router, app layouts, app-level components & pages
│   ├── modules/          # one kebab-case folder per business capability
│   ├── shared/           # generic code: api, components (incl. ui/), layouts, context,
│   │                     #   hooks, utils, types, constants
│   ├── infrastructure/   # API client, authentication, configuration, i18n, logging
│   ├── theme/            # index.css, ThemeProvider
│   ├── assets/
│   └── main.tsx
└── tests/
    ├── unit/             # mirrors src/ by area and module
    ├── e2e/
    └── fixtures/
```

## 4. Import & Boundary Rules

1. **Dependencies go one way:** `app` → `modules` → `shared`, `infrastructure`, `theme`.
2. **Modules are closed:** a module imports another only through its `index.ts` (`@/modules/<other>`). `app` can also import `routes/` and `mocks/`.
3. **Imports use `@/`** (mapped to `src/`), with no relative paths (`./`, `../`) or file extensions.
4. **Component, page, layout, and provider folders are imported by folder** from outside (`@/shared/components/IdentifierChip`). Files inside the folder import each other by full `@/` file path (`@/shared/components/IdentifierChip/IdentifierChip`).
5. **Domain code stays in its module**, even when several modules use it. Only generic code moves to `shared/`, plus backend calls used by more than one module (`shared/api/`).

## 5. Automated Enforcement

- **ESLint (`apps/web/eslint.config.mjs`):** enforces Rules 1–3 via `restrictImports` and `BUSINESS_MODULES`. When adding a new module under `src/modules/`, add its folder name to `BUSINESS_MODULES`.
- **Vitest (`apps/web/tests/unit/tooling/frontendStructure.test.ts`):** enforces top-level layout, `kebab-case` module folders, `BUSINESS_MODULES` sync, `PascalCase` component/page/layout/provider folders with `<Name>.tsx` + `index.ts`, `camelCase` non-component files, and no tests inside `src/`.
