# Backup & Restore Runbook — Aura Console v3

## Coordinated Snapshot Procedure
Because firmware binaries (`FIRMWARE_DIR`) and signing keys (`keys/`) live on disk while metadata and SHA-256 digests live in PostgreSQL, always capture a coordinated timestamped backup:

1. **PostgreSQL:** `pg_dump --format=custom --file=aura-${TS}.dump "$DATABASE_URL"`
2. **Firmware directory:** `tar -czf aura-firmwares-${TS}.tar.gz "$FIRMWARE_DIR"`
3. **Signing key (encrypted offline archive):** archive `SIGNING_KEY_PATH` separately with offline KMS/GPG encryption.

## Restore Drill Checklist
1. Restore PostgreSQL into a clean database with `pg_restore`.
2. Extract `FIRMWARE_DIR` and restore `SIGNING_KEY_PATH` (`chmod 0600`).
3. Run `pnpm --filter @aura/api cli:doctor`.
4. Verify deep integrity on a released firmware artifact via `GET /api/admin/firmware-releases/:id/readiness`.
