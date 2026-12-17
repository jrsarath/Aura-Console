# Graph Report - Aura-Console  (2026-12-18)

## Corpus Check
- 334 files · ~160,358 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 6, .example 2, .css 1)

## Summary
- 2400 nodes · 7649 edges · 126 communities (96 shown, 30 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 448 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `df33e8f0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- users-page.tsx
- users.service.ts
- turbo run Flags and CLI Commands Reference
- Aura Console v3 — Module-by-Module Implementation Plan
- package.json
- devDependencies
- devices.dto.ts
- DownloadsService
- audit.controller.ts
- manufacturing-agent/package.json
- web/package.json
- manufacturing-batches.controller.ts
- Turborepo Skill Overview
- dependencies
- @nestjs/common
- tasks
- FirmwareReleasesController
- devices.service.ts
- auth.repository.ts
- provisioning-jobs.service.ts
- components.json
- helpers.ts
- postgres
- contracts/package.json
- create-test-app.ts
- dependencies
- steps
- isUuid
- shadcn/ui Skill
- app.module.ts
- scripts
- Base vs Radix API Rules
- .login
- configure-platform.ts
- FirmwareFsService
- Vercel Deployment Reference
- job-runner.ts
- compilerOptions
- migrate-radix-to-base Skill
- agent-provisioning.dto.ts
- signing.service.ts
- compilerOptions
- downloads.service.ts
- class-validator
- compilerOptions
- .create
- compilerOptions
- Overlays Props Migration Mapping
- Display, Toast, Form and Misc Props Mapping
- Turborepo Filter Syntax Reference
- agent-credentials.controller.ts
- allowBuilds
- Chat and Messaging Rules
- Styling and Customization Rules
- api/tsconfig.build.json
- compilerOptions
- scripts
- compilerOptions
- compilerOptions
- Disclosure and Toggle Family Props Mapping
- nest-cli.json
- devices.schema.ts
- interface
- Configuration Gotchas Guide
- Global Options Reference
- manufacturing-agent/tsconfig.build.json
- Class-String Rewrites (Layer 2)
- Menu Family Props Mapping
- shadcn CLI Commands (init, apply, add, search, view, docs, info, build)
- Global Hash Inputs vs Task Hash Inputs and global.inputs Folding
- PaginationCursor
- tsconfig.scripts.json
- shadcn/ui Logo
- Application Packages (apps/) vs Library Packages (packages/)
- ApiException
- Dual White Diagonal Slash Glyph on Rounded Black Badge
- Node.js Subpath Imports Over TypeScript paths and Project References
- Vercel Remote Cache and Self-Hosted Remote Cache Servers
- Environment Variables in Turborepo
- DatabaseService
- .claude/CLAUDE.md Graphify Skill Trigger
- Dependency Version Sync (syncpack, manypkg, sherif, pnpm catalogs)
- Workspace Configuration (pnpm, npm/yarn/bun/nub, aube, polyglot)
- Remote Cache Artifact Signing and Cache Read/Write Modes
- Content-Addressed Local Cache (.turbo/cache/*.tar.zst) Outputs and Logs
- Package-Level turbo.json Configurations with extends
- Transit Nodes Pattern for Parallel Cache-Invalidated Tasks
- Dev Task ^dev Pattern for turbo watch
- Non-Destructive Lifecycle Invariant
- manufacturing-profiles.controller.ts
- users.controller.ts
- firmware-ota.ts
- products.service.ts
- class-transformer
- AgentCredentialsService
- env.schema.ts
- UpdateFirmwareReleaseDto
- rbac.ts
- domains.ts
- users.policy.ts
- ProvisioningJobsController
- compilerOptions
- firmware-artifacts.repository.ts
- isUuid
- .sign
- app.test.tsx
- AuraTransaction
- auth-audit.ts
- database.service.ts
- FirmwareReleasesService
- UsersRepository
- .update
- ListOtaDeploymentsQueryDto
- OtaResultReportDto
- src/platform.test.ts
- FirmwareArtifactsController
- main.tsx
- @eslint/js
- FirmwareChannel
- scripts
- BoomTestController
- users.module.ts
- api/vitest.config.ts

## God Nodes (most connected - your core abstractions)
1. `ApiException` - 151 edges
2. `@nestjs/common` - 84 edges
3. `RequireCapability()` - 84 edges
4. `DatabaseService` - 54 edges
5. `cn()` - 51 edges
6. `isUuid()` - 45 edges
7. `Badge()` - 42 edges
8. `Button()` - 41 edges
9. `generateUuidV7()` - 40 edges
10. `PaginatedResponse` - 40 edges

## Surprising Connections (you probably didn't know these)
- `JobRunOutcome` --references--> `ProvisioningJobDto`  [EXTRACTED]
  apps/manufacturing-agent/src/job-runner.ts → packages/contracts/src/manufacturing.ts
- `ParsedArgs` --references--> `UserRole`  [EXTRACTED]
  apps/api/scripts/create-admin/index.ts → packages/contracts/src/roles.ts
- `AuthenticatedOperator` --references--> `Capability`  [EXTRACTED]
  apps/api/src/common/auth/rbac.ts → packages/contracts/src/roles.ts
- `AuthenticatedOperator` --references--> `UserRole`  [EXTRACTED]
  apps/api/src/common/auth/rbac.ts → packages/contracts/src/roles.ts
- `ApiExceptionOptions` --references--> `ApiFieldError`  [EXTRACTED]
  apps/api/src/common/errors/api-exception.ts → packages/contracts/src/errors.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **CI Affected Builds with Git History and Remote Caching** — agents_skills_turborepo_skill_affected_flag, agents_skills_turborepo_references_ci_rule_fetch_depth, agents_skills_turborepo_references_ci_github_actions_auth, agents_skills_turborepo_references_ci_patterns_strategies [EXTRACTED 1.00]
- **globalConfiguration and global.inputs Cache Hashing Model** — agents_skills_turborepo_skill_global_dependencies_pitfall, agents_skills_turborepo_references_caching_rule_hash_inputs, agents_skills_turborepo_references_caching_gotchas_miss_hit_causes [EXTRACTED 1.00]
- **Core Non-Negotiable System Invariants** — docs_aura_console_specsheet_strict_identity_separation, docs_aura_console_specsheet_honest_state_principle, docs_aura_console_specsheet_not_an_hsm, docs_aura_console_specsheet_non_destructive_lifecycle [EXTRACTED 1.00]
- **Aura Console Three-Plane Architecture** — docs_aura_console_specsheet_control_plane, docs_aura_console_specsheet_execution_plane, docs_aura_console_specsheet_operations_dashboard, docs_aura_console_specsheet_five_http_surfaces [EXTRACTED 1.00]
- **End-to-End Device Lifecycle Domain Model** — docs_aura_console_specsheet_product_catalogue, docs_aura_console_specsheet_physical_unit_layer, docs_aura_console_specsheet_firmware_signing_domain, docs_aura_console_specsheet_ota_delivery_control_plane, docs_aura_console_specsheet_provisioning_control_plane, docs_aura_console_specsheet_matter_identity_commissioning, docs_aura_console_specsheet_matter_codecs_label_studio, docs_aura_console_specsheet_device_diagnostics_health [EXTRACTED 1.00]
- **Monorepo Package Structure, Exports, and Dependency Isolation** — agents_skills_turborepo_references_best_practices_rule_apps_vs_packages, agents_skills_turborepo_references_best_practices_dependencies_install_where_used, agents_skills_turborepo_references_best_practices_packages_jit_vs_compiled, agents_skills_turborepo_references_boundaries_rule_checks [INFERRED 0.95]

## Communities (126 total, 30 thin omitted)

### Community 0 - "users-page.tsx"
Cohesion: 0.12
Nodes (119): AppShell(), NAV_SECTIONS, NavSection, IdentifierChip(), IdentifierKind, KIND_LABELS, OneTimeSecretDialog(), OneTimeSecretDialogProps (+111 more)

### Community 1 - "users.service.ts"
Cohesion: 0.25
Nodes (9): main(), parseCreateAdminArgs(), ParsedArgs, readStdin(), mapUserRowToDto(), UsersService, UserDto, UserStatus (+1 more)

### Community 2 - "turbo run Flags and CLI Commands Reference"
Cohesion: 0.20
Nodes (9): Cache & Debugging Flags (--cache, --graph, --summarize, --output-logs, --profile, -v), Execution Control Flags (--dry, --force, --concurrency, --continue, --only, --parallel), turbo run Flags and CLI Commands Reference, Turborepo Subcommands (boundaries, watch, prune, link, login, generate, docs, ls, query, devtools, daemon), UI Output Modes (--ui stream|tui) & TUI Keybinds, futureFlags (globalConfiguration, affectedUsingTaskInputs, watchUsingTaskInputs, filterUsingTasks, etc.), Task env, passThroughEnv, cache, persistent, interactive, outputLogs, with, interruptible, extends, turbo watch Reference (+1 more)

### Community 3 - "Aura Console v3 — Module-by-Module Implementation Plan"
Cohesion: 0.06
Nodes (41): AGENTS.md — Aura Console (v3 Clean-Room), Clean-Room Implementation Rules, Turborepo 2 + pnpm Workspaces Layout, Non-Negotiable Invariants, Architecture & Plane Separation, Aura Console Web SPA HTML Shell, Operator Auth, Sessions, CSRF, RBAC & Audit Trail, Control Plane (API Server) (+33 more)

### Community 4 - "package.json"
Cohesion: 0.13
Nodes (18): description, devDependencies, eslint@^9.25.0, globals@^16.0.0, prettier@^3.5.3, turbo@^2.5.0, typescript@^5.8.3, engines (+10 more)

### Community 5 - "devDependencies"
Cohesion: 0.07
Nodes (37): devDependencies, drizzle-kit@^0.31.0, @nestjs/cli@^11.0.7, @nestjs/testing@^11.1.0, pino-pretty@^13.2.0, supertest@^7.1.0, @swc/core@^1.11.21, testcontainers@^12.2.3 (+29 more)

### Community 6 - "devices.dto.ts"
Cohesion: 0.11
Nodes (8): DevicesController, BulkImportDeviceItemDto, BulkImportDevicesDto, BulkImportQueryDto, CreateDeviceDto, HardwareIdentityInputDto, ListDevicesQueryDto, UpdateDeviceDto

### Community 7 - "DownloadsService"
Cohesion: 0.12
Nodes (4): DownloadsController, DownloadStatsQueryDto, ListDownloadsQueryDto, DOWNLOAD_STATUSES

### Community 8 - "audit.controller.ts"
Cohesion: 0.10
Nodes (7): AuditController, ExportAuditLogsQueryDto, ListAuditLogsQueryDto, escapeCsvCell(), formatAuditLogsCsv(), sanitizeAuditMetadata(), sanitizeValue()

### Community 9 - "manufacturing-agent/package.json"
Cohesion: 0.09
Nodes (24): bin, aura-manufacturing-agent, dependencies, @aura/contracts@workspace:*, devDependencies, tsx@^4.19.3, @types/node@^22.15.3, vitest@^3.1.2 (+16 more)

### Community 10 - "web/package.json"
Cohesion: 0.09
Nodes (29): devDependencies, jsdom@^26.1.0, tailwindcss@^4.1.4, @tailwindcss/vite@^4.1.4, @testing-library/jest-dom@^6.6.3, @testing-library/react@^16.3.0, tw-animate-css@^1.2.5, @types/node@^22.15.3 (+21 more)

### Community 12 - "Turborepo Skill Overview"
Cohesion: 0.15
Nodes (16): Turborepo Task Orchestration Command Workflow, Dependency Management Guide, Creating Internal Packages Guide, Monorepo Best Practices Overview, Repository Structure Guide, Turborepo Boundaries Overview (Experimental), Tag-Based Boundary Rules (allow/deny dependencies and dependents), Debugging Cache Issues Guide (+8 more)

### Community 13 - "dependencies"
Cohesion: 0.08
Nodes (26): dependencies, @aura/contracts@workspace:*, class-validator@^0.14.1, cookie-parser@^1.4.7, dotenv@^16.5.0, drizzle-orm@^0.43.1, express@^5.2.1, @nestjs/common@^11.1.0 (+18 more)

### Community 14 - "@nestjs/common"
Cohesion: 0.10
Nodes (24): generateUuidV7(), decodeCursor(), encodeCursor(), mapAuditLogRowToDto(), AuditService, FirmwareArtifactsRepository, FirmwareReleasesRepository, HardwareRevisionsRepository (+16 more)

### Community 15 - "tasks"
Cohesion: 0.10
Nodes (20): dependsOn, inputs, outputs, cache, cache, dependsOn, persistent, dependsOn (+12 more)

### Community 17 - "devices.service.ts"
Cohesion: 0.12
Nodes (21): mapDeviceRowToDto(), assertDeviceTransition(), formatPublicDeviceId(), MAX_DEVICE_SEQUENCE, normalizeEfuseId(), normalizeMacAddress(), normalizeSerialNumber(), DeviceListFilter (+13 more)

### Community 18 - "auth.repository.ts"
Cohesion: 0.13
Nodes (8): mapSessionRowToDto(), AuthRepository, SessionWithUserRow, NewSessionRow, SessionRow, sessions, users, SessionInfoDto

### Community 19 - "provisioning-jobs.service.ts"
Cohesion: 0.05
Nodes (50): ManufacturingCredentialsController, toManufacturingCredentialDto(), assertBasenameOnlyToolchain(), assertOptionalSafeRef(), CREDENTIAL_PROFILE_CATALOGUE, CredentialProfileMetadata, deriveHardwareVerification(), validateManufacturingEvidencePayload() (+42 more)

### Community 20 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 21 - "helpers.ts"
Cohesion: 0.17
Nodes (18): enumCheck(), agentCredentials, devices, FirmwareReleaseRow, firmwareReleases, NewFirmwareReleaseRow, NewOtaAttemptRow, NewOtaDeploymentRow (+10 more)

### Community 22 - "postgres"
Cohesion: 0.11
Nodes (17): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, timeout, environment (+9 more)

### Community 23 - "contracts/package.json"
Cohesion: 0.12
Nodes (17): devDependencies, vitest@^3.1.2, exports, vitest, main, module, name, private (+9 more)

### Community 24 - "create-test-app.ts"
Cohesion: 0.19
Nodes (10): createTestApp(), TestAppHandle, StartedTestPostgres, startTestPostgres(), AuthSession, AuthSession, LoginCookies, AuthSession (+2 more)

### Community 25 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, @aura/contracts@workspace:*, class-variance-authority@^0.7.1, clsx@^2.1.1, cn@^0.5.2, lucide-react@^0.503.0, radix-ui@^1.8.4, react@^19.1.0 (+7 more)

### Community 26 - "steps"
Cohesion: 0.12
Nodes (16): jobs, verify, name, on, pull_request, push, branches, branches (+8 more)

### Community 28 - "shadcn/ui Skill"
Cohesion: 0.14
Nodes (12): shadcn CLI Reference, Framework Templates and Monorepo Support, Registry Address Schemes and Dependencies, Registry Authoring and Addresses, Source vs Built Registry Mental Model, Icons Rules, Pass Icons as Component Objects, shadcn/ui Skill (+4 more)

### Community 29 - "app.module.ts"
Cohesion: 0.06
Nodes (16): AgentCredentialsModule, AgentProvisioningModule, AuditModule, DeviceSurfaceModule, DevicesModule, FirmwareArtifactsModule, FirmwareArtifactsService, FirmwareReleasesModule (+8 more)

### Community 30 - "scripts"
Cohesion: 0.12
Nodes (17): scripts, build, clean, cli:create-admin, cli:create-agent, cli:signing-generate-key, db:generate, db:migrate (+9 more)

### Community 31 - "Base vs Radix API Rules"
Cohesion: 0.14
Nodes (13): Checkbox Indeterminate Split and Switch Mapping, Form Controls Props Mapping, RadioGroup and Radio Namespace Split Mapping, Select Portal-Positioner-Popup and GroupLabel Mapping, Slider Control-Track-Indicator and thumbAlignment Mapping, Radix-to-Base UI Coverage Matrix, Universal Migration Patterns and Matrix, Dual Radix Import Forms to Base UI Subpaths (+5 more)

### Community 32 - ".login"
Cohesion: 0.23
Nodes (4): AdminAuthenticatedRequest, AuthenticatedOnly(), AuthController, AuthSessionResponse

### Community 33 - "configure-platform.ts"
Cohesion: 0.06
Nodes (47): configurePlatform(), ConfigurePlatformOptions, CONTENT_SECURITY_POLICY, flattenValidationErrors(), AllExceptionsFilter, DEFAULT_CODES, extractFieldErrors(), isPgUniqueViolation() (+39 more)

### Community 35 - "Vercel Deployment Reference"
Cohesion: 0.17
Nodes (10): Vercel Deployment Reference, Vercel Monorepo Root Directory & Build Command, Vercel Automatic Remote Cache, turbo-ignore Ignored Build Step on Vercel, turbo-ignore CLI Usage & Exit Codes, Environment Variable Gotchas, Next.js .env Configuration & global.inputs Opt-Out Example, Automatic Framework Inference & Opt-Out (--framework-inference=false) (+2 more)

### Community 36 - "job-runner.ts"
Cohesion: 0.05
Nodes (58): filterByPrefix(), generate(), main(), readStdin(), ALLOWED_EXCEPTIONS, MODULE_KINDS, MODULES_ROOT, SRC_ROOT (+50 more)

### Community 37 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, lib, noFallthroughCasesInSwitch, noImplicitOverride, noUncheckedIndexedAccess (+4 more)

### Community 38 - "migrate-radix-to-base Skill"
Cohesion: 0.20
Nodes (7): migrate-radix-to-base Skill, Per-Component .migration Report Format, Migration Preflight Workflow, Progressive Strangler-Fig Migration Mode, Whole-Project Migration Mode, Tooltip Arrow Classes and Accordion Panel Inner Div Shape, Target Wrapper Shapes (Golden-Derived)

### Community 39 - "agent-provisioning.dto.ts"
Cohesion: 0.13
Nodes (15): AgentAuthenticatedRequest, AgentProvisioningController, ArtifactRefInputDto, AttestationInputDto, ClaimNextJobDto, FailedManufacturingContextDto, HardwareIdentityInputDto, ManufacturingEvidenceInputDto (+7 more)

### Community 40 - "signing.service.ts"
Cohesion: 0.08
Nodes (18): compareBinFiles(), decodeFirmwareId(), encodeFirmwareId(), FirmwareFsService, ResolvedFirmwareFile, mapFirmwareArtifactRowToDto(), mapSignatureRowToDto(), SigningRepository (+10 more)

### Community 41 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, declaration, declarationDir, module, moduleResolution, outDir, rootDir, exclude (+3 more)

### Community 42 - "downloads.service.ts"
Cohesion: 0.16
Nodes (8): mapDownloadRowToDto(), DownloadsModule, ALLOWLISTED_HEADERS, DownloadsService, pickDiagnosticHeaders(), DownloadDto, DownloadStatsDto, FirmwareFileEntryDto

### Community 43 - "class-validator"
Cohesion: 0.07
Nodes (17): FirmwareReferenceInputDto, ChangePasswordDto, LoginDto, CreateManufacturingBatchDto, ListManufacturingBatchesQueryDto, UpdateManufacturingBatchDto, CreateManufacturingProfileDto, ListManufacturingProfilesQueryDto (+9 more)

### Community 44 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, baseUrl, emitDecoratorMetadata, experimentalDecorators, isolatedModules, module, moduleResolution, outDir (+5 more)

### Community 46 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, declaration, module, moduleResolution, outDir, rootDir, exclude, extends (+2 more)

### Community 47 - "Overlays Props Migration Mapping"
Cohesion: 0.22
Nodes (9): Per-Component Consumer Call-Site Prop Mapping, Consumer-Side Prop Changes Reference, Event-Details Callback Signature Rule, App Code Consumer Sweep Procedure, Dialog and AlertDialog Backdrop/Popup/Focus Mapping, Overlays Props Migration Mapping, HoverCard to PreviewCard Migration Mapping, Popover Positioner, Anchor and Dismiss Reason Mapping (+1 more)

### Community 48 - "Display, Toast, Form and Misc Props Mapping"
Cohesion: 0.22
Nodes (9): Display, Toast, Form and Misc Props Mapping, Form, Field and Fieldset Split Model, Label, AspectRatio, VisuallyHidden and AccessibleIcon Replacements, Progress Track and Indicator Mapping, ScrollArea, Separator and Avatar Mapping, Forms and Inputs Rules, FieldGroup, Field and FieldSet Layout Rules, InputGroup and InputGroupAddon Composition (+1 more)

### Community 49 - "Turborepo Filter Syntax Reference"
Cohesion: 0.20
Nodes (8): Package Selection Flags (--filter, pkg#task, --affected), Passing Script Arguments After --, turbo run CLI Rule, Common Filter Patterns, Intersection Syntax ({./apps/*}[ref]), Exclusions & CI/CD Patterns, --affected & Base Branch Resolution (TURBO_SCM_BASE, GITHUB_BASE_REF), Git Comparison Filters ([ref], ...[ref]) & Package/Directory/Dependency/Negation Filters, Turborepo Filter Syntax Reference

### Community 50 - "agent-credentials.controller.ts"
Cohesion: 0.12
Nodes (6): AgentCredentialsController, CreateAgentCredentialDto, ListAgentCredentialsQueryDto, RotateAgentCredentialDto, AGENT_CREDENTIAL_STATUSES, AgentCredentialStatus

### Community 51 - "allowBuilds"
Cohesion: 0.22
Nodes (8): allowBuilds, cpu-features, esbuild, protobufjs, @scarf/scarf, ssh2, @swc/core, packages

### Community 52 - "Chat and Messaging Rules"
Cohesion: 0.25
Nodes (6): Chat and Messaging Rules, Message, Bubble, Attachment and Marker Primitives, Component Composition Rules, Items Inside Group Component Rule, Overlay Selection and Required Accessibility Titles, Card, Tabs, Avatar, Toast, Alert, Empty and Button Loading

### Community 53 - "Styling and Customization Rules"
Cohesion: 0.25
Nodes (7): OKLCH Semantic CSS Color Variables, Tailwind v4 @theme inline vs Tailwind v3 Color Registration, Customization and Theming Reference, Styling and Customization Rules, gap-*, size-*, truncate and cn() Utility Rules, No Manual Overlay z-index and Built-In shimmer/scroll-fade, Semantic Color Tokens, Variants and Layout-Only className

### Community 54 - "api/tsconfig.build.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ./tsconfig.json

### Community 55 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, module, moduleResolution, noEmit, rootDir, extends, include, ../../tsconfig.base.json

### Community 56 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, clean, dev, lint, preview, test, typecheck

### Community 57 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, baseUrl, jsx, lib, module, moduleResolution, noEmit, paths (+3 more)

### Community 58 - "compilerOptions"
Cohesion: 0.22
Nodes (8): compilerOptions, module, moduleResolution, noEmit, rootDir, extends, include, ../../tsconfig.base.json

### Community 59 - "Disclosure and Toggle Family Props Mapping"
Cohesion: 0.33
Nodes (7): Accordion Props and Panel Mapping, Collapsible Props and Panel Mapping, Disclosure and Toggle Family Props Mapping, Tabs Manual Activation and Indicator Mapping, Toggle and ToggleGroup Array Value Mapping, Toolbar Composed ToggleGroup Mapping, ToggleGroup, Slider and Accordion Value Shape Rules

### Community 60 - "nest-cli.json"
Cohesion: 0.29
Nodes (6): collection, compilerOptions, deleteOutDir, tsConfigPath, $schema, sourceRoot

### Community 61 - "devices.schema.ts"
Cohesion: 0.17
Nodes (16): hardwareRevisions, manufacturingBatches, ManufacturingBatchRow, NewManufacturingBatchRow, manufacturingProfiles, products, BATCH_STATUSES, BATCH_TRANSITIONS (+8 more)

### Community 62 - "interface"
Cohesion: 0.33
Nodes (5): interface, display_name, icon_large, icon_small, short_description

### Community 63 - "Configuration Gotchas Guide"
Cohesion: 0.24
Nodes (7): futureFlags.globalConfiguration & global.inputs Behavior, Configuration Gotchas Guide, Transit Nodes Pattern for Parallel Dependency-Aware Caching, Experimental Task command Field (Per-Toolchain Map & Argument Array), dependsOn (^task, task, pkg#task) & Transit Nodes, Task inputs ($TURBO_DEFAULT$, $TURBO_ROOT$, global.inputs) & outputs Globs, Task Configuration Reference

### Community 64 - "Global Options Reference"
Cohesion: 0.25
Nodes (7): Global Options Reference, remoteCache Configuration Block, Global Configuration Keys (globalEnv, globalDependencies, globalPassThroughEnv, cacheDir, envMode, ui, concurrency), Git Worktree Cache Sharing, turbo.json Configuration Overview, Package Configurations (extends, $TURBO_EXTENDS$, Task Exclusion), turbo.jsonc Comments Support

### Community 65 - "manufacturing-agent/tsconfig.build.json"
Cohesion: 0.29
Nodes (6): compilerOptions, noEmit, outDir, exclude, extends, ./tsconfig.json

### Community 66 - "Class-String Rewrites (Layer 2)"
Cohesion: 0.40
Nodes (3): Base UI CSS Custom Properties Mapping, Base UI Data-Attribute Selectors Mapping, Class-String Rewrites (Layer 2)

### Community 67 - "Menu Family Props Mapping"
Cohesion: 0.50
Nodes (5): ContextMenu Mapping and Dropped Modal/Disabled Props, Menu Family Props Mapping, DropdownMenu to Menu Mapping, Menubar Container and Menu Delegation, NavigationMenu Anchored Viewport and Delay Mapping

### Community 68 - "shadcn CLI Commands (init, apply, add, search, view, docs, info, build)"
Cohesion: 0.40
Nodes (4): shadcn CLI Commands (init, apply, add, search, view, docs, info, build), shadcn MCP Server Reference, Namespaced and Authenticated Registries Configuration, shadcn MCP Registry Tools

### Community 70 - "PaginationCursor"
Cohesion: 0.16
Nodes (10): AuditListFilter, AuditRepository, AuditLogRow, auditLogs, NewAuditLogRow, AuditListQuery, RecordAuditInput, AuditAction (+2 more)

### Community 71 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ./tsconfig.json

### Community 73 - "shadcn/ui Logo"
Cohesion: 0.67
Nodes (3): Black Rounded Square with Two Parallel White Diagonal Pill Bars, shadcn Skill Brand Icon Asset, shadcn/ui Logo

### Community 74 - "Application Packages (apps/) vs Library Packages (packages/)"
Cohesion: 0.67
Nodes (3): JIT vs Compiled Package Strategies, Application Packages (apps/) vs Library Packages (packages/), Workspace Boundary Violations and Circular Dependency Checks

### Community 75 - "ApiException"
Cohesion: 0.14
Nodes (17): ApiException, isProvisioningJobStale(), PROVISIONING_STALE_THRESHOLD_MS, toProvisioningAttemptDto(), toProvisioningJobDto(), ProvisioningJobsRepository, ProvisioningAttemptRow, ProvisioningJobRow (+9 more)

### Community 79 - "Environment Variables in Turborepo"
Cohesion: 0.50
Nodes (4): global.env and global.passThroughEnv Rename under globalConfiguration, Hashed (env/globalEnv) vs Runtime-Only (passThroughEnv/globalPassThroughEnv), Environment Variables in Turborepo, Env Variable Wildcards (*) and Negation (!)

### Community 92 - "manufacturing-profiles.controller.ts"
Cohesion: 0.22
Nodes (7): PaginationCursor, mapManufacturingProfileRowToDto(), ManufacturingProfileRow, NewManufacturingProfileRow, ManufacturingProfilesService, normalizeEspMatter(), ManufacturingProfileDto

### Community 93 - "users.controller.ts"
Cohesion: 0.21
Nodes (6): CreateUserDto, ListUsersQueryDto, ResetUserPasswordDto, UpdateUserDto, USER_STATUSES, USER_ROLES

### Community 94 - "firmware-ota.ts"
Cohesion: 0.14
Nodes (13): FIRMWARE_RELEASE_TRANSITIONS, FirmwareArtifactBuildDto, OTA_ATTEMPT_STATUSES, OTA_ATTEMPT_TRANSITIONS, OTA_DEPLOYMENT_TRANSITIONS, OtaAttemptStatus, OtaReportResponseDto, RELEASE_BLOCKING_REASONS (+5 more)

### Community 95 - "products.service.ts"
Cohesion: 0.09
Nodes (12): ProductsController, CreateProductDto, ListProductsQueryDto, UpdateProductDto, deriveProductSlug(), mapProductRowToDto(), ProductsModule, NewProductRow (+4 more)

### Community 96 - "class-transformer"
Cohesion: 0.08
Nodes (13): class-transformer@^0.5.1, FirmwareArtifactBuildInputDto, ImportFirmwareArtifactDto, ListFirmwareArtifactsQueryDto, CreateHardwareRevisionDto, ListHardwareRevisionsQueryDto, UpdateHardwareRevisionDto, mapHardwareRevisionRowToDto() (+5 more)

### Community 97 - "AgentCredentialsService"
Cohesion: 0.13
Nodes (12): deriveEffectiveAgentStatus(), mapAgentCredentialRowToDto(), AgentCredentialsRepository, AgentCredentialRow, NewAgentCredentialRow, AgentCredentialsService, generateAgentToken(), sha256Hex() (+4 more)

### Community 98 - "env.schema.ts"
Cohesion: 0.15
Nodes (8): assertSeedAllowed(), main(), AppModule, loadAppConfig(), parseBooleanFlag(), parseTrustProxy(), rawEnvSchema, dotenv

### Community 99 - "UpdateFirmwareReleaseDto"
Cohesion: 0.19
Nodes (5): CreateFirmwareReleaseDto, ListFirmwareReleasesQueryDto, UpdateFirmwareReleaseDto, FIRMWARE_CHANNELS, FIRMWARE_RELEASE_STATUSES

### Community 100 - "rbac.ts"
Cohesion: 0.14
Nodes (11): AUTHENTICATED_ONLY_META_KEY, AuthenticatedOperator, CAPABILITY_META_KEY, CapabilityGuard, PUBLIC_ADMIN_META_KEY, PublicAdminRoute(), AuthModule, CreatedSession (+3 more)

### Community 101 - "domains.ts"
Cohesion: 0.11
Nodes (18): AGENT_REPORTABLE_ERROR_CODES, COMMISSIONING_STATUSES, DEVICE_FRESHNESS_STATES, DEVICE_HEALTH_STATUSES, DeviceFreshnessState, DeviceHealthStatus, DIAGNOSTIC_CATEGORIES, DIAGNOSTIC_SEVERITIES (+10 more)

### Community 102 - "users.policy.ts"
Cohesion: 0.14
Nodes (8): COMMON_PASSWORDS, computeLockoutDurationMs(), LOCKOUT_MAX_MINUTES, LOCKOUT_THRESHOLD, PasswordPolicyContext, scryptAsync(), UsersPolicy, ResetPasswordResponse

### Community 104 - "compilerOptions"
Cohesion: 0.50
Nodes (3): compilerOptions, baseUrl, paths

### Community 105 - "firmware-artifacts.repository.ts"
Cohesion: 0.48
Nodes (3): FirmwareArtifactRow, firmwareArtifacts, NewFirmwareArtifactRow

### Community 107 - ".sign"
Cohesion: 0.17
Nodes (3): SigningController, SignFirmwareDto, VerifyFirmwareDto

### Community 108 - "app.test.tsx"
Cohesion: 0.21
Nodes (12): App(), makeSession(), renderWithSession(), readInitialTheme(), ThemeContext, ThemeContextValue, ThemePreference, ThemeProvider() (+4 more)

### Community 109 - "AuraTransaction"
Cohesion: 0.14
Nodes (11): AuraTransaction, RecordAuditOptions, mapOtaAttemptRowToDto(), mapOtaDeploymentRowToDto(), OtaDeploymentsRepository, OtaAttemptRow, OtaDeploymentRow, OtaDeploymentsService (+3 more)

### Community 110 - "auth-audit.ts"
Cohesion: 0.15
Nodes (12): NavItem, AUDIT_ACTIONS, AUDIT_ACTOR_TYPES, AUDIT_RESULTS, CreateUserResponse, FAIL_CLOSED_AUDIT_ACTIONS, ADMIN_EXTRA_CAPABILITIES, ALL_CAPABILITIES (+4 more)

### Community 111 - "database.service.ts"
Cohesion: 0.22
Nodes (6): AuraDatabase, DownloadsRepository, DownloadRow, downloads, NewDownloadRow, DownloadStatus

### Community 113 - "UsersRepository"
Cohesion: 0.19
Nodes (5): USER_PUBLIC_COLUMNS, UsersRepository, NewUserRow, PublicUserRow, UserRow

### Community 115 - "ListOtaDeploymentsQueryDto"
Cohesion: 0.19
Nodes (3): CreateOtaDeploymentDto, ListOtaDeploymentsQueryDto, OTA_DEPLOYMENT_STATUSES

### Community 116 - "OtaResultReportDto"
Cohesion: 0.25
Nodes (3): OtaResultReportDto, OTA_DEVICE_REPORT_RESULTS, OtaDeviceReportResult

### Community 117 - "src/platform.test.ts"
Cohesion: 0.33
Nodes (4): isApiErrorCode(), defineTransitions(), isTerminalState(), TransitionTable

### Community 119 - "main.tsx"
Cohesion: 0.33
Nodes (4): react-dom@^19.1.0, queryClient, rootEl, react-dom

### Community 120 - "@eslint/js"
Cohesion: 0.27
Nodes (6): eslint-plugin-react-hooks@^5.2.0, @eslint/js@^9.25.0, typescript-eslint@^8.31.0, @eslint/js, eslint-plugin-react-hooks, typescript-eslint

### Community 121 - "FirmwareChannel"
Cohesion: 0.54
Nodes (4): mapFirmwareReleaseRowToDto(), FirmwareChannel, FirmwareReleaseStatus, FirmwareReleaseDto

### Community 122 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, clean, dev, format, format:check, lint, test (+1 more)

## Knowledge Gaps
- **113 isolated node(s):** `RFC-9562`, `./tsconfig.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+108 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 724 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **30 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ApiException` connect `ApiException` to `users.service.ts`, `devices.dto.ts`, `manufacturing-batches.controller.ts`, `@nestjs/common`, `FirmwareReleasesController`, `devices.service.ts`, `provisioning-jobs.service.ts`, `isUuid`, `app.module.ts`, `.login`, `configure-platform.ts`, `FirmwareFsService`, `agent-provisioning.dto.ts`, `signing.service.ts`, `downloads.service.ts`, `.create`, `agent-credentials.controller.ts`, `manufacturing-profiles.controller.ts`, `products.service.ts`, `class-transformer`, `AgentCredentialsService`, `UpdateFirmwareReleaseDto`, `rbac.ts`, `users.policy.ts`, `isUuid`, `.sign`, `AuraTransaction`, `FirmwareReleasesService`, `.update`, `FirmwareArtifactsController`, `FirmwareChannel`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **What connects `RFC-9562`, `./tsconfig.json`, `../../tsconfig.base.json` to the rest of the system?**
  _113 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `users-page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11722970249133274 - nodes in this community are weakly interconnected._
- **Why does `RequireCapability()` connect `isUuid` to `users.service.ts`, `devices.dto.ts`, `DownloadsService`, `audit.controller.ts`, `manufacturing-batches.controller.ts`, `@nestjs/common`, `FirmwareReleasesController`, `provisioning-jobs.service.ts`, `app.module.ts`, `configure-platform.ts`, `downloads.service.ts`, `.create`, `agent-credentials.controller.ts`, `products.service.ts`, `UpdateFirmwareReleaseDto`, `rbac.ts`, `ProvisioningJobsController`, `isUuid`, `.sign`, `.update`, `FirmwareArtifactsController`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `Aura Console v3 — Module-by-Module Implementation Plan` be split into smaller, more focused modules?**
  _Cohesion score 0.05609756097560976 - nodes in this community are weakly interconnected._
- **Why does `@nestjs/common` connect `@nestjs/common` to `users.service.ts`, `devDependencies`, `devices.dto.ts`, `dependencies`, `devices.service.ts`, `auth.repository.ts`, `provisioning-jobs.service.ts`, `helpers.ts`, `create-test-app.ts`, `app.module.ts`, `configure-platform.ts`, `signing.service.ts`, `downloads.service.ts`, `agent-credentials.controller.ts`, `devices.schema.ts`, `PaginationCursor`, `DatabaseService`, `manufacturing-profiles.controller.ts`, `products.service.ts`, `UpdateFirmwareReleaseDto`, `rbac.ts`, `users.policy.ts`, `firmware-artifacts.repository.ts`, `isUuid`, `database.service.ts`, `UsersRepository`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.13450292397660818 - nodes in this community are weakly interconnected._