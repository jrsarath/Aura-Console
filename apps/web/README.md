# Aura OTA — Operations Dashboard

Internal web UI for managing the firmware fleet. Served by the Express API at **`/admin`** and backed
by the admin API at **`/api/admin`**. See [`../docs/webui-design.md`](../docs/webui-design.md) for the
design, threat model and roadmap.

## Running it

```bash
npm install

# Development: Vite on :5173, proxying /api to the API on :3000
npm run dev          # (or `npm run web:dev` from the repo root)

# Production bundle, written to web/dist and then served by Express at /admin
npm run build        # (or `npm run web:build`)
```

The API must be running for anything to work: `npm run dev` in the repo root, plus MongoDB. Create an
account first if you have not:

```bash
npm run create-admin -- --email=you@example.com
```

Signing needs a key: `npm run signing:generate-key`.

## Tests

```bash
npm test             # Vitest, single run
npm run test:watch
npm run test:coverage
npm run lint         # ESLint (includes the React hooks rules)
npm run typecheck
```

`fetch` is stubbed at the network boundary rather than the `api` module, so the real request layer —
cookies, CSRF header, error mapping — is exercised by the tests.

## Layout

```
src/
  components/ui/     shadcn primitives — GENERATED, never hand-edited
  components/app/    composition layer built on the primitives
  components/providers/  query client + session/auth providers
  features/<area>/   one directory per screen
  hooks/             shared hooks
  lib/               api client, formatting, query client, error helpers
  routes/            route table and the auth guard
  test/              setup and the render/stub harness
  types/             API contract types
```

## Conventions

These are enforced by review and by `AGENTS.md`; a deviation is a bug, not a style preference.

- **Never edit `src/components/ui/**`.** Those files are generated shadcn components. Compose them in
  `components/app/**` or a feature, and customise through `className`, `variant`, or the design tokens
  in `src/index.css`. If a change appears to require editing a primitive, the answer is a wrapper or a
  new token. `npx shadcn@latest add <component>` keeps working, because `components.json` is checked in.
- **All HTTP goes through `src/lib/api.ts`.** It is the only place that sets `credentials: 'same-origin'`,
  reads the CSRF cookie into the `X-CSRF-Token` header, and converts non-2xx responses into a typed
  `ApiError`. Calling `fetch` from a component is how those guarantees get lost.
- **Server state is TanStack Query.** No `useEffect` fetching. Query keys are arrays whose first element
  is the resource name, e.g. `['firmwares', { page, device }]`.
- **Capability checks are presentation only.** `CapabilityGate` and `useAuth().can` decide what to
  render; the server authorises every request independently. Never treat a hidden control as a security
  boundary.
- **Client-side validation is a convenience.** react-hook-form + zod give immediate feedback; the server
  re-validates everything with class-validator DTOs.
- **No credentials in `localStorage`.** The session is an HttpOnly cookie. The CSRF cookie is readable by
  design and is not a credential on its own.

## Notes for whoever picks this up

- The SPA is served at `/admin` in production and at `/` in development. The router derives its basename
  from `import.meta.env.BASE_URL`, so both work from one route table.
- Vite emits hashed assets under `/admin/assets`, which Express serves with an immutable cache header.
  `index.html` is always `no-store`, so a deploy is picked up on the next page load.
- Nothing in the shipped bundle is inline: the server sends `script-src 'self'`, so an inline script or
  style would simply be blocked. `style-src` allows `'unsafe-inline'` because Radix positions popovers
  with inline style attributes.
- Pages are code-split, so the initial download is the shell and the sign-in screen only.
- The dashboard has no feature for uploading or deleting firmware yet, because the API does not expose
  those operations. No disabled buttons are shown for them.
- `durationMs` in the download log is always empty: the OTA controller does not pass it through. Do not
  present it as meaningful until that changes.
