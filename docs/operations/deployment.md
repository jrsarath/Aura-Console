# Deployment Runbook — Aura Console v3

## 1. Pre-Deployment Checklist
1. Build all workspaces: `pnpm build`.
2. Provision PostgreSQL 16 and verify network access from the API host.
3. Mount persistent volumes for `FIRMWARE_DIR`, `LOG_DIR`, and `keys/` (`chmod 0700` on `keys/`, `chmod 0600` on `firmware-signing.pem`).
4. Run `pnpm --filter @aura/api db:migrate` as a one-shot pre-rollout job.
5. Run `pnpm --filter @aura/api cli:doctor` and confirm `"ok": true`.

## 2. Production Environment Variables
- `NODE_ENV=production`
- `DATABASE_URL=postgresql://<user>:<pass>@<host>:5432/aura_console`
- `COOKIE_SECURE=true` (enforced in production)
- `ADMIN_ALLOWED_ORIGINS=https://console.example.com`
- `TRUST_PROXY=1` (when behind nginx/reverse proxy)
- `WORKERS_ENABLED=true` (PostgreSQL advisory locks ensure single-instance execution across replicas)

## 3. Reverse Proxy (nginx)
- Proxy `GET /`, `GET /admin/**`, `/api/admin/**`, `/api/agent/**`, and `/aura/**` to the API upstream.
- Disable response buffering (`proxy_buffering off`) on `/aura/**` for streaming ESP32 OTA downloads with 300s read/send timeouts.
- Enforce TLS 1.2+ with HSTS on all public listeners.
