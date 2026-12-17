# `@aura/web` — Aura Console Operations Dashboard

Vite 6 + React 19 + TanStack Router/Query + Tailwind v4 + shadcn/ui operations console served same-origin under `/admin/**`.

## Architecture
- `src/app/` — Router, `AppShell`, `CommandPalette` (`⌘K`), live three-zone `OverviewPage`.
- `src/modules/<module>/` — Closed business modules imported only through their `index.ts` barrel.
- `src/shared/` — Generic components (`StatusBadge`, `IdentifierChip`, `OneTimeSecretDialog`, `ui/`).
- `src/infrastructure/` — Cookie + `X-CSRF-Token` `adminFetch` client (zero `localStorage` tokens).
- `src/theme/` — Industrial light/dark themes + compact/comfortable density toggle (`ThemeProvider`).

Enforced by `apps/web/eslint.config.mjs` and `tests/unit/tooling/frontendStructure.test.ts`.
