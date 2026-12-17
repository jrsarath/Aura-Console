<p align="center">
  <img src="assets/aura.svg" alt="Aura IoT" width="380" />
</p>

<h1 align="center">Aura Console</h1>

<p align="center">
  <strong>Device Lifecycle, Factory Provisioning, Matter Identity &amp; Cryptographic OTA Control Plane for the Aura IoT Ecosystem</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Matter-1.2%2B-0F172A?style=for-the-badge" alt="Matter 1.2+" />
  <img src="https://img.shields.io/badge/NestJS-11-E0234E?style=for-the-badge&logo=nestjs&logoColor=white" alt="NestJS 11" />
  <img src="https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-336791?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Turborepo-Monorepo-FA5142?style=for-the-badge&logo=turborepo&logoColor=white" alt="Turborepo" />
</p>

---

**Aura Console** is the operations, manufacturing, and fleet management platform built for **Aura IoT** smart-home hardware — including [**Aura Climate**](https://github.com/jrsarath/Aura-Climate) and [**Aura Control**](https://github.com/jrsarath/Aura-Control). It manages every unit from factory bench flashing and Matter attestation through box-label printing, ECDSA-signed over-the-air (OTA) firmware rollouts, and live field diagnostics — with strict separation between the web control plane and local USB manufacturing benches.

---

## Table of Contents

- [Table of Contents](#table-of-contents)
- [Aura IoT Ecosystem](#aura-iot-ecosystem)
- [Overview \& Architecture](#overview--architecture)
- [Key Capabilities](#key-capabilities)
- [Five Isolated HTTP Surfaces](#five-isolated-http-surfaces)
- [Non-Negotiable Engineering Invariants](#non-negotiable-engineering-invariants)
- [Monorepo Workspaces](#monorepo-workspaces)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [1. Clone \& Install Dependencies](#1-clone--install-dependencies)
  - [2. Start PostgreSQL 16](#2-start-postgresql-16)
  - [3. Configure Environment Files](#3-configure-environment-files)
  - [4. Build, Migrate \& Bootstrap Admin](#4-build-migrate--bootstrap-admin)
  - [5. Verify Readiness \& Start Development Servers](#5-verify-readiness--start-development-servers)
  - [Full-Stack Docker Deployment](#full-stack-docker-deployment)
- [Factory Provisioning \& Manufacturing Agent](#factory-provisioning--manufacturing-agent)
- [Matter Identities, Onboarding Codes \& Label Studio](#matter-identities-onboarding-codes--label-studio)
- [Cryptographic Firmware Signing \& OTA Updates](#cryptographic-firmware-signing--ota-updates)
- [CLI Reference](#cli-reference)
  - [Control Plane (`@aura/api`)](#control-plane-auraapi)
  - [Manufacturing Agent (`@aura/manufacturing-agent`)](#manufacturing-agent-auramanufacturing-agent)
- [Testing \& Quality Gates](#testing--quality-gates)
- [Project Structure](#project-structure)
- [Documentation Index](#documentation-index)
- [Related Projects](#related-projects)
- [License](#license)

---

## Aura IoT Ecosystem

Aura Console is the control plane behind the **Aura IoT** open-source Matter hardware family:

| Project | Hardware & Role | What Aura Console Manages |
| :--- | :--- | :--- |
| [**Aura Climate**](https://github.com/jrsarath/Aura-Climate) | **Matter Ambient Indoor Climate Monitor**<br/>ESP32-C6 / ESP32 · Sensirion SHT40 (temp/humidity) · ScioSense ENS160 (AQI/TVOC/eCO₂) · 3.7" E-Paper SPI display · WS2812 RGB commissioning LED · Dual-bank OTA | Product catalogue & revision profiles · Factory partition flashing (`esp-matter-mfg-tool`) · Matter QR & 11-digit manual setup codes · Enclosure/box SVG label printing · ECDSA-signed OTA rollouts · Field diagnostics & check-ins |
| [**Aura Control**](https://github.com/jrsarath/Aura-Control) | **8-Channel Matter Smart Relay & Wall-Switch Controller**<br/>ESP32-C6 / ESP32 · 8× active-low relays · External toggle/momentary wall-switch inputs · Relay identification pulsing · WS2812 RGB LED · Dual-bank OTA | Unit serial & hardware MAC/eFuse binding · Bench provisioning jobs & evidence capture · Commissioning verification tracking · Multi-channel firmware release readiness · Fleet OTA progress & tamper-evident audit logs |
| **Aura Console** *(this repo)* | **Control Plane · Operations UI · Manufacturing Agent**<br/>NestJS 11 · React 19 · PostgreSQL 16 · Standalone Node CLI | End-to-end device lifecycle, RBAC operator console, isolated USB bench execution, cryptographic signing, and fleet telemetry |

---

## Overview & Architecture

Aura Console enforces strict physical and runtime separation across three planes so that **no web server ever touches USB hardware or stores device attestation secrets**:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                        OPERATIONS DASHBOARD (@aura/web)                      │
│          Vite 6 + React 19 + TanStack Router/Query + Tailwind v4             │
│       Served same-origin at /admin/** · Cookie + X-CSRF-Token auth only      │
└────────────────────────────────────┬─────────────────────────────────────────┘
                                     │ HTTPS  /api/admin/**
                                     ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                          CONTROL PLANE (@aura/api)                           │
│            NestJS 11 + Express 5 + Drizzle ORM + PostgreSQL 16               │
│   • Catalogue, Devices, Matter Identities, Label Studio, Releases, Rollouts  │
│   • ECDSA P-256 Firmware Signing · Quarantined Uploads · Append-Only Audit   │
│   • HARD CONSTRAINT: Never spawns hardware tools or opens USB/serial ports   │
└──────────────┬──────────────────────────────────────────────┬────────────────┘
               │ HTTPS  /api/agent/**                         │ HTTP/S  /aura/**
               │ (SHA-256 Bearer Token)                       │ (Rate-limited Device API)
               ▼                                              ▼
┌─────────────────────────────────────────┐   ┌────────────────────────────────┐
│   EXECUTION PLANE (Local Bench Only)    │   │     DEPLOYED AURA FLEET        │
│       @aura/manufacturing-agent         │   │                                │
│  • Zero framework, zero DB, zero HTTP   │   │  • Aura Climate (SHT40/ENS160) │
│  • execFile only · TargetLock · 0o700   │   │  • Aura Control (8-Ch Relays)  │
│  • Secrets stay on local bench disk     │   │  • Signed OTA pull & reporting │
│                 │ USB Serial            │   │  • Live diagnostics check-ins  │
│                 ▼                       │   └────────────────────────────────┘
│     ESP32-C6 / ESP32-S3 / ESP32         │
│    (esptool · esp-matter-mfg-tool)      │
└─────────────────────────────────────────┘
```

---

## Key Capabilities

- **Product Catalogue & Device Registry:** Manage product families (e.g., `AURA-CLIMATE`, `AURA-CONTROL`), hardware revisions, server-minted public device IDs (`<PRODUCT>-000001`), serial numbers, and write-once hardware identities (MAC / eFuse).
- **Manufacturing Agent & Provisioning Pipeline:** Queue hardware provisioning jobs from the control plane and execute them on isolated local benches with `TargetLock` mutual exclusion, `execFile`-only subprocesses, and 7-step `esp-matter` flashing & verification.
- **Matter 1.x Identity & Onboarding Codes:** Generate standard-compliant Base-38 Matter QR payloads (`MT:...`) and 11-digit Verhoeff-checked manual pairing codes via `@aura/matter-codec`, bound to unit hardware identity with cascading supersession on revoke.
- **Commissioning Tracking:** Track real commissioning sessions, controller verification, and evidence artifacts separately from factory provisioning and credential records.
- **Label Studio & Batch Printing:** Author XML-sanitized SVG box/enclosure label templates with live QR and device-field bindings, and record immutable print-batch history.
- **Cryptographic Firmware Signing & OTA Control:** Upload firmware binaries into quarantine, sign releases with ECDSA P-256 (`0600` key), verify release-readiness checklists, and roll out staged OTA updates to the field with version-verified device reporting.
- **Live Fleet Diagnostics & Check-Ins:** Ingest device health reports, firmware versions, uptime, Wi-Fi/Thread RSSI, and diagnostic payloads over `/aura/**`, surfaced in real time on the Operations Dashboard.
- **Security & Tamper-Evident Audit:** Cookie + session-bound `X-CSRF-Token` + `Origin` + server-authoritative RBAC for operators; SHA-256 hashed Bearer tokens for bench agents; PostgreSQL-triggered append-only `audit_logs` and structured Pino logging.

---

## Five Isolated HTTP Surfaces

| Surface | Path Prefix | Authentication & Controls |
| :--- | :--- | :--- |
| **1. Health** | `GET /` | None (`200 OK`, empty body — zero metadata leakage) |
| **2. Web UI** | `GET /admin/**` | Static SPA shell (same-origin, strict CSP, zero `localStorage` tokens) |
| **3. Admin API** | `/api/admin/**` | `HttpOnly` + `SameSite=Strict` session cookie + session-bound `X-CSRF-Token` + `Origin` allowlist + RBAC (prefix-isolated `401`) |
| **4. Agent API** | `/api/agent/**` | SHA-256 hashed Bearer token (isolated from operator CSRF/RBAC; uniform `401`) |
| **5. Device API** | `/aura/**` | Unauthenticated by design for ESP32 OTA pulls, OTA result reporting, and diagnostics check-ins (per-IP rate-limited) |

---

## Non-Negotiable Engineering Invariants

1. **Strict Identity Separation:** Never conflates internal UUIDv7 `id`, server-minted `publicDeviceId` (`<PRODUCT>-000001`), `serialNumber`, write-once `hardwareIdentity` (MAC/eFuse), and `MatterIdentity`.
2. **Honest-State / Non-Fabrication:** Mock/development runs never claim `manufacturing_verified`, `chainVerified: true`, or `controller_verified`. Selecting unavailable `production` providers or controllers fails closed with `503` — zero silent fallbacks.
3. **Control Plane Is Not an HSM:** Private keys, Matter passcodes, discriminators, SPAKE2+ verifiers, certificate bytes, IPKs, NOCs, and plaintext tokens are **never** persisted in PostgreSQL. A dual-plane forbidden-key firewall blocks shell/executable keys in provisioning specifications.
4. **Non-Destructive Lifecycle & Append-Only Audit:** Catalogue, device, artifact, release, attempt, and print records are never hard-deleted. `audit_logs` is guarded by a PostgreSQL trigger rejecting `UPDATE`/`DELETE`.
5. **Provisioning ≠ Commissioning ≠ Credential Record:** All three domains remain strictly decoupled across schemas, state machines, and UI workflows.

---

## Monorepo Workspaces

| Workspace | Path | Description |
| :--- | :--- | :--- |
| **`@aura/api`** | [`apps/api`](apps/api/README.md) | NestJS 11 + Express 5 + PostgreSQL 16 (Drizzle ORM, 28 tables) + Zod + Pino control plane |
| **`@aura/web`** | [`apps/web`](apps/web/README.md) | Vite 6 + React 19 + TanStack Router/Query + Tailwind v4 + shadcn/ui operations dashboard |
| **`@aura/manufacturing-agent`** | [`apps/manufacturing-agent`](apps/manufacturing-agent/README.md) | Zero-framework local bench CLI (`mock`, `esptool`, `esp-matter` 7-step flow) |
| **`@aura/contracts`** | `packages/contracts` | Closed domain taxonomies, RBAC capability matrix, error codes, state machines, and forbidden-key firewall |
| **`@aura/matter-codec`** | [`packages/matter-codec`](packages/matter-codec/README.md) | Pure zero-dependency Matter 1.x Base-38 QR & 11-digit Verhoeff manual pairing code encoder/decoder |

---

## Getting Started

### Prerequisites

- **Node.js 20.19+** (Node 22 LTS recommended) and **pnpm 12+** (`corepack enable`)
- **Docker** (for PostgreSQL 16 and Testcontainers integration tests)
- *(Optional, for hardware benches)* `esptool.py` and `esp-matter-mfg-tool` on the local manufacturing workstation

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/jrsarath/Aura-Console.git
cd Aura-Console
pnpm install
```

### 2. Start PostgreSQL 16

```bash
docker compose up -d postgres
```

### 3. Configure Environment Files

```bash
cp apps/api/.env.example apps/api/.env
cp apps/manufacturing-agent/.env.example apps/manufacturing-agent/.env
```

All critical environment variables are validated fail-fast at startup via Zod (`apps/api/src/config/env.schema.ts`).

### 4. Build, Migrate & Bootstrap Admin

```bash
pnpm build
pnpm --filter @aura/api db:migrate
pnpm --filter @aura/api cli:signing-generate-key
pnpm --filter @aura/api cli:create-admin --email admin@aura.local --name "Local Admin"

# Optional: seed realistic demo products, devices, and telemetry (dev only)
pnpm --filter @aura/api db:seed
```

### 5. Verify Readiness & Start Development Servers

```bash
pnpm --filter @aura/api cli:doctor
pnpm dev
```

- **Operations Dashboard:** `http://localhost:5173/admin`
- **Control Plane API:** `http://localhost:3010`

### Full-Stack Docker Deployment

```bash
docker compose --profile full up -d --build
```

---

## Factory Provisioning & Manufacturing Agent

The `@aura/manufacturing-agent` runs strictly on the local factory bench workstation with zero database, zero HTTP server, and zero framework dependencies:

1. **Mint an agent credential** from the Control Plane CLI (or Operations Dashboard):
   ```bash
   pnpm --filter @aura/api cli:create-agent --name "bench-01"
   ```
2. **Verify bench toolchain & live token auth** before touching hardware:
   ```bash
   pnpm --filter @aura/manufacturing-agent start -- --toolchain
   pnpm --filter @aura/manufacturing-agent start -- --preflight
   ```
3. **Dry-run a job plan** or **execute continuously** against connected Aura Climate / Aura Control ESP32 units:
   ```bash
   pnpm --filter @aura/manufacturing-agent start -- --dry-run --job=<job-id>
   pnpm --filter @aura/manufacturing-agent start -- --once
   pnpm --filter @aura/manufacturing-agent start
   ```
4. **Clean up expired bench job directories** safely (symlink-checked, `0o700` isolated):
   ```bash
   pnpm --filter @aura/manufacturing-agent start -- --cleanup --days=14          # dry-run
   pnpm --filter @aura/manufacturing-agent start -- --cleanup --apply --days=14  # apply
   ```

See [`docs/manufacturing/bench-setup.md`](docs/manufacturing/bench-setup.md) and [`docs/manufacturing/hil-checklist.md`](docs/manufacturing/hil-checklist.md) for the complete 7-step `esp-matter` bench workflow.

---

## Matter Identities, Onboarding Codes & Label Studio

- **`@aura/matter-codec`** implements the Matter 1.x Base-38 QR payload (`MT:...`) and 11-digit Verhoeff manual pairing code specification with zero external dependencies.
- **Hardware-Bound Identities:** Matter identities bind to a device's immutable MAC/eFuse hardware identity; revoking an identity cascades supersession to its onboarding assets.
- **Label Studio:** Design enclosure and packaging labels in XML-sanitized SVG templates (binding QR payloads, manual setup codes, serial numbers, and product SKUs) and track every printed batch in PostgreSQL.

---

## Cryptographic Firmware Signing & OTA Updates

1. **Quarantined Upload:** Firmware binaries (`.bin`) for Aura Climate or Aura Control are uploaded into quarantine, hashed (`SHA-256`), and validated before promotion.
2. **ECDSA P-256 Signing:** Releases are cryptographically signed using the control plane's `0600` ECDSA P-256 key (`cli:signing-generate-key`).
3. **Release Readiness & Staged Rollouts:** Operators verify release readiness checklists and target cohorts or specific units.
4. **Device Pull & Honest Verification:** Deployed ESP32 devices check `/aura/**` for available signed updates, flash the inactive dual-bank OTA partition, reboot, and report back their verified running firmware version.

---

## CLI Reference

### Control Plane (`@aura/api`)

| Command | Purpose |
| :--- | :--- |
| `pnpm --filter @aura/api db:generate --name=<name>` | Generate a new Drizzle SQL migration |
| `pnpm --filter @aura/api db:migrate` | Apply pending PostgreSQL migrations |
| `pnpm --filter @aura/api db:seed` | Seed development demo data (refuses `NODE_ENV=production`) |
| `pnpm --filter @aura/api cli:create-admin` | Create or update a bootstrap admin operator |
| `pnpm --filter @aura/api cli:create-agent` | Mint, rotate, revoke, or list manufacturing agent credentials |
| `pnpm --filter @aura/api cli:signing-generate-key` | Generate ECDSA P-256 firmware signing key (`0600`) |
| `pnpm --filter @aura/api cli:doctor` | Run host pre-flight checks (env, Postgres, firmware dir, key mode, web dist) |
| `pnpm --filter @aura/api openapi:generate` | Regenerate OpenAPI 3.1 specs in `apps/api/openapi/` |

### Manufacturing Agent (`@aura/manufacturing-agent`)

| Command | Purpose |
| :--- | :--- |
| `pnpm --filter @aura/manufacturing-agent start` | Daemon mode (polls control plane with exponential backoff & graceful shutdown) |
| `... -- --once` | Claim and execute at most one waiting job, then exit |
| `... -- --job=<id>` | Claim and execute a specific job ID |
| `... -- --dry-run --job=<id>` | Fetch read-only job plan and validate specification without touching silicon |
| `... -- --toolchain` | Probe local `esptool.py` and `esp-matter-mfg-tool` versions |
| `... -- --preflight` | Run 10-point non-destructive bench readiness & live token auth check |
| `... -- --cleanup [--apply] [--days=N]` | Dry-run (or apply) symlink-safe cleanup of expired local bench job dirs |

---

## Testing & Quality Gates

```bash
pnpm lint         # ESLint across all 5 workspaces (including frontend module-boundary rules)
pnpm typecheck    # Strict TypeScript checking across all 5 workspaces
pnpm build        # Full production build (contracts, matter-codec, api, web, manufacturing-agent)
pnpm test         # Vitest unit suites + PostgreSQL 16 Testcontainers integration suites
```

Structural guardrails enforced automatically in CI:
- `apps/api/tests/unit/tooling/moduleStructure.test.ts` — enforces one-file-per-kind & `camelCase` backend module conventions
- `apps/api/tests/unit/security/routeAuthCoverage.test.ts` — enforces 100% RBAC capability coverage across all admin routes
- `apps/web/tests/unit/tooling/frontendStructure.test.ts` — enforces closed frontend modules and `@/` import boundaries

---

## Project Structure

```text
Aura-Console/
├── assets/
│   └── aura.svg                        # Aura IoT wordmark banner (light & dark mode aware)
├── apps/
│   ├── api/                            # @aura/api — NestJS 11 control plane & Drizzle migrations
│   │   ├── drizzle/                    # 6 PostgreSQL migrations (28 tables + append-only audit)
│   │   ├── openapi/                    # Generated OpenAPI 3.1 specifications
│   │   ├── src/                        # config/, common/, infrastructure/, modules/ (M0–M20)
│   │   └── tests/                      # Unit, security, tooling & Testcontainers integration tests
│   ├── web/                            # @aura/web — React 19 + Tailwind v4 + shadcn/ui dashboard
│   │   ├── src/                        # app/, modules/, shared/, infrastructure/, theme/, assets/
│   │   └── tests/                      # Unit & frontend boundary structure tests
│   └── manufacturing-agent/            # @aura/manufacturing-agent — Standalone local bench CLI
│       ├── src/                        # Zero-framework runner, TargetLock, mock/esptool/esp-matter
│       └── tests/                      # Security firewall, retry & runner unit tests
├── packages/
│   ├── contracts/                      # @aura/contracts — Shared taxonomies, RBAC & security rules
│   └── matter-codec/                   # @aura/matter-codec — Zero-dep Matter QR & Verhoeff codec
├── docs/                               # Architecture specsheet, plans, ops, security & bench guides
├── docker-compose.yml                  # PostgreSQL 16 + optional full-stack deployment profile
├── Dockerfile                          # Multi-stage production container image
└── CHANGELOG.md                        # Release history
```

---

## Documentation Index

- **Specifications & Plans:** [`docs/aura-console-specsheet.md`](docs/aura-console-specsheet.md) · [`docs/implementation-plan.md`](docs/implementation-plan.md) · [`docs/refinement-plan.md`](docs/refinement-plan.md)
- **Engineering Standards:** [`AGENTS.md`](AGENTS.md) · [`docs/engineering/module-development-guidelines.md`](docs/engineering/module-development-guidelines.md) · [`docs/engineering/frontend-guidelines.md`](docs/engineering/frontend-guidelines.md)
- **Operations & Security:** [`docs/operations/deployment.md`](docs/operations/deployment.md) · [`docs/operations/backup-restore.md`](docs/operations/backup-restore.md) · [`docs/security/threat-model.md`](docs/security/threat-model.md)
- **Manufacturing Bench:** [`docs/manufacturing/bench-setup.md`](docs/manufacturing/bench-setup.md) · [`docs/manufacturing/hil-checklist.md`](docs/manufacturing/hil-checklist.md)
- **Release History:** [`CHANGELOG.md`](CHANGELOG.md)

---

## Related Projects

- [**Aura Climate**](https://github.com/jrsarath/Aura-Climate) — Open-source Matter ambient indoor climate monitor (ESP32-C6/ESP32, SHT40, ENS160, 3.7" E-Paper)
- [**Aura Control**](https://github.com/jrsarath/Aura-Control) — Open-source 8-channel Matter smart relay & wall-switch controller (ESP32-C6/ESP32, 8× relays, external switch inputs)

---

## License

This project is licensed under the [MIT License](LICENSE) © 2026 [Sarath "Delta" Singh](https://github.com/jrsarath).

---

Made in Kolkata with ❤️
