# Aura Console — Clean-Room Technical Specification Sheet

**Project Name:** Aura Console (`aura-console`)  
**Document Purpose:** Standalone, implementation-independent engineering specification enabling a clean-room rebuild from scratch while preserving all domain invariants, wire contracts, security boundaries, and roadmap alignment.  
**Target Domain:** End-to-end IoT device lifecycle, product catalogue, factory manufacturing & provisioning, Matter identity/onboarding/commissioning tracking, cryptographic firmware signing, OTA delivery control plane, and fleet diagnostics for ESP32 / Matter connected devices.

---

## 1. System Overview & Architectural Principles

### 1.1 Vision & Scope
**Aura Console** is the authoritative control plane and internal operations dashboard for managing Aura connected hardware from product definition through factory manufacturing, Matter attestation and label printing, external commissioning tracking, signed OTA firmware distribution, and field health diagnostics.

### 1.2 Architectural Separation: Control Plane vs. Execution Plane
The system is strictly split into two independent runtime planes plus a web operations UI:

1. **Control Plane (API Server):**
   - Stores intent, configuration, identity metadata, firmware releases, deployments, jobs, evidence, and audit logs.
   - Authenticates operators and bench agents, enforces RBAC, signs firmware binaries, serves unauthenticated device OTA/report endpoints, and renders SVG labels.
   - **Hard Constraint:** The API server **never** spawns external tool subprocesses, opens serial/USB ports, runs `esptool`/`esp-matter-mfg-tool`/`idf.py`, or transmits executable commands, arguments, shell strings, or local filesystem paths in provisioning job specifications.
2. **Execution Plane (Manufacturing Agent):**
   - A standalone, stateless CLI/worker process running on factory bench machines with zero database access and zero HTTP server.
   - Polls the control plane over HTTP/HTTPS with a bearer token, validates typed job specifications, executes locally configured hardware toolchains directly via `execFile` (never a shell), keeps all generated commissioning/attestation secrets on local bench disk, and reports bounded public outcomes and cryptographic digests back to the control plane.
3. **Operations Dashboard (Web SPA):**
   - Served under `/admin/**` (same-origin with the API). Capability-gated UI for operators, viewers, and administrators. Hiding UI controls is strictly ergonomic; server-side capability enforcement is authoritative.

### 1.3 Five Distinct HTTP Surfaces
A clean-room implementation MUST preserve strict separation across five HTTP surfaces:

| Surface | Path Prefix | Authentication | Primary Consumer |
| --- | --- | --- | --- |
| **Health** | `GET /` | None | Load balancers / liveness probes (`200 OK`, empty body) |
| **Web UI** | `GET /admin/**` | None (static SPA shell + hashed assets) | Operator browsers |
| **Admin API** | `/api/admin/**` | Session cookie + session-bound CSRF + Origin check + per-route RBAC capability | Operations dashboard |
| **Agent API** | `/api/agent/**` | Hashed Bearer Token (isolated from operator RBAC/CSRF) | Manufacturing Agent processes |
| **Device API** | `/aura/**` | None (unauthenticated by design for deployed ESP32 HTTP OTA compatibility) | Field ESP32 devices |

### 1.4 Core System Invariants
1. **Strict Identity Separation:** The following five identifiers are distinct concepts and MUST NEVER be conflated, derived from one another, or treated as secrets:
   - Internal database primary key (`id`)
   - Public device identifier (`publicDeviceId`, e.g., `AURS-000001`, minted from `Product.code` + atomic monotonic per-product sequence)
   - Manufacturer serial number (`serialNumber`)
   - Physical hardware identity (`hardwareIdentity.macAddress`, `hardwareIdentity.efuseId`)
   - Matter attestation identity (`MatterIdentity`) and operational Matter node/fabric identity (owned by external controllers)
2. **Honest-State / Non-Fabrication Principle:**
   - An HTTP `200` firmware download proves only that bytes were streamed — never that a specific unit fetched, flashed, or booted the image.
   - A `FirmwareRelease` approves firmware; it does not deliver it. An `OtaDeployment` requests delivery; only a device report (or explicit admin override) updates `Device.currentFirmwareReleaseId`.
   - Provisioning completion or `MatterIdentity` issuance never marks a unit as `commissioned` or `ready`.
   - Production providers, production onboarding codes, physical hardware verification, and external controller verification MUST fail closed when unavailable — never silently fall back to development/mock fixtures, never fabricate "green" badges, and never offer override env flags (e.g., no `MANUFACTURING_HARDWARE_VERIFIED=true`).
3. **Control Plane Is Not an HSM ("Database Is Not a Secret Store"):**
   - The database MUST NEVER store DAC/PAI/PAA private keys, Matter setup passcodes, discriminators, SPAKE2+ verifiers/salts, certificate PEM/DER bytes, Matter fabric IPKs, NOCs, operational private keys, controller tokens, plaintext passwords, plaintext session tokens, or plaintext agent tokens.
   - All request DTOs MUST reject unknown fields (`forbidNonWhitelisted`) so secret fields cannot sneak into documents.
   - Only opaque single-path-segment references (`^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`) and SHA-256 digests cross from bench to control plane.
4. **Non-Destructive Lifecycle:** Catalogue records, physical units, firmware artifacts, releases, attempts, commissioning records, and print jobs are never hard-deleted. Entities transition to `inactive`, `retired`, `superseded`, `revoked`, or `cancelled`.

### 1.5 Permanent Non-Goals (Out of Scope by Design)
- **Not an ERP / Inventory / Warehouse / CRM / RMA system:** No stock quantities, `plannedQuantity`, `availableQuantity`, pricing, or warehouse tracking. `ManufacturingBatch` is purely a traceability grouping with a derived `deviceCount`.
- **Not a Matter Controller:** Never executes PASE/CASE commissioning protocols over BLE/Wi-Fi/Thread, never issues operational NOCs/ICACs, never joins fabrics, never stores fabric IPKs.
- **Not a Physical Printer Driver:** Outputs print-ready vector SVG artifacts; physical spooling is external.
- **Not an Unbounded Telemetry/APM Platform:** Diagnostics is bounded operational health monitoring with a 30-day rolling event TTL.
- **No Ecosystem Conflation:** Non-Matter ecosystems (e.g., ESP RainMaker) are never modeled as subtypes of Matter.

---

## 2. Core Domain Model & Data Specifications

The system spans 10 domain areas and 28 persistent entities (collections/tables).

### 2.1 Domain Relationship Overview
```text
Product ──► HardwareRevision ──► ManufacturingProfile ──► ManufacturingBatch ──► Device
                  │                       │                                        │
                  ▼                       ▼                                        ├──► ProvisioningJob ──► ProvisioningAttempt
          FirmwareArtifact ──► FirmwareRelease ──► OtaDeployment ──► OtaAttempt    │         │
                  │                                                       │        │         ▼
              Signature                                        POST /aura/ota-result    MatterManufacturingCredential
                                                                          │        │
                                                                          ▼        ├──► MatterIdentity ──► MatterOnboardingAsset ──► LabelPrintJob (◄── LabelTemplate)
                                                     Device.currentFirmwareReleaseId├──► CommissioningSession ──► CommissioningAttempt (──► MatterFabric)
                                                                                   └──► DeviceHealthReport + DeviceDiagnosticEvent (30d TTL)
```

### 2.2 Auth, Signing, Downloads & Audit Entities

| Entity | Core Fields | Uniqueness & Indexes | Lifecycle & Invariants |
| --- | --- | --- | --- |
| **User** | `email` (lowercase), `name` (≤120), `passwordHash` (excluded from default selects), `role` (`viewer` \| `operator` \| `admin`), `status` (`active` \| `disabled`), `failedLoginAttempts`, `lockedUntil`, `lastLoginAt`, `passwordChangedAt`, timestamps | Unique `email` | `active` ↔ `disabled`. Cannot change own role or disable self (`400`). Cannot demote/disable last active `admin` (`409`). Any role, status, or password change revokes all active sessions for that user. |
| **Session** | `tokenHash` (SHA-256), `csrfTokenHash` (SHA-256), `userId`, `expiresAt`, `absoluteExpiresAt`, `lastSeenAt`, `ip`, `userAgent` (≤512), `revokedAt`, timestamps | Unique `tokenHash`; TTL index on `expiresAt`; index `(userId, revokedAt)` | Active until `revokedAt` set or `expiresAt`/`absoluteExpiresAt` passed. Idle `expiresAt` slides (throttled to ≤1 DB write/60s), hard-capped at `absoluteExpiresAt`. |
| **AuditLog** | `actorUserId`, `actorEmail` (denormalized), `action` (closed enum of ~70+ actions), `result` (`success` \| `failure`), `targetType`, `targetId`, `ip`, `userAgent`, `requestId`, `metadata` (sanitized JSON), `createdAt` | Indexes `(createdAt DESC)`, `(actorUserId, createdAt DESC)`, `(action, createdAt DESC)` | Append-only; no update/delete API. Metadata recursively strips sensitive keys (`/pass\|secret\|token\|cookie\|authorization\|api[-_]?key\|credential\|session\|private[-_]?key\|hash/i`, depth ≤3, ≤50 keys/items, strings ≤512 chars). Fail-open by default; **fail-closed** on `firmware.sign` and `matterIdentity.issueRequested`. |
| **Download** | `device` (OTA namespace), `hardwareRevision`, `filename`, `version`, `clientIp`, `userAgent`, `headers` (allowlisted only), `size`, `durationMs`, `status` (`success` \| `failed`), `errorMessage`, `createdAt` | Indexes `device`, `(createdAt DESC)`, `(device, hardwareRevision, createdAt DESC)` | Append-only, best-effort on `/aura/**`. Only 6 allowlisted diagnostic headers persisted (`accept`, `accept-encoding`, `content-type`, `range`, `if-none-match`, `x-request-id`, ≤200 chars each). |
| **Signature** | `firmwareId` (`base64url(storageKey)`), `relativePath` (≤1024), `algorithm` (`ecdsa-p256-sha256`), `keyFingerprint` (SHA-256 of SPKI public key), `signatureB64`, `artifactSha256` (64 hex), `size`, `signedByUserId`, `signedByEmail`, `createdAt` | Unique `(firmwareId, keyFingerprint)`; index `(createdAt DESC)` | Supports multi-key history. Refuses re-signing an already validly signed `(firmwareId, keyFingerprint, artifactSha256)` (`409`). Upserts when existing signature is stale. |

### 2.3 Product Catalogue (Configuration Layer)

| Entity | Core Fields | Uniqueness & Indexes | Lifecycle & Invariants |
| --- | --- | --- | --- |
| **Product** | `code` (uppercase `^[A-Za-z][A-Za-z0-9]{1,7}$`, 2–8 chars), `name` (≤120), `slug` (derived lowercase ≤80), `description` (≤2000), `status` (`active` \| `inactive`), `matterVendorId` (1..65535), timestamps | Unique `code`, unique `slug` (both permanently reserved even when inactive) | `active` ↔ `inactive`. `code` and `slug` are immutable after creation (`400` if sent in update). |
| **HardwareRevision** | `productId`, `code` (uppercase ≤32), `name`, `chip` (≤32), `flashSize` (bytes, 1..1 GiB), `partitionScheme` (≤64), `espIdfVersion` (≤40), `espMatterVersion` (≤40), `active` (bool), timestamps | Unique `(productId, code)` | `active: true` ↔ `false`. `productId` and `code` are immutable (`400`). Parent `Product` must exist. |
| **ManufacturingProfile** | `productId`, `hardwareRevisionId`, `name` (≤120), `description`, `provisioningProvider` (lowercase slug ≤64), `firmwareReference` (`{ device, hardwareRevision, filename }`), `matter` (`{ vendorId, productId, deviceType, credentialProvider }`), `tooling` (`{ espIdfVersion, espMatterVersion }`), `commissioning` (`{ discriminatorMode, passcodeMode }` ∈ `random` \| `fixed` \| `derived`), `espMatter` (`{ credentialProfile }` ∈ `mock` \| `development` \| `production` default `development`, `manufacturingPartitionLabel`), `active`, timestamps | Unique `(productId, hardwareRevisionId, name)`; index `hardwareRevisionId` | `active: true` ↔ `false`. `productId` & `hardwareRevisionId` immutable; `hardwareRevision.productId === productId` enforced (`400`). Nested sections replaced wholesale on PATCH (`null` clears). `firmwareReference` is all-or-nothing. Zero secret fields permitted. |

### 2.4 Physical-Unit Layer

| Entity | Core Fields | Uniqueness & Indexes | Lifecycle & Invariants |
| --- | --- | --- | --- |
| **ManufacturingBatch** | `code` (uppercase ≤64), `name`, `notes` (≤2000), `productId`, `hardwareRevisionId`, `manufacturingProfileId`, `firmwareReference`, `status`, timestamps | Unique `code`; indexes `(createdAt DESC)`, `(productId, createdAt DESC)` | Transitions: `draft → active \| cancelled`; `active → completed \| cancelled`; `completed` and `cancelled` are terminal (`409` on invalid transition). `code`, `productId`, `hardwareRevisionId`, `manufacturingProfileId` immutable. Parent consistency enforced (`400`). `deviceCount` is always derived. |
| **DeviceSequence** | `productId`, `lastSequence` (uint), `createdAt` | Unique `productId` | Atomic `$inc` per product to mint 6-digit zero-padded `publicDeviceId` (`<CODE>-000001` .. `<CODE>-999999`). Gaps allowed; never reset or decremented. |
| **Device** | `publicDeviceId` (`^[A-Z][A-Z0-9]{1,7}-\d{6}$`), `serialNumber` (uppercase ≤64), `productId`, `hardwareRevisionId`, `manufacturingProfileId`, `manufacturingBatchId`, `status`, `provisioningStatus` (`not_started` \| `pending` \| `completed` \| `failed`), `commissioningStatus` (`not_started` \| `available` \| `pending` \| `commissioning` \| `commissioned` \| `failed` \| `outcome_unknown`), `hardwareIdentity` (`{ macAddress (lowercase EUI-48), efuseId (uppercase 12/16 hex) }`), `currentFirmware` (legacy OTA ref), `currentFirmwareReleaseId`, `manufacturingCredentialId`, `matterIdentityId`, timestamps | Unique `publicDeviceId`; **partial unique** (non-null string) on `serialNumber`, `hardwareIdentity.macAddress`, `hardwareIdentity.efuseId`; indexes on `productId`, `manufacturingBatchId`, `status`, `currentFirmwareReleaseId` | **Status Ladder:** `registered → provisioning_ready \| retired`; `provisioning_ready → provisioned \| registered \| retired`; `provisioned → verified \| provisioning_ready \| retired`; `verified → ready \| provisioned \| retired`; `ready → retired`; `retired` is terminal and immutable (`409` on any mutation except idempotent re-retire). `publicDeviceId`, `productId`, `hardwareRevisionId` immutable. `manufacturingProfileId`, `manufacturingBatchId`, `serialNumber` only editable in `registered` (`409` afterward). `hardwareIdentity` fields are write-once. Lookup by `:id` MUST test `publicDeviceId` regex **before** UUID/ObjectId parsing (12-char IDs like `AURA5-000001` can collide with 12-byte ObjectId parsers). Setting `currentFirmwareReleaseId` requires `released` status, product/revision match, and deep valid signature. |

### 2.5 Firmware Domain

| Entity | Core Fields | Uniqueness & Indexes | Lifecycle & Invariants |
| --- | --- | --- | --- |
| **FirmwareArtifact** | `filename` (≤255), `storageKey` (relative path ≤255), `sha256` (64 lowercase hex), `sizeBytes`, `deviceTarget`, `hardwareTarget`, `build` (`{ espIdfVersion, espMatterVersion, gitRevision, builtAt }`), `source` (`import`), `createdAt` | Unique `sha256`, unique `storageKey`; indexes `(createdAt DESC)`, `(deviceTarget, createdAt DESC)` | Immutable once imported. Validated via `realpath` containment inside `FIRMWARE_DIR`, `.bin` extension allowlist, 2- or 3-segment path (`<device>/<file>.bin` or `<device>/<rev>/<file>.bin`). SHA-256 and size computed server-side (`expectedSha256` mismatch → `409`). **Signing state is always derived, never stored:** `unsigned`, `signed`, `stale` (`signature_digest_mismatch`), `invalid` (`artifact_bytes_changed`, `signature_invalid`, `artifact_file_missing`, `signing_key_unavailable`). |
| **FirmwareRelease** | `productId`, `version` (`MAJOR.MINOR.PATCH[-prerelease]`, ≤64), `name`, `channel` (`stable` \| `beta` \| `development`), `status`, `artifactId`, `hardwareRevisionIds[]`, `releaseNotes` (≤4000), `releasedAt`, `retiredAt`, timestamps | Unique `(productId, version, channel)`; indexes on `productId`, `status`, `channel`, `hardwareRevisionIds`, `artifactId` | Transitions: `draft → testing \| retired`; `testing → draft \| released \| retired`; `released → retired`; `retired` is terminal. Identity fields (`version`, `channel`, `artifactId`, `hardwareRevisionIds`) frozen outside `draft` (`409`). All `hardwareRevisionIds` must belong to `productId`. Promoting `testing → released` requires deep on-disk readiness verification (`ready: true`); otherwise fails with `409` listing all blocking reasons (`artifact_missing`, `artifact_file_missing`, `artifact_bytes_changed`, `unsigned`, `signature_stale`, `signature_invalid`, `incompatible_hardware`). |

### 2.6 OTA Delivery Control Plane

| Entity | Core Fields | Uniqueness & Indexes | Lifecycle & Invariants |
| --- | --- | --- | --- |
| **OtaDeployment** | `deviceId`, `firmwareReleaseId`, `status`, `terminal` (bool), `requestedAt`, `requestedByUserId/Email`, `awaitingConfirmationAt`, `completedAt`, `failedAt`, `cancelledAt`, `cancelledByEmail`, `attemptCount` (atomic `$inc`), timestamps | **Partial unique** `{ deviceId: 1 }` where `terminal: false` (max 1 live deployment per device); indexes on `deviceId`, `firmwareReleaseId`, `status`, `createdAt` | Transitions: `requested → awaiting_confirmation \| succeeded \| failed \| cancelled`; `awaiting_confirmation → succeeded \| failed \| cancelled`; `failed → requested` (explicit operator retry, resets `terminal: false`); `succeeded`/`cancelled` terminal. No `active` state. Creation & retry re-prove delivery gate (device not retired, release `released`, product/revision compatible, deep signature ready). |
| **OtaAttempt** | `deploymentId`, `deviceId`, `firmwareReleaseId`, `attemptNumber`, `status`, `terminal`, `startedAt`, `completedAt`, `httpDelivery` (`{ downloadId: null, servedAt }`), `deviceReport` (`{ result, runningVersion, errorCode, errorMessage, reportedAt }`), `error` (`{ code ≤40, message ≤300 }`), timestamps | **Partial unique** `{ deviceId: 1 }` where `terminal: false`; unique `(deploymentId, attemptNumber)` | Transitions: `started → delivered \| reported_success \| reported_failure \| failed`; `delivered → reported_success \| reported_failure \| failed`. Immutable once terminal. `httpDelivery.downloadId` is always `null` while `/aura/**` is unauthenticated/uncorrelated. A `success` report with mismatched `runningVersion` closes attempt as `failed` (`version_mismatch`) without updating `Device.currentFirmwareReleaseId`. |

### 2.7 Provisioning Control Plane & Manufacturing Evidence

| Entity | Core Fields | Uniqueness & Indexes | Lifecycle & Invariants |
| --- | --- | --- | --- |
| **ProvisioningJob** | `deviceId`, `manufacturingProfileId`, `manufacturingBatchId`, `firmwareReleaseId`, `providerId`, `status`, `terminal`, `requestedAt`, `requestedByUserId/Email`, `claimedAt`, `claimedByAgentId`, `startedAt`, `completedAt`, `failedAt`, `cancelledAt`, `cancelledByEmail`, `attemptCount`, `lastError`, timestamps | **Partial unique** `{ deviceId: 1 }` where `terminal: false`; indexes on `deviceId`, `status`, `manufacturingBatchId`, `manufacturingProfileId` | Transitions: `requested → claimed \| cancelled`; `claimed → running \| failed \| cancelled`; `running → succeeded \| failed \| cancelled`; `failed → requested \| cancelled`; `succeeded`/`cancelled` terminal. **`failed` is non-terminal (`terminal: false`)** so the failed job keeps holding the unit until explicit retry or cancel. Creation & retry require `device.status === 'provisioning_ready'`, active matching profile, and optional release `released` + deeply ready. Specification is resolved live and checked against `SPECIFICATION_FORBIDDEN_KEYS`. |
| **ProvisioningAttempt** | `provisioningJobId`, `deviceId`, `attemptNumber`, `status` (`started` \| `succeeded` \| `failed`), `terminal`, `agentId`, `startedAt`, `completedAt`, `result` (`agentId`, `provisionedAt`, `macAddress`, `efuseId`, `firmwareReleaseId`, `toolVersions`, `diagnostics` ≤2000, optional `manufacturing`), `error` (`code`, `message` ≤300, `diagnostics`), timestamps | **Partial unique** `{ deviceId: 1 }` where `terminal: false`; unique `(provisioningJobId, attemptNumber)` | Immutable once terminal. Operator cancellation closes live attempt as `failed` with `CANCELLED` (excluded from agent-reportable error codes). Duplicate agent reports return idempotent `recorded: false`. Validates MAC/eFuse and refuses to overwrite existing device identity (`IDENTITY_CONFLICT`). |
| **AgentCredential** | `agentId` (`^[a-z0-9][a-z0-9._-]{1,63}$`), `name` (≤120), `tokenHash` (SHA-256 of 256-bit CSPRNG token), `status` (`active` \| `revoked`), `expiresAt` (`null` = no expiry), `lastSeenAt`, `lastRotatedAt`, `revokedAt`, `revokedByEmail`, `createdByEmail`, timestamps | Unique `agentId`, unique `tokenHash`; indexes `(status, createdAt DESC)`, `expiresAt` | Effective status derives `expired` from `expiresAt < now`. Plaintext token shown **once** on create/rotate; no read-back route. Rotation replaces hash in place immediately (zero overlap window). |
| **MatterManufacturingCredential** | `deviceId`, `provisioningJobId`, `provisioningAttemptId`, `provider`, `credentialProfile` (`mock` \| `development` \| `production`), `status` (`recorded` \| `failed`), `current` (bool), `toolVersion`, `vendorId`, `productId`, `deviceType`, `manufacturingPartitionLabel`, opaque single-segment references (`credentialReference`, `commissioningDataReference`, `artifactReference`), `attestation` (`{ kind: development\|none, reference }`), `custody` (`agent-local` \| `none`), `verification` (`status`, `method`, `detail`, `checkedAt` [server-stamped], `steps[]`), `hardwareVerification` (**derived**: `mock_only` \| `software_tested` \| `hardware_tested` \| `manufacturing_verified`), `toolchain` (basenames + compatibility verdict), `target` (agentId, targetId digest, connectionType, basename label), `artifacts[]` (type, ref, sizeBytes, sha256), `preWriteIdentity`, `postWriteIdentity`, `error`, `recordedByEmail`, `recordedAt`, `supersededAt`, timestamps | **Partial unique** `{ deviceId: 1 }` where `current: true`; indexes on `deviceId`, `provisioningJobId`, `status`, `hardwareVerification` | Rework creates a new `current: true` record and marks prior `current: false`, `supersededAt`. Written exclusively by agent reports (no admin write capability). Viewers see only reference-free `ManufacturingCredentialSummary` on `Device`; operators read full record via `manufacturing-credentials:read`. |

### 2.8 Matter Identity, Commissioning & Onboarding Entities

| Entity | Core Fields | Uniqueness & Indexes | Lifecycle & Invariants |
| --- | --- | --- | --- |
| **MatterIdentity** | `deviceId`, `status`, `identityType` (`unbound` \| `device_attestation`), `current` (bool), `supersedesId`, `supersededAt`, `matter` (snapshotted VID/PID/deviceType), `deviceSerialNumber`, `hardwareBinding` (snapshotted MAC/eFuse), `provider`, `providerVersion`, `credentialProfile`, `credentialKind` (`none` \| `dac`), `credentialReference`, `credentialVersion` (≥1), `certificateSerial`, `issuerReference`, `attestation` (`{ dacReference, paiReference, paaReference }`), `issuedAt`, `issuedByEmail`, `sourceJobId`, `sourceAttemptId`, `verification` (`status`: `not_verified` \| `structural_only` \| `self_consistent` \| `chain_verified`, `method`, `chainVerified`, `steps[]`), `lastError`, `createdByEmail`, `registeredBy` (`operator` \| `provisioning`), timestamps | **Partial unique** `{ deviceId: 1 }` where `current: true`; partial `certificateSerial`; indexes on `deviceId`, `status`, `(provider, status)`, `credentialReference` | Transitions: `registered → failed \| credential_issued \| superseded \| revoked`; `failed → failed \| credential_issued \| superseded \| revoked`; `credential_issued → verified \| superseded \| revoked`; `verified → superseded \| revoked`; `superseded`/`revoked` terminal. Registration requires unit to have read hardware identity (MAC or eFuse). Editable only before issuance (`409` after). Replacement requires `supersedeCurrent: true`. Provisioning success auto-registers (`registered`) but never auto-issues. Conditional DB update (`credentialKind: 'none'`) prevents double issuance persistence. |
| **CommissioningSession** | `deviceId`, `publicDeviceId`, `matterIdentityId`, `matterIdentitySnapshot`, `status`, `terminal`, `controllerId`, `fabricReference`, `requestedAt`, `requestedByEmail`, `startedAt`, `completedAt`, `failedAt`, `cancelledAt`, `lastError`, `currentAttemptId`, `attemptCount`, `reconciled`, `reconciledAt`, `reconciledByEmail`, `reconciliationNotes`, `evidence` (`sourceType`: `operator_recorded` \| `controller_verified` \| `test_fixture`, `result`, `controllerReference`, `fabricReference`, `nodeReference`, `verificationMethod`, `notes`), timestamps | **Partial unique** `{ deviceId: 1 }` where `terminal: false`; indexes on `deviceId`, `status`, `createdAt` | Transitions: `requested → ready_for_external_commissioning \| commissioning \| cancelled`; `ready_for_external_commissioning → commissioning \| cancelled`; `commissioning → succeeded \| failed \| outcome_unknown \| cancelled`; `failed → requested` (retry); `outcome_unknown → succeeded \| failed` (reconcile only); `succeeded`/`cancelled` terminal. Requires non-retired, provisioned device with current issued `MatterIdentity` and no unreconciled `outcome_unknown` session. Never mutates `Device.status` or firmware. |
| **CommissioningAttempt** | `sessionId`, `deviceId`, `attemptNumber`, `status` (`started` \| `succeeded` \| `failed` \| `outcome_unknown` \| `cancelled`), `terminal`, `controllerId`, `fabricReference`, `startedAt`, `completedAt`, `failureCode`, `boundedError`, `evidence`, timestamps | Unique `(sessionId, attemptNumber)`; index `(deviceId, createdAt DESC)` | Immutable once terminal; retry appends a new attempt. |
| **MatterFabric** | `controllerId`, `externalReference`, `displayName`, `fabricType` (`development` \| `production` \| `test`), `status` (`active` \| `archived`), `firstObservedAt`, `lastObservedAt`, `metadata`, timestamps | Unique `(controllerId, externalReference)`; index `(status, createdAt DESC)` | Reference-only (zero secrets/IPK/NOCs). Auto-upserted when a commissioning session succeeds with a `fabricReference`. |
| **MatterOnboardingAsset** | `deviceId`, `publicDeviceId`, `matterIdentityId`, `assetKind` (`qr_code` \| `manual_pairing_code`), `payload`, `formattedCode`, `isTestFixture`, `sourceProvider`, `implementationVersion`, `status`, `validationResult` (`valid`, `validatedAt`, `method`, `errors[]`), `metadata` (VID/PID/deviceType/discriminator/discoveryCapabilities/customFlow), `blockedReason`, `supersededAt`, `supersedesId`, `revokedAt`, `revokedBy`, timestamps | **Partial unique** `(deviceId, assetKind)` where `status ∈ ['generated', 'validated']`; index `(deviceId, createdAt DESC)` | Statuses: `blocked` \| `generated` \| `validated` \| `failed` \| `superseded` \| `revoked`. Non-fixture generation without bench secrets creates `blocked` (`COMMISSIONING_DATA_BLOCKED`). Test fixtures start as `generated` and require independent decoder validation to reach `validated`. Superseding/revoking `MatterIdentity` auto-supersedes linked assets. |
| **LabelTemplate** | `templateId`, `version` (≥1), `name`, `description`, `status` (`draft` \| `active` \| `retired`), `widthMm`, `heightMm`, `renderFormat` (`svg`), `templateContent` (≤256 KiB), `allowedVariables[]`, `productIds[]`, `hardwareRevisionIds[]`, `isDefault`, `createdBy`, timestamps | Unique `(templateId, version)`; index `(status, isDefault)` | Updates create a new incremented `version` document (immutable history). Two built-in defaults seeded at boot (`matter-standard-box` v1, `matter-compact-device` v1). Strict SVG sanitization & variable allowlist enforced. |
| **LabelPrintJob** | `deviceId`, `publicDeviceId`, `matterIdentityId`, `templateId`, `templateVersion`, `onboardingAssetIds[]`, `outputFormat` (`svg`), `dimensions` (`widthMm`, `heightMm`), `status` (`succeeded` \| `failed`), `isTestFixture`, `artifactDigest` (SHA-256), `artifactSizeBytes`, `artifactContent` (SVG), `requestedBy`, `completedAt`, `lastError`, timestamps | Indexes `(deviceId, createdAt DESC)`, `templateId`, `status` | Immutable. Refuses retired templates (`409`). If template uses QR/manual variables, requires active `validated` assets (`409`), and refuses test fixtures unless `allowTestFixture: true` (`409`; forces visible test watermark). |

### 2.9 Diagnostics & Observability Entities

| Entity | Core Fields | Uniqueness & Indexes | Lifecycle & Invariants |
| --- | --- | --- | --- |
| **DeviceHealthReport** | `deviceId`, `publicDeviceId`, `schemaVersion`, `serverReceivedAt`, `deviceTimestamp`, `clockSkewSeconds`, `trustLevel` (`unauthenticated` \| `weakly_authenticated`), `reportedFirmwareVersion`, `reportedFirmwareReference`, `uptimeSeconds`, `bootCount`, `resetReason` (`power_on` \| `software_reset` \| `panic` \| `wdt_reset` \| `brownout` \| `deepsleep` \| `other`), `network` (`rssi`, `ssid` ≤32, `ip`), `system` (`freeHeapBytes`, `minFreeHeapBytes`, `cpuFrequencyMhz`, `flashSizeBytes`), `health` (`status`, `freshness`, `reasons[]`, `evaluatedAt`), `recentErrorCount`, `rawReportDigest`, timestamps | Unique `deviceId`; index `publicDeviceId` | Upserted on `POST /aura/diagnostics`. Refuses retired devices (`409`). Never mutates `Device`, identity, or releases. Freshness & health re-evaluated dynamically on read. |
| **DeviceDiagnosticEvent** | `deviceId`, `publicDeviceId`, `category` (closed 8-value enum: `boot`, `firmware_startup`, `network_status`, `ota_event`, `provisioning_error`, `runtime_warning`, `runtime_error`, `operator_note`), `severity` (`info` \| `warning` \| `error` \| `critical`), `code` (≤64), `message` (≤256), `provenance` (`device_reported` \| `server_observed` \| `operator_entered`), `deviceTimestamp`, `serverReceivedAt`, `details` (≤2048), timestamps | Indexes `(deviceId, createdAt DESC)`, `(publicDeviceId, createdAt DESC)`; **TTL index** `{ createdAt: 1 }` (`expireAfterSeconds: 2592000` — **30 days**) | Append-only, auto-expiring after 30 days. Max 10 events per device check-in; control characters stripped. |

---

## 3. Security, AuthN/AuthZ, Cryptography & Threat Model

### 3.1 Operator Authentication, Sessions, Passwords & CSRF
- **Password Hashing:** `scrypt` (`N = 2^17` default via `SCRYPT_COST`, `r = 8`, `p = 1`, 32-byte key, 16-byte random salt, `maxmem = 256 MiB`, self-describing format `scrypt$N$r$p$saltB64$hashB64`). Verification uses constant-time comparison (`timingSafeEqual`) plus a dummy hash check for unknown emails to prevent timing-based account enumeration.
- **Password Policy (NIST 800-63B style):** Minimum length 12 chars, max 128 chars; rejects single-repeated-character passwords, passwords containing the user's email local-part or name (≥3 chars), and a common-password denylist (including project-specific defaults like `auraotaadmin`, `auraconsoleadmin`). No arbitrary character-class rules.
- **Account Lockout:** 5 consecutive failed logins trigger exponential lockout (`1m, 2m, 4m, 8m, 15m` cap). Generic login error returned for unknown user vs wrong password.
- **Session Tokens:** 32-byte (256-bit) CSPRNG opaque base64url tokens stored only as SHA-256 digests. Delivered in `aura_session` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` when `COOKIE_SECURE=true` or production).
  - Sliding idle TTL: `SESSION_TTL_MINUTES` (default `480`), refreshed at most once every 60s.
  - Hard ceiling: `SESSION_ABSOLUTE_TTL_HOURS` (default `24`).
- **CSRF Protection:** Session-bound double-submit pattern: random CSRF token stored as SHA-256 on the `Session` record, delivered in readable `aura_csrf` cookie, and required in `X-CSRF-Token` header on all non-safe verbs (`POST`, `PUT`, `PATCH`, `DELETE`), verified via `timingSafeEqual` against the session's `csrfTokenHash`, combined with `Origin` validation (`ADMIN_ALLOWED_ORIGINS` or same-origin).
- **Prefix Isolation:** Session + CSRF + `Cache-Control: no-store` middleware runs across the **entire** `/api/admin` prefix (excluding `POST /api/admin/auth/login`), so unregistered admin routes return `401` rather than leaking route existence via `404`.

### 3.2 Role-Based Access Control (RBAC)
Strictly nested three-role hierarchy, enforced per route by `CapabilityGuard` (fails closed with `403` if capability metadata is missing or unmatched):

| Role | Capabilities Granted |
| --- | --- |
| **`viewer`** | `devices:read`, `firmwares:read`, `firmware-artifacts:read`, `firmware-releases:read`, `downloads:read`, `signing:read`, `products:read`, `hardware-revisions:read`, `manufacturing-profiles:read`, `manufacturing-batches:read`, `ota-deployments:read`, `provisioning-jobs:read`, `commissioning-sessions:read`, `matter-fabrics:read`, `matter-controllers:read`, `onboarding-assets:read`, `label-templates:read`, `label-print-jobs:read`, `diagnostics:read` |
| **`operator`** *(viewer +)* | `devices:write`, `firmwares:upload` *(reserved)*, `firmwares:delete` *(reserved)*, `firmware-artifacts:write`, `firmware-releases:write`, `signing:sign`, `products:write`, `hardware-revisions:write`, `manufacturing-profiles:write`, `manufacturing-batches:write`, `ota-deployments:write`, `provisioning-jobs:write`, `manufacturing-credentials:read` *(no `:write` exists)*, `matter-identities:read`, `matter-identities:write`, `matter-identities:issue`, `matter-identities:verify`, `commissioning-sessions:write`, `commissioning-sessions:reconcile`, `onboarding-assets:write`, `label-templates:write`, `label-print-jobs:write`, `diagnostics:write` |
| **`admin`** *(operator +)* | `agent-credentials:read`, `agent-credentials:write`, `audit:read`, `users:read`, `users:manage`, `signing:manage` *(reserved)* |

### 3.3 Manufacturing Agent Authentication
- Bearer token (`Authorization: Bearer <token>`) authenticated on `/api/agent/**` by dedicated middleware completely outside operator RBAC/CSRF.
- Token is 256-bit CSPRNG, stored only as SHA-256 `tokenHash`. Uniform `401` on missing, malformed, unknown, revoked, or expired tokens.
- Lifetime policy: default `AGENT_CREDENTIAL_TTL_DAYS` (`90`), ceiling `AGENT_CREDENTIAL_MAX_TTL_DAYS` (`365`, caps requests rather than failing), `expiresInDays: 0` forbidden unless `AGENT_CREDENTIAL_ALLOW_NO_EXPIRY=true`.
- **Threat-model disclosure:** Current auth is a development-grade shared bearer secret (no mTLS, no per-request signatures, no job-subset scoping, no automatic rotation).

### 3.4 Firmware Signing Cryptography
- **Algorithm:** Detached ECDSA P-256 (`prime256v1`) with SHA-256, DER-encoded signature written as base64 in a sidecar `.sig` file beside the `.bin` artifact and persisted in `Signature`.
- **Key Custody:** PKCS#8 PEM at `SIGNING_KEY_PATH` (optional AES-256-CBC encryption via `SIGNING_KEY_PASSPHRASE`), enforced mode `0600` in production. Private key is never returned, logged, or audited. Public key SPKI PEM and SHA-256 fingerprint are exposed via `GET /api/admin/signing/key`.
- **Derived Signing State & Deep Verification:**
  - List endpoints compute shallow signing state from DB (`verified: false`).
  - Artifact detail, `POST /signing/verify`, `testing → released` release promotion, `OtaDeployment` creation/retry, and `Device.currentFirmwareReleaseId` assignment all perform **deep verification**: re-hashing bytes on disk and cryptographically verifying against the signing public key.

### 3.5 Security Headers, Proxy Trust & Path Safety
- **Headers:**
  - CSP: `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, HSTS in production, `X-Powered-By` disabled, `Cache-Control: no-store` on API responses.
  - Web UI HTML sets `<meta name="robots" content="noindex, nofollow" />` and zero inline scripts.
- **Client IP Resolution:** Uses evaluated `req.ip` only; raw `X-Forwarded-For` is ignored unless `TRUST_PROXY` is explicitly configured (e.g., `1` behind nginx).
- **Filesystem Containment:** All firmware and artifact paths validate segments (`assertSafePathSegment`: rejects `/`, `\`, `\0`, `.`, `..`, leading `.`), resolve `realpath` containment inside the root directory (defeating symlinks), and enforce `.bin` extension allowlist.

### 3.6 Rate Limiting Tiers (Sliding Window)
| Scope | Key | Default Limit | Configurable? |
| --- | --- | --- | --- |
| `POST /api/admin/auth/login` | Client IP | 30 / 15 min | Fixed |
| `POST /api/admin/auth/login` | Client IP + Email | 10 / 15 min | Fixed |
| `POST /api/admin/signing/sign` | Actor User ID | 20 / min | Fixed |
| `POST /aura/ota-result` | Client IP | 60 / min | Fixed |
| `POST /aura/diagnostics` | Client IP | 60 / min | Fixed |
| `POST /api/agent/provisioning-jobs/:id/{result,fail}` | Agent ID | 60 / min | Fixed |
| `/api/admin/**` prefix | Client IP | 300 / min | `RATE_LIMIT_ADMIN_PER_MINUTE` (`0` disables) |
| `/aura/**` prefix | Client IP | 600 / min | `RATE_LIMIT_DEVICE_PER_MINUTE` (`0` disables) |
| `/api/agent/**` prefix | Client IP | 600 / min | `RATE_LIMIT_AGENT_PER_MINUTE` (`0` disables) |

### 3.7 Three-Store Logging & Retention Architecture
Logs are deliberately separated by trust boundary and audience:
1. **Application Logs:** Structured rotating files in `LOG_DIR` (`LOG_MAX_FILES=30` active pruning).
2. **Audit Logs:** `AuditLog` database collection (`AUDIT_LOG_RETENTION_DAYS=0` policy; no auto-purge yet).
3. **OTA / Download Logs:** Text files under `firmwares/logs/<device>.log` (`OTA_LOG_RETENTION_DAYS=0`) + `Download` collection (`DOWNLOAD_RECORD_RETENTION_DAYS=0`).

---

## 4. Complete HTTP API Specification

### 4.1 Device-Facing Surface (`/aura/**` — Unauthenticated)
| Method | Endpoint | Purpose & Contract |
| --- | --- | --- |
| `GET` | `/aura/:device/versions` | Lists available hardware revisions & `.bin` files for OTA namespace `:device`. MUST be routed before `:hardware`. |
| `GET` | `/aura/:device/:hardware` | Streams latest `.bin` for namespace + hardware revision (`application/octet-stream`, `Content-Disposition: attachment`, `Cache-Control: no-cache`, headers `X-Device`, `X-Device-HW-Revision`, `X-Firmware-Name`). |
| `GET` | `/aura/:device/:hardware/:file` | Streams specific `.bin` artifact. Both download routes log best-effort to text log + `Download`. |
| `POST` | `/aura/ota-result` | Device reports OTA outcome (`publicDeviceId`, optional `deploymentId`, `result`: `downloaded` \| `success` \| `failure`, optional `runningVersion`, `errorCode`, `errorMessage`). Idempotent (`recorded: boolean`). Updates `Device.currentFirmwareReleaseId` ONLY on verified `success` + matching `runningVersion`. |
| `POST` | `/aura/diagnostics` | Device check-in (`publicDeviceId`, optional `deviceTimestamp`, `uptimeSeconds`, `bootCount`, `resetReason`, `freeHeapBytes`, `minimumFreeHeapBytes`, `wifiRssi`, `wifiSsid`, `reportedFirmwareVersion`, up to 10 `events[]`). Upserts `DeviceHealthReport`, appends `DeviceDiagnosticEvent`s. Audits rejections only (prevents log exhaustion). |

### 4.2 Manufacturing Agent Surface (`/api/agent/**` — Bearer Auth)
| Method | Endpoint | Purpose & Contract |
| --- | --- | --- |
| `POST` | `/api/agent/provisioning-jobs/claim` | Atomically claims oldest `requested` job (optional `{ providerId }` filter). Returns job + live-resolved `specification` or `409` when none available. |
| `POST` | `/api/agent/provisioning-jobs/:id/claim` | Claims a specific job ID (`404` unknown, `409` not claimable). |
| `POST` | `/api/agent/provisioning-jobs/:id/start` | Transitions `claimed → running`, creates `ProvisioningAttempt`, increments `attemptCount`. |
| `POST` | `/api/agent/provisioning-jobs/:id/result` | Reports success (`macAddress`, `efuseId`, `toolVersions`, `diagnosticsExcerpt`, optional `manufacturing` block). Idempotent. Updates `Device` identity + `provisioned` status, records `MatterManufacturingCredential`, auto-registers `MatterIdentity` (`registered`), emits audit records. |
| `POST` | `/api/agent/provisioning-jobs/:id/fail` | Reports failure (`errorCode` ∈ `AGENT_REPORTABLE_ERROR_CODES`, `errorMessage`, optional `diagnosticsExcerpt`, optional `manufacturing` context). Leaves job non-terminal `failed`; writes failed `MatterManufacturingCredential` for manufacturing error codes. |

### 4.3 Admin Operations Surface (`/api/admin/**` — Session + CSRF + Capability)

**Authentication (`/api/admin/auth`)**
- `POST /api/admin/auth/login` *(public, rate-limited)* — Verify credentials, set `aura_session` & `aura_csrf` cookies, return user + capabilities + session expiry.
- `POST /api/admin/auth/logout` — Revoke current session, clear cookies (`204`).
- `GET /api/admin/auth/session` — Current user, capabilities, session expiries.
- `POST /api/admin/auth/password` — Change own password, revoke all other sessions (`204`).

**Operators (`/api/admin/users`)**
- `GET /users` (`users:read`), `GET /users/:id` (`users:read`)
- `POST /users` (`users:manage`), `PATCH /users/:id` (`users:manage`), `POST /users/:id/password` (`users:manage`)

**Legacy OTA Filesystem & Signing**
- `GET /firmware-devices` (`firmwares:read`) — OTA namespaces + download stats.
- `GET /firmwares` (`firmwares:read`), `GET /firmwares/:id/download` (`firmwares:read`)
- `GET /signing/key` (`signing:read`), `POST /signing/sign` (`signing:sign`, 20/min/user, fail-closed audit), `POST /signing/verify` (`signing:read`)

**Logs & Audit**
- `GET /downloads` (`downloads:read`), `GET /downloads/stats` (`downloads:read`, `?days=`)
- `GET /audit-logs` (`audit:read`, filters: `actor`, `action`, `result`, `from`, `to`)

**Product Catalogue**
- `GET /products`, `POST /products`, `GET /products/:id`, `PATCH /products/:id` (`products:read` / `:write`)
- `GET /hardware-revisions`, `POST /hardware-revisions`, `GET /hardware-revisions/:id`, `PATCH /hardware-revisions/:id` (`hardware-revisions:read` / `:write`)
- `GET /manufacturing-profiles`, `POST /manufacturing-profiles`, `GET /manufacturing-profiles/:id`, `PATCH /manufacturing-profiles/:id` (`manufacturing-profiles:read` / `:write`)

**Physical Units & Traceability**
- `GET /manufacturing-batches`, `POST /manufacturing-batches`, `GET /manufacturing-batches/:id`, `PATCH /manufacturing-batches/:id` (`manufacturing-batches:read` / `:write`)
- `GET /devices`, `POST /devices`, `GET /devices/:id`, `PATCH /devices/:id` (`devices:read` / `:write`; `:id` accepts internal ID or `publicDeviceId`)

**Firmware Domain**
- `GET /firmware-artifacts` (`firmware-artifacts:read`, shallow signing), `GET /firmware-artifacts/:id` (`firmware-artifacts:read`, deep verification), `POST /firmware-artifacts/import` (`firmware-artifacts:write`)
- `GET /firmware-releases`, `POST /firmware-releases`, `GET /firmware-releases/:id`, `PATCH /firmware-releases/:id`, `GET /firmware-releases/:id/devices` (`firmware-releases:read` / `:write`)

**OTA Delivery Control Plane**
- `GET /ota-deployments`, `POST /ota-deployments`, `GET /ota-deployments/:id`, `GET /ota-deployments/:id/attempts`, `POST /ota-deployments/:id/cancel`, `POST /ota-deployments/:id/retry`, `GET /ota-attempts/:id` (`ota-deployments:read` / `:write`)

**Provisioning, Agent Credentials & Manufacturing Evidence**
- `GET /provisioning-jobs`, `POST /provisioning-jobs`, `GET /provisioning-jobs/:id`, `GET /provisioning-jobs/:id/attempts`, `POST /provisioning-jobs/:id/cancel`, `POST /provisioning-jobs/:id/retry` (`provisioning-jobs:read` / `:write`)
- `GET /agent-credentials/policy`, `GET /agent-credentials`, `POST /agent-credentials`, `GET /agent-credentials/:id`, `POST /agent-credentials/:id/rotate`, `POST /agent-credentials/:id/revoke` (`agent-credentials:read` / `:write` — **admin only**)
- `GET /manufacturing-credentials/profiles`, `GET /manufacturing-credentials/:deviceId`, `GET /manufacturing-credentials/:deviceId/history` (`manufacturing-credentials:read` — **operator+**, read-only)

**Matter Identities**
- `GET /matter-identities/providers`, `GET /matter-identities`, `GET /matter-identities/:id`, `GET /matter-identities/:id/history`, `GET /devices/:deviceRef/matter-identity` (`matter-identities:read` — **operator+**)
- `POST /matter-identities`, `PATCH /matter-identities/:id` (`matter-identities:write`)
- `POST /matter-identities/:id/issue` (`matter-identities:issue`, fail-closed `issueRequested` audit)
- `POST /matter-identities/:id/verify` (`matter-identities:verify`)
- `POST /matter-identities/:id/revoke` (`matter-identities:issue`)

**Matter Commissioning Control Plane**
- `GET /commissioning-sessions/eligibility`, `GET /commissioning-sessions/eligibility/:deviceRef`, `GET /commissioning-sessions`, `GET /commissioning-sessions/:id`, `GET /commissioning-sessions/:id/attempts`, `GET /commissioning-attempts/:id` (`commissioning-sessions:read`)
- `POST /commissioning-sessions`, `POST /commissioning-sessions/:id/start`, `POST /commissioning-sessions/:id/result`, `POST /commissioning-sessions/:id/cancel`, `POST /commissioning-sessions/:id/retry` (`commissioning-sessions:write`)
- `POST /commissioning-sessions/:id/reconcile` (`commissioning-sessions:reconcile`)
- `GET /matter-fabrics` (`matter-fabrics:read`), `GET /matter-controllers` (`matter-controllers:read`)

**Matter Onboarding Assets & Label Studio**
- `GET /onboarding-assets` (`?deviceId=`), `GET /onboarding-assets/summary/:deviceId`, `GET /onboarding-assets/:id` (`onboarding-assets:read`)
- `POST /onboarding-assets/generate`, `POST /onboarding-assets/:id/validate`, `POST /onboarding-assets/:id/revoke` (`onboarding-assets:write`)
- `GET /label-templates`, `GET /label-templates/:templateId` (`?version=`), `POST /label-studio/preview` (`label-templates:read`)
- `POST /label-templates`, `PUT /label-templates/:templateId` *(bumps version)*, `POST /label-templates/:templateId/status` (`label-templates:write`)
- `POST /label-print-jobs` (`label-print-jobs:write`), `GET /label-print-jobs` (`?deviceId=`), `GET /label-print-jobs/:id`, `GET /label-print-jobs/:id/artifact` (`image/svg+xml` attachment) (`label-print-jobs:read`)

**Device Diagnostics & Health**
- `GET /diagnostics/devices` (`diagnostics:read`, filters: `healthStatus`, `freshness`, `productId`, `search`)
- `GET /diagnostics/devices/:id` (`diagnostics:read`, unified cross-domain `DeviceOperationalHealthView`)
- `GET /diagnostics/devices/:id/events` (`diagnostics:read`, `?limit=`)
- `POST /diagnostics/devices/:id/events` (`diagnostics:write`, creates `operator_note` event + audit)

---

## 5. Matter Protocol, Codec & Production PKI Specifications

### 5.1 Matter QR Code Base-38 Codec (`MT:...`)
Conforms to Matter Specification (1.0–1.4, Payload Version 0):
- **88-bit Payload Layout (LSB-first bit packing, 11 bytes):**
  - Bits `0–2`: Version (`0`, 3 bits)
  - Bits `3–18`: Vendor ID (16 bits)
  - Bits `19–34`: Product ID (16 bits)
  - Bits `35–36`: Custom Flow (`0` = Standard, 2 bits)
  - Bits `37–44`: Discovery Capabilities bitmask (8 bits)
  - Bits `45–56`: Discriminator (12 bits, `0–4095`)
  - Bits `57–83`: Setup Passcode (27 bits, `1–99999998`, excluding the 12 Matter forbidden trivial passcodes: `00000000`, `11111111`, ..., `99999999`, `12345678`, `87654321`)
  - Bits `84–87`: Zero padding (4 bits)
- **Encoding:** 11 bytes encoded in Matter Base-38 (`0-9A-Z-.`, 3 bytes → 5 chars, 2 bytes → 4 chars, 1 byte → 2 chars) → 19 characters prefixed with `MT:`.
- **Mandatory Conformance Test Vectors:**
  - VID `0x000C`, PID `0x0001`, Disc `128`, Passcode `2048`, Discovery `1` → `MT:M5L90MP500K64J00000`
  - VID `0xFFF1`, PID `0x8000`, Disc `3840` (`0xF00`), Passcode `20202021`, Discovery `2` (BLE) → `MT:Y.K9042C00KA0648G00`
  - Espressif reference fixture → `MT:-24J06PF150QJ850Y10`

### 5.2 Matter 11-Digit Manual Pairing Code (`XXXX-XXX-XXXX`)
- Uses 4-bit short discriminator `(discriminator >> 8) & 0x0F`, 27-bit passcode, and a trailing **Verhoeff** ($D_5$ dihedral group) check digit computed over the 10-digit decimal payload.
- **Mandatory Conformance Test Vectors:**
  - Passcode `12345679`, Disc `2560` (short `10`) → `24129507533` (`2412-950-7533`)
  - Passcode `20202021`, Disc `3840` (short `15`) → `34970112332` (`3497-011-2332`)

### 5.3 SVG Label Template Security & Variable Allowlist
- **Allowed Template Variables:** `{{device.id}}`, `{{device.serial}}`, `{{product.name}}`, `{{product.code}}`, `{{hardware.revision}}`, `{{firmware.version}}`, `{{matter.qr}}`, `{{matter.manualCode}}`, `{{matter.vendorId}}`, `{{matter.productId}}`, `{{matter.discriminator}}`, `{{label.previewWatermark}}` (and optional `{{device.mac}}` only if explicitly added to server allowlist).
- **Mandatory Sanitization:** Reject templates containing `<script>`, any `on*=` event handler, `<foreignObject>`, `<iframe>`, `javascript:`, `data:text/html`, or unallowlisted `{{...}}` tokens.
- **Rendering:** XML-entity-escape all interpolated string values (`&`, `<`, `>`, `"`, `'`). Render QR codes as pure inline SVG `<path>` geometry with zero external network fetches.

### 5.4 Matter Attestation Providers & Production PKI Contract
- **Implemented Providers:**
  - `mock`: Synthetic metadata, verifies to `self_consistency`, `chainVerified: false`.
  - `development`: References bench-local ESP-Matter test material, `certificateSerial: null`, `issuerReference: null`, verifies to `structural_only`, `chainVerified: false`.
  - `production`: Fails closed (`PRODUCTION_PROVIDER_UNAVAILABLE`), never falls back.
- **Target Production Credential Contract (for future HSM/PKI integration):**
  - **Input:** `jobId`, `deviceId`, `publicDeviceId`, `hardwareIdentity` (MAC/eFuse), `product` (code, VID, PID, deviceType), `hardwareRevision` (code, flashSize, partitionScheme), `attestationProfile`.
  - **Output:** Opaque `credentialReference`, X.509 `certificateSerial`, `dacFingerprint` (SHA-256 of DER DAC), `paiReference` (DCL identifier), `paaReference` (PAA SKI), `certificationDeclaration` (hash/ref to CSA CD), `verificationEvidence` (cryptographic chain proof).
  - **PKI Chain Requirements:** CSA-approved PAA listed on DCL → VID/PID-bound PAI signed by PAA → unique per-unit DAC signed by PAI (Subject DN matches VID/PID/unit identity, `digitalSignature` Key Usage only) + CSA-signed Certification Declaration. DAC private keys MUST be generated in a FIPS 140-2 Level 2/3 HSM or on-chip ESP32 TRNG + flash encryption/secure boot, never leaving custody.

### 5.5 External Commissioning Controller Trust Policy
- `operator_recorded` (`manual-operator`): Available. Records manual operator entries or reconciliations; UI clearly labels as operator-recorded.
- `controller_verified` (`home-assistant-controller` or future controller adapters): Unavailable in current scope; requesting fails closed with `503 CONTROLLER_INTEGRATION_UNAVAILABLE`.
- `outcome_unknown` Handling: Network loss or ambiguous outcomes set `outcome_unknown` on session, attempt, and `Device.commissioningStatus`, blocking all retries and new sessions (`OUTCOME_REQUIRES_RECONCILIATION`) until an operator with `commissioning-sessions:reconcile` resolves it explicitly with notes.

---

## 6. Device Diagnostics & Health Derivation Specification

- **Ingestion Endpoint:** `POST /aura/diagnostics` (unauthenticated, 60/min/IP, `trustLevel: 'unauthenticated'`).
  - Field bounds: `publicDeviceId` ≤64 chars, event `message` ≤256–500 chars, `details` ≤2048 chars, max 10 events per check-in.
- **Clock Skew & Freshness:**
  - Authoritative ordering and freshness ALWAYS use `serverReceivedAt`.
  - If `deviceTimestamp` is > **15 minutes** ahead of server time, disregard it for freshness and record `clockSkewSeconds`.
  - Freshness windows:
    - `< 15 min` (900s) → `fresh`
    - `15 min – 24 hours` → `stale`
    - No report or `> 24 hours` → `unknown`
- **Deterministic Health Derivation (evaluated dynamically on read, first match wins):**
  1. No report or age `> 24h` → `unknown`
  2. `resetReason ∈ { panic, wdt_reset, brownout }` OR `freeHeapBytes < 10 KiB` OR `recentErrorCount > 0` → `error`
  3. `freeHeapBytes < 20 KiB` OR `wifiRssi < -85 dBm` OR active warning events → `warning`
  4. Freshness is `stale` (`15m – 24h`) → `stale`
  5. Otherwise → `healthy`
- **Cross-Domain View:** `GET /api/admin/diagnostics/devices/:id` returns a unified operational snapshot combining device identity, derived health, latest OTA deployment, latest provisioning job, latest commissioning session, and last 20 diagnostic events.

---

## 7. Manufacturing Agent (Execution Plane) Specification

### 7.1 Safety Invariants
1. **Forbidden Specification Keys (enforced on BOTH API and Agent):** Recursively reject any specification containing keys `command`, `cmd`, `shell`, `script`, `exec`, `execute`, `args`, `argv`, `binary`, `executable`, `path`, `filepath`, `cwd`, `env`, `sudo`, `bash`, `sh` (`CONFIGURATION_INVALID`).
2. **Direct Subprocess Execution Only:** Invoke executables exclusively via `execFile` with typed, hardcoded argument templates — never via a shell (`exec`, `bash -c`, `sh -c`).
3. **No Secret Exfiltration:** Discriminators, passcodes, and attestation keys are generated/resolved locally and never logged or sent to the API. Per-job output directories are created with mode `0o700`, with `realpath` containment and single-segment artifact references.
4. **Local Target Locking:** Derive `targetId = sha256("${agentId}\0${connectionLabel}").slice(0, 16)` (basename only, never full `/dev/...` path). Process-wide `TargetLock` fails fast with `TARGET_BUSY` (no silent queueing or auto-timeout; ownership-checked release in `finally`).

### 7.2 CLI Modes & Exit Codes
- **Daemon (default):** Polls `claim` every `AURA_AGENT_POLL_INTERVAL_MS`; finishes in-flight job cleanly on `SIGINT`/`SIGTERM`.
- `--once`: Runs at most one waiting job and exits `0`.
- `--job=<id>`: Claims and runs a specific job ID, then exits `0`.
- `--toolchain`: Probes local tools without touching hardware; exits `0` iff compatibility is `supported`, else `1`.
- `--preflight`: Runs non-destructive 10-point bench readiness check (tools, repos/submodules, compatibility matrix, partition config, `0o700` storage root, attestation files, serial port); exits `0` if zero `FAIL`s, else `1`.
- `--list-providers`, `--help`: Informational, exit `0`.
- `manufacturing:cleanup [--apply] [--days=<n>]`: Dry-run by default; prunes expired per-job artifact directories older than `MANUFACTURING_ARTIFACT_RETENTION_DAYS` (default `90`, `0` = keep forever), protecting `AURA_AGENT_ACTIVE_JOB_IDS`.

### 7.3 Providers & Credential Profiles
- **Providers (`AURA_AGENT_PROVIDER`, mandatory, no default):**
  - `mock`: Deterministic non-hardware test provider; optional `AURA_MOCK_MAC`, `AURA_MOCK_EFUSE`, `AURA_MOCK_FAIL`.
  - `esptool`: Minimal read-only hardware identity (`read_mac`); flashing intentionally unimplemented.
  - `esp-matter`: Full Matter manufacturing partition generation, flashing, read-back, and verification.
- **Credential Profiles:**
  - `mock`: `kind: 'none'`, reference `mock-no-material`.
  - `development`: Requires `AURA_AGENT_CREDENTIAL_ROOT` containing `Chip-Test-CD.der`, `Chip-Test-PAI-Key.pem`, `Chip-Test-PAI-Cert.pem`.
  - `production`: Always unavailable; refuses execution eagerly (`CONFIGURATION_INVALID`), never substitutes development material.

### 7.4 Toolchain Compatibility Gate
- Required probes (fail closed on `unsupported` or `unknown`):
  - `esp-matter-mfg-tool`: major `1.x`, `2.x`
  - `esptool`: major `3.x`, `4.x`, `5.x`
- Optional probes (read `version.txt` only, never execute): `esp-matter` (`1.x`, `2.x`), `esp-idf` (`5.x`, `6.x`).
- Executable identities stripped to basenames before reporting to API.

### 7.5 Seven-Step Hardware Manufacturing Sequence (`esp-matter`)
Order is a hard safety invariant:
1. **Pre-write identity read** (`esptool read_mac`) → fail `IDENTITY_READ_FAILED` or `IDENTITY_MISMATCH` if disagreeing with Aura's recorded MAC/eFuse.
2. **Generate factory partition** (`esp-matter-mfg-tool` with local CSPRNG discriminator/passcode, VID/PID/names/hw-ver, `--no-secure-cert-bin`, optional `-cd` & `--pai -k -c`). Stage nested output files to job root.
3. **Pre-write integrity check** — Inventory all artifacts with streaming SHA-256 (`ARTIFACT_MISSING`) and re-verify partition SHA-256 & size immediately before flash (`ARTIFACT_HASH_MISMATCH`).
4. **Flash partition** (`esptool write_flash <addr default 0x10000> <bin>`, default size `0x6000` / 24,576 B).
5. **Post-write identity read** (`read_mac`) → fail `READBACK_FAILED` or `IDENTITY_MISMATCH` if board swapped.
6. **Partition read-back** (`esptool read_flash <addr> <size> <readback.bin>`) + byte-for-byte SHA-256 comparison → mismatch fails `MANUFACTURING_DATA_MISMATCH`; unavailable read-back honestly downgrades to `identity_confirmed`.
7. **Public metadata verification** — Parse public VID/PID/deviceType/serial from output → mismatch fails `MANUFACTURING_DATA_MISMATCH`; matching advances to `manufacturing_data_verified`.

**Verification Ladder (`verification.status`):** `not_verified` → `identity_confirmed` → `partition_read_back` → `manufacturing_data_verified`.  
**Derived Whole-Path Verdict (`hardwareVerification`):** `mock_only` | `software_tested` | `hardware_tested` | `manufacturing_verified`.  
**Closed Error Taxonomy (15 codes):** `TOOL_NOT_FOUND`, `TOOL_VERSION_UNSUPPORTED`, `TOOL_INVOCATION_FAILED`, `TARGET_NOT_CONNECTED`, `TARGET_BUSY`, `IDENTITY_READ_FAILED`, `IDENTITY_MISMATCH`, `ARTIFACT_MISSING`, `ARTIFACT_HASH_MISMATCH`, `READBACK_FAILED`, `MANUFACTURING_DATA_MISMATCH`, `VERIFICATION_FAILED`, `TIMEOUT`, `CONFIGURATION_INVALID`, `PROVISIONING_TOOL_FAILED`. *(Plus API-side `DEVICE_NOT_CONNECTED`, `FLASH_FAILED`, `IDENTITY_CONFLICT`, and operator-only `CANCELLED`.)*

---

## 8. Operations Web Dashboard Specification

### 8.1 Navigation & Route Map
Served under `/admin/**` (with `/login` public and all operational routes guarded by session auth + client-side capability visibility):

- **Primary Bar:** `/` Overview, `/devices` Devices, `/diagnostics` Device health, `/provisioning-jobs` Provisioning, `/matter-identities` Matter identities *(operator+)*, `/label-templates` Label studio, `/firmwares` Firmware files, `/firmware-devices` OTA namespaces.
- **Firmware Dropdown:** `/firmware-artifacts` Artifacts, `/firmware-releases` Releases, `/ota-deployments` OTA deployments.
- **Catalogue Dropdown:** `/products` Products, `/hardware-revisions` Hardware revisions, `/manufacturing-profiles` Manufacturing profiles, `/manufacturing-batches` Manufacturing batches.
- **Secondary Bar:** `/signing` Signing, `/downloads` Download logs, `/audit-logs` Audit log *(admin)*, `/users` Operators *(admin)*, `/agent-credentials` Agent credentials *(admin)*.
- **Account & Detail Routes:** `/account`, `/devices/:deviceRef` *(unified detail with Identity, Hardware, Firmware, Provisioning, Manufacturing Material, Matter Identity, Commissioning Card, Onboarding & Label Card, Live Diagnostics Card, Lifecycle Controls)*, `/provisioning-jobs/:jobId`, `/manufacturing-records/:deviceRef` *(operator+)*, `/matter-identities/:identityId` *(operator+)*, `/firmware-artifacts/:artifactId`, `/firmware-releases/:releaseId`, `/ota-deployments/:deploymentId`.

### 8.2 Key UI/UX & Security Requirements
- **Zero `localStorage` tokens:** Uses `credentials: 'same-origin'` cookies + `X-CSRF-Token` header read from `aura_csrf`. Clears entire query cache on logout; redirects to `/login` preserving destination on `401`.
- **Blob Downloads:** Firmware & SVG artifact downloads fetch via authenticated XHR/fetch as Blobs so `401`/`403` errors render cleanly in UI.
- **Honest Visual Disclosures:**
  - Always distinguish `publicDeviceId`, `serialNumber`, `MAC/eFuse`, and OTA filesystem namespaces.
  - Display explicit notices when `hardwareVerification` is not physically validated, when `MatterIdentity` lacks a real PAA/PAI chain (`chainVerified: false`), when commissioning is `operator_recorded` vs `controller_verified`, when onboarding generation is `blocked` in production, and when telemetry is `unauthenticated`.
  - Show one-time secrets (newly issued/rotated agent tokens, reset operator passwords) in a modal once with explicit acknowledgement.
- **Clean-Room Fixes to Bake In from Day 1** *(minor defects identified during audit of v2.0)*:
  1. Gate the manual provisioning/commissioning dropdowns on `/devices/:deviceRef` with `devices:write` in the UI (currently server-enforced only).
  2. Remove the obsolete placeholder "Diagnostics" card below the live `DeviceDiagnosticsCard` on `/devices/:deviceRef`.
  3. Record the actual `before` hardware identity object read in Step 1 of `EspMatterProvider` into `preWriteIdentity` (rather than echoing Aura's previously stored `device.macAddress`).
  4. Expand startup environment validation beyond `NODE_ENV` and `PORT` to validate all critical production env vars fail-fast.

---

## 9. Configuration, Operational Scripts & Deployment

### 9.1 API Server Environment Variables
- **Core & DB:** `NODE_ENV`, `PORT` (3000 prod / 3010 dev), `DB_URI` or `DB_HOST` + `DB_PORT` + `DB_DATABASE` (`aura-console` / `aura-console-dev` / `aura-console-test`).
- **Web & Security:** `ORIGIN`, `CREDENTIALS`, `ADMIN_ALLOWED_ORIGINS`, `TRUST_PROXY`, `WEBUI_DIST_DIR`, `COOKIE_SECURE`, `COOKIE_DOMAIN`, `SESSION_TTL_MINUTES` (480), `SESSION_ABSOLUTE_TTL_HOURS` (24), `SCRYPT_COST` (131072).
- **Firmware & Signing:** `FIRMWARE_DIR` (`firmwares`), `SIGNING_KEY_PATH` (`keys/firmware-signing.pem`), `SIGNING_KEY_PASSPHRASE`.
- **Rate Limits:** `RATE_LIMIT_ADMIN_PER_MINUTE` (300), `RATE_LIMIT_DEVICE_PER_MINUTE` (600), `RATE_LIMIT_AGENT_PER_MINUTE` (600).
- **Agent Policy:** `AGENT_CREDENTIAL_TTL_DAYS` (90), `AGENT_CREDENTIAL_MAX_TTL_DAYS` (365), `AGENT_CREDENTIAL_ALLOW_NO_EXPIRY` (`false`).
- **Logging & Retention:** `LOG_FORMAT`, `LOG_DIR`, `LOG_MAX_FILES` (30), `OTA_LOG_RETENTION_DAYS` (0), `DOWNLOAD_RECORD_RETENTION_DAYS` (0), `AUDIT_LOG_RETENTION_DAYS` (0).

### 9.2 Manufacturing Agent Environment Variables
- **Required:** `AURA_API_URL`, `AURA_AGENT_ID`, `AURA_AGENT_TOKEN`, `AURA_AGENT_PROVIDER` (`mock` | `esptool` | `esp-matter`).
- **Hardware & Tooling:** `AURA_AGENT_SERIAL_PORT`, `AURA_ESPTOOL_PATH`, `AURA_ESP_MATTER_TOOL_PATH`, `AURA_AGENT_MANUFACTURING_ROOT`, `AURA_AGENT_CREDENTIAL_ROOT`, `AURA_AGENT_MFG_PARTITION_ADDRESS` (`0x10000`), `AURA_AGENT_MFG_PARTITION_SIZE_BYTES` (`24576`), `AURA_ESP_IDF_ROOT`, `AURA_ESP_MATTER_ROOT`, `AURA_AGENT_FIRMWARE_ROOT`, `AURA_AGENT_TOOL_TIMEOUT_MS` (`120000`, max `900000`), `AURA_AGENT_POLL_INTERVAL_MS` (`5000`, max `300000`).
- **Mock & Cleanup:** `AURA_MOCK_MAC`, `AURA_MOCK_EFUSE`, `AURA_MOCK_FAIL`, `MANUFACTURING_ARTIFACT_RETENTION_DAYS` (`90`), `AURA_AGENT_ACTIVE_JOB_IDS`.

### 9.3 Operational Bootstrap CLIs
- `create-admin`: Bootstrap or update operator accounts (`--email`, `--name`, `--role`, `--password-stdin` or `ADMIN_PASSWORD`, `--update`; prints generated 32-char unambiguous password once to stdout, never accepts passwords as CLI flags).
- `create-agent`: Issue, `--rotate`, `--revoke`, or `--list` agent credentials enforcing the exact same TTL policy as the Admin API (prints token once to stdout).
- `signing:generate-key`: Generates ECDSA P-256 PKCS#8 PEM (`0600`, optional AES-256-CBC passphrase); refuses overwrite without `--force`.

### 9.4 Production Deployment Constraints
- Reverse proxy (e.g., nginx) MUST terminate TLS, set `X-Real-IP` / `X-Forwarded-For` / `X-Forwarded-Proto` (matched by `TRUST_PROXY`), disable proxy buffering (`proxy_buffering off`), and raise read/send timeouts (`300s`) for slow ESP32 firmware downloads.
- Multi-instance deployments (PM2 cluster / Kubernetes) MUST mount shared storage (NFS/EFS/PVC) at `FIRMWARE_DIR` to avoid firmware split-brain and synchronize backups across Database + `FIRMWARE_DIR` + `keys/`.

---

## 10. Feature Status Matrix: Implemented vs. Blocked vs. Planned

### 10.1 Implemented Features (Current Baseline — v2.0)
1. **Operator Auth, RBAC & Audit Trail** (scrypt, opaque sessions, session-bound CSRF, lockout, 3-role capability matrix, sanitized audit log with fail-closed critical paths).
2. **Product Catalogue** (`Product` → `HardwareRevision` → `ManufacturingProfile`, non-destructive lifecycle, strict parent consistency).
3. **Physical Unit Registry & Traceability** (`ManufacturingBatch` → `Device`, atomic `publicDeviceId` minting, write-once hardware identity, strict lifecycle ladder with immutable `retired` state).
4. **Firmware Domain & Detached ECDSA P-256 Signing** (`FirmwareArtifact` filesystem import, `FirmwareRelease` promotion workflow, derived signing states, deep pre-release/pre-delivery cryptographic verification).
5. **Single-Device OTA Delivery Control Plane** (`OtaDeployment` → `OtaAttempt` + unauthenticated `/aura/**` pull & `POST /aura/ota-result` reporting with version-mismatch detection).
6. **Provisioning Control Plane & Agent Credentials** (`ProvisioningJob` → `ProvisioningAttempt`, bearer token issuance/rotation/revocation/expiry, forbidden-key specification firewall).
7. **Manufacturing Agent Execution Plane** (`mock`, `esptool`, `esp-matter` providers, toolchain compatibility gate, local `TargetLock`, 7-step pre/post-write hardware verification & read-back, preflight & manual retention cleanup).
8. **Matter Identity & Manufacturing Evidence Tracking** (`MatterManufacturingCredential` rework trail, `MatterIdentity` lifecycle with mock/development providers & fail-closed production refusal).
9. **Matter Commissioning Control Plane** (`CommissioningSession` → `CommissioningAttempt` → `MatterFabric`, provenance-aware evidence, `outcome_unknown` reconciliation workflow, fail-closed unavailable external controller).
10. **Matter Onboarding Codecs & SVG Label Studio** (Spec-verified Base-38 QR & 11-digit Verhoeff manual pairing codecs, versioned XSS-hardened SVG label templates, auditable `LabelPrintJob`, honest `blocked` state for production without bench secrets).
11. **Device Diagnostics & Fleet Health** (`POST /aura/diagnostics`, clock-skew protection, dynamic health/freshness derivation, 30-day TTL event stream, cross-domain operational view, fleet dashboard).

### 10.2 Active Production Blockers (Required Before Production Hardware Manufacturing)
1. **Production Matter Attestation PKI & HSM/KMS Provider:** CSA-approved PAA on DCL, VID/PID-bound PAI, FIPS 140-2 Level 2/3 HSM (or on-chip TRNG + Secure Boot/Flash Encryption) for DAC issuance, CSA Certification Declaration, and real X.509 chain verification (`chainVerified: true`).
2. **Physical Hardware-in-the-Loop (HIL) Verification:** End-to-end validation on real ESP32 silicon via USB UART with `esptool` + `esp-matter-mfg-tool`, confirming toolchain version matrix and real `hardware_tested` / `manufacturing_verified` runs (plus implementing firmware flashing in `esptool` provider if needed).
3. **Production Onboarding Payload Ingestion & Optical Scanner QA:** Passing real bench-generated public QR/manual payloads into `MatterOnboardingAsset` (unblocking production label printing) and verifying printed labels with Apple Home / Google Home scanners.
4. **Live External Matter Controller Integration:** Implementing authenticated controller adapters (e.g., Home Assistant / `chip-tool` / webhook read-back) to move `controller_verified` from `503` to operational.
5. **Multi-Instance Shared Storage & Synchronized Backups:** Shared filesystem (NFS/EFS/PVC) for `FIRMWARE_DIR` and coordinated DB + firmware + signing-key backup/DR procedures.

### 10.3 Planned / Roadmap / Deferred Features (For Clean-Room & Future Phases)
1. **Firmware Upload & Delete API/UI** *(capabilities `firmwares:upload` and `firmwares:delete` already reserved)* — Upload size bounds, server-side hashing, quarantine, optional malware scan, and safe deletion/archival.
2. **Authenticated Device Identity & Signed Device Reports** — Per-device cryptographic credentials / mTLS for `/aura/ota-result`, `/aura/diagnostics`, and OTA pulls; retiring legacy unauthenticated `Device.currentFirmware` references.
3. **ESP-IDF Secure Boot v2 Appended Signature Blocks** — Pluggable `esp-idf-secure-boot-v2` signer (4096-byte aligned appended block, magic `0xE7`) alongside detached `.sig`.
4. **Signed OTA Manifests & Channel-Aware Firmware Resolution** — Manifest-level signatures (`device → revision → artifact + sig`) and per-device `stable`/`beta`/`development` update channel routing.
5. **Fleet OTA Rollout Orchestration & Automated Rollback** — Multi-device rollouts, canary rings, percentage targeting, scheduling, automatic retries, automatic rollback, and download anomaly alerting.
6. **Signing Key Rotation, Multi-Key Trust Sets & HSM/KMS Signer** — Key import/rotation UI/API, signature revocation, trust-set management, and cloud/hardware KMS signing backend.
7. **Operator SSO (OIDC) & Hardware MFA (WebAuthn)** — Pluggable OIDC behind the existing session layer plus phishing-resistant MFA for privileged actions (signing, user management, agent credentials).
8. **Production-Grade Agent Authentication & Job Governance** — Agent mTLS / per-agent certificates, automated rotation schedules, job-subset scoping per bench/line, and stale/abandoned job timeout sweeps & alerting.
9. **Automated Retention Purge Jobs** — Scheduled enforcement of `AUDIT_LOG_RETENTION_DAYS`, `OTA_LOG_RETENTION_DAYS`, `DOWNLOAD_RECORD_RETENTION_DAYS`, and bench `MANUFACTURING_ARTIFACT_RETENTION_DAYS` (plus optional append-only/WORM audit export).
10. **Distributed Rate Limiting & Strict Startup Env Validation** — Redis-backed rate limiting for horizontal scaling beyond 2 instances, and full schema validation of all env vars at boot.
