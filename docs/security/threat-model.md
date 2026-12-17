# Security Threat Model (STRIDE Summary) — Aura Console v3

| Surface | Path | Trust Boundary | Primary Controls |
| --- | --- | --- | --- |
| 1. Health | `GET /` | Public | Empty `200 OK`, zero metadata leakage |
| 2. Web UI | `GET /admin/**` | Public SPA | Strict CSP, `X-Frame-Options: DENY`, zero `localStorage` tokens |
| 3. Admin API | `/api/admin/**` | Authenticated Operator | `HttpOnly` + `SameSite=Strict` session cookie, session-bound `X-CSRF-Token`, Origin allowlist, server-authoritative RBAC, exponential login lockout, fail-closed audit on signing & Matter issuance, append-only PostgreSQL audit trigger |
| 4. Agent API | `/api/agent/**` | Manufacturing Bench | SHA-256 hashed bearer token, uniform `401`, isolated from operator CSRF/RBAC, per-agent report rate limit, forbidden specification key firewall on both planes, zero hardware secrets persisted on control plane |
| 5. Device API | `/aura/**` | Unauthenticated ESP32 | Per-IP rate limits, path containment (`realpath`), non-enumerating `202 { recorded: false }` on unknown devices, version-verified OTA confirmation, unauthenticated trust-level tagging on diagnostics |
