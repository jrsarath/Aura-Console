# Changelog

All notable changes to **Aura Console** are documented in this file.

## [3.0.0] — Clean-Room Release

### Added
- **Control Plane (`@aura/api`):**
  - Five isolated HTTP surfaces (`GET /`, `/admin/**`, `/api/admin/**`, `/api/agent/**`, `/aura/**`).
  - M1–M2: Cookie + session-bound CSRF auth, NIST password policy, exponential login lockout, strict 3-role RBAC (`viewer`, `operator`, `admin`), self-scoped session management (★5), PostgreSQL trigger-enforced append-only audit log (★6), and streaming audit export (★7).
  - M4–M5: Product catalogue, hardware revisions, manufacturing profiles, manufacturing batches, atomic `publicDeviceId` minting, write-once hardware identity (MAC/eFuse), CSV bulk import (★10), and unified cross-domain device timeline (★9).
  - M6–M9: Streaming firmware downloads, quarantined firmware binary upload (★22), ECDSA P-256 signing & deep verification, immutable artifacts, release readiness checklist (★18), and version-verified OTA delivery control plane.
  - M10–M12: SHA-256 hashed agent bearer credentials with TTL caps, atomic `FOR UPDATE SKIP LOCKED` job claiming, read-only `--dry-run` plan endpoint (★19), non-terminal `failed` + derived 30-min `stale` flag (★13), and honest-state `MatterManufacturingCredential` evidence.
  - M14–M17: Matter identity lifecycle (fail-closed `issueRequested` audit, compare-and-set issuance, zero fallback on `production`), `@aura/matter-codec` (spec-verified Base-38 QR & 11-digit Verhoeff manual pairing codes), XML-sanitized SVG Label Studio with offline QR rendering & ★14 all-or-nothing batch print, and operator-recorded Matter commissioning with mandatory `outcome_unknown` reconciliation.
  - M18–M20: Unauthenticated ESP32 diagnostics ingestion with clock-skew protection & derived fleet health, PostgreSQL advisory-locked retention workers, opt-in loopback Prometheus metrics (★20), global capability-filtered search (★8), and `aura doctor` host preflight CLI (★16).
- **Execution Plane (`@aura/manufacturing-agent`):**
  - Zero-framework Node CLI with `execFile`-only subprocess execution, local `TargetLock`, `0o700` job directories, `mock` / `esptool` / 7-step `esp-matter` providers, exponential backoff with jitter on transient `5xx`/network errors, 10-point `--preflight`, and symlink-safe `--cleanup`.
- **Operations Dashboard (`@aura/web`):**
  - Industrial SaaS design system with `tabular-nums`, tonal dual-encoded `<StatusBadge>`, light/charcoal-dark themes, compact/comfortable density toggle (★17), `⌘K` global search palette (★8), three-zone live Operations Overview, and code-split Vite bundles.
- **Security & Tooling:**
  - Automated module-structure (`moduleStructure.test.ts`), frontend-boundary (`frontendStructure.test.ts`), and 100% admin RBAC route-coverage (`routeAuthCoverage.test.ts`) test suites.
  - Hardened production `Dockerfile` (`tini`, non-root `node` user), `docker-compose.yml` (`full` profile), OpenAPI 3.1 generation, and operations/security runbooks.
