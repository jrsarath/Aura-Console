# Graph Report - Aura-Console  (2026-12-18)

## Corpus Check
- 482 files · ~222,315 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 6, .example 2, .css 1)

## Summary
- 3319 nodes · 10484 edges · 194 communities (147 shown, 47 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 660 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `70c94f6a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- AgentCredentialsService
- .resetPassword
- turbo run Flags and CLI Commands Reference
- AGENTS.md — Aura Console (v3 Clean-Room)
- package.json
- otaDeployments.service.ts
- devices.dto.ts
- svgSanitizer.ts
- commissioning.schema.ts
- manufacturing-agent/package.json
- web/package.json
- cn
- Turborepo Skill Overview
- env.schema.ts
- audit.repository.ts
- tasks
- generateUuidV7
- .findById
- MetricsServerService
- hardwareRevisions.controller.ts
- components.json
- catalogue.ts
- api
- contracts/package.json
- createTestApp.ts
- matter.ts
- steps
- diagnostics.schema.ts
- shadcn/ui Skill
- [3.0.0] — Clean-Room Release
- scripts
- Base vs Radix API Rules
- rbac.ts
- domains.ts
- FirmwareReleasesPage.tsx
- Vercel Deployment Reference
- types.ts
- compilerOptions
- migrate-radix-to-base Skill
- contracts/src/index.ts
- .create
- compilerOptions
- AdminAuthenticatedRequest
- manufacturingBatches.controller.ts
- compilerOptions
- OverviewPage.tsx
- compilerOptions
- Overlays Props Migration Mapping
- Display, Toast, Form and Misc Props Mapping
- Turborepo Filter Syntax Reference
- DevicesService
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
- DownloadsService
- interface
- Configuration Gotchas Guide
- Global Options Reference
- manufacturing-agent/tsconfig.build.json
- Class-String Rewrites (Layer 2)
- Menu Family Props Mapping
- shadcn CLI Commands (init, apply, add, search, view, docs, info, build)
- Global Hash Inputs vs Task Hash Inputs and global.inputs Folding
- adminFetch
- tsconfig.scripts.json
- health.controller.ts
- shadcn/ui Logo
- Application Packages (apps/) vs Library Packages (packages/)
- .record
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
- manufacturingProfiles.dto.ts
- .update
- app.module.ts
- .findById
- MatterIdentitiesController
- ManufacturingBatchesRepository
- configurePlatform.ts
- AgentCredentialsController
- apiException.ts
- Aura Console v3 — Refinement & Release-Readiness Plan
- ref_node_path
- firmwareReleases.repository.ts
- compilerOptions
- dependencies
- router.tsx
- downloads.service.ts
- IngestDiagnosticsDto
- api/package.json
- createAdmin/index.ts
- .reportDiagnostics
- authAudit.ts
- onboardingAssets.controller.ts
- matterIdentities.controller.ts
- jobRunner.ts
- ListAuditLogsQueryDto
- UpdateProductDto
- CreateAgentCredentialDto
- LabelStudioController
- labelStudio.controller.ts
- @eslint/js
- scripts
- BoomTestController
- AgentProvisioningController
- OnboardingAssetsController
- class-validator
- StatusBadge.tsx
- .generate
- AgentApiClient
- security.ts
- RetentionService
- ProvisioningJobsController
- diagnostics.service.ts
- App.test.tsx
- downloads.controller.ts
- Physical-Unit Layer (ManufacturingBatch, DeviceSequence, Device)
- OnboardingAssetsService
- RequireCapability
- manufacturingCredentials.service.ts
- matter-codec/package.json
- manufacturingProfiles.controller.ts
- Manufacturing Bench Setup — `@aura/manufacturing-agent`
- Deployment Runbook — Aura Console v3
- commissioning.controller.ts
- web/eslint.config.mjs
- Backup & Restore Runbook — Aura Console v3
- frontendStructure.test.ts
- ListProvisioningJobsQueryDto
- compilerOptions
- Aura Console — Clean-Room Technical Specification Sheet
- vite.config.ts
- compilerOptions
- users.dto.ts
- Aura Console v3 — Module-by-Module Implementation Plan
- matter-codec/tsconfig.json
- .record
- Frontend Guidelines — Aura Console (`apps/web`)
- Frontend Structure & Naming Conventions (`apps/web`)
- .create
- ListOtaDeploymentsQueryDto
- SearchQueryDto
- DevicesPage.tsx
- FirmwareFsService
- `@aura/api` — Aura Console Control Plane
- apiClient.ts
- UsersRepository
- provisioningJobs.module.ts
- ThemeProvider.tsx
- FirmwareArtifactsRepository
- threat-model.md
- LoginDto
- SigningModule
- users.policy.ts
- DiagnosticsController
- FirmwaresPage.tsx
- .list
- Architecture
- diagnostics.ts
- class-validator
- auth.repository.ts
- .sign
- app.module.ts
- deviceSurface.module.ts
- onboardingAssets.schema.ts
- ManufacturingBatchesModule
- moduleStructure.test.ts
- LabelTemplatesPage.tsx
- downloads.module.ts
- main.tsx

## God Nodes (most connected - your core abstractions)
1. `ApiException` - 195 edges
2. `RequireCapability()` - 133 edges
3. `@nestjs/common` - 112 edges
4. `DatabaseService` - 84 edges
5. `AuraTransaction` - 68 edges
6. `generateUuidV7()` - 59 edges
7. `cn()` - 57 edges
8. `adminFetch()` - 54 edges
9. `AuditService` - 53 edges
10. `Button()` - 53 edges

## Surprising Connections (you probably didn't know these)
- `R2.3 PostgreSQL Hardening & Graceful Shutdown` --references--> `DatabaseService`  [INFERRED]
  docs/refinement-plan.md → apps/api/src/infrastructure/database/database.service.ts
- `Added` --references--> `TargetLock`  [INFERRED]
  CHANGELOG.md → apps/manufacturing-agent/src/targetLock.ts
- `Hardware-in-the-Loop (HIL) Verification Checklist — ESP32 / Matter` --references--> `TargetLock`  [INFERRED]
  docs/manufacturing/hil-checklist.md → apps/manufacturing-agent/src/targetLock.ts
- `R2.4 Distributed-Ready Rate Limiting` --references--> `RateLimiterStore`  [INFERRED]
  docs/refinement-plan.md → apps/api/src/infrastructure/rateLimit/rateLimiter.ts
- `R3.2 Full 10-Point Bench `--preflight` (Spec §7.2)` --references--> `loadAgentConfig()`  [INFERRED]
  docs/refinement-plan.md → apps/manufacturing-agent/src/config.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **CI Affected Builds with Git History and Remote Caching** — agents_skills_turborepo_skill_affected_flag, agents_skills_turborepo_references_ci_rule_fetch_depth, agents_skills_turborepo_references_ci_github_actions_auth, agents_skills_turborepo_references_ci_patterns_strategies [EXTRACTED 1.00]
- **globalConfiguration and global.inputs Cache Hashing Model** — agents_skills_turborepo_skill_global_dependencies_pitfall, agents_skills_turborepo_references_caching_rule_hash_inputs, agents_skills_turborepo_references_caching_gotchas_miss_hit_causes [EXTRACTED 1.00]
- **Core Non-Negotiable System Invariants** — docs_aura_console_specsheet_strict_identity_separation, docs_aura_console_specsheet_honest_state_principle, docs_aura_console_specsheet_not_an_hsm, docs_aura_console_specsheet_non_destructive_lifecycle [EXTRACTED 1.00]
- **Aura Console Three-Plane Architecture** — docs_aura_console_specsheet_control_plane, docs_aura_console_specsheet_execution_plane, docs_aura_console_specsheet_operations_dashboard, docs_aura_console_specsheet_five_http_surfaces [EXTRACTED 1.00]
- **End-to-End Device Lifecycle Domain Model** — docs_aura_console_specsheet_product_catalogue, docs_aura_console_specsheet_physical_unit_layer, docs_aura_console_specsheet_firmware_signing_domain, docs_aura_console_specsheet_ota_delivery_control_plane, docs_aura_console_specsheet_provisioning_control_plane, docs_aura_console_specsheet_matter_identity_commissioning, docs_aura_console_specsheet_matter_codecs_label_studio, docs_aura_console_specsheet_device_diagnostics_health [EXTRACTED 1.00]
- **Monorepo Package Structure, Exports, and Dependency Isolation** — agents_skills_turborepo_references_best_practices_rule_apps_vs_packages, agents_skills_turborepo_references_best_practices_dependencies_install_where_used, agents_skills_turborepo_references_best_practices_packages_jit_vs_compiled, agents_skills_turborepo_references_boundaries_rule_checks [INFERRED 0.95]

## Communities (194 total, 47 thin omitted)

### Community 0 - "AgentCredentialsService"
Cohesion: 0.15
Nodes (11): deriveEffectiveAgentStatus(), mapAgentCredentialRowToDto(), AgentCredentialsRepository, AgentCredentialRow, NewAgentCredentialRow, AgentCredentialsService, generateAgentToken(), sha256Hex() (+3 more)

### Community 2 - "turbo run Flags and CLI Commands Reference"
Cohesion: 0.20
Nodes (9): Cache & Debugging Flags (--cache, --graph, --summarize, --output-logs, --profile, -v), Execution Control Flags (--dry, --force, --concurrency, --continue, --only, --parallel), turbo run Flags and CLI Commands Reference, Turborepo Subcommands (boundaries, watch, prune, link, login, generate, docs, ls, query, devtools, daemon), UI Output Modes (--ui stream|tui) & TUI Keybinds, futureFlags (globalConfiguration, affectedUsingTaskInputs, watchUsingTaskInputs, filterUsingTasks, etc.), Task env, passThroughEnv, cache, persistent, interactive, outputLogs, with, interruptible, extends, turbo watch Reference (+1 more)

### Community 3 - "AGENTS.md — Aura Console (v3 Clean-Room)"
Cohesion: 0.13
Nodes (15): AGENTS.md — Aura Console (v3 Clean-Room), Clean-Room Implementation Rules, Turborepo 2 + pnpm Workspaces Layout, Non-Negotiable Invariants, Architecture & Plane Separation, Operator Auth, Sessions, CSRF, RBAC & Audit Trail, Five Distinct HTTP Surfaces, Honest-State / Non-Fabrication Principle (+7 more)

### Community 4 - "package.json"
Cohesion: 0.13
Nodes (18): description, devDependencies, eslint@^9.25.0, globals@^16.0.0, prettier@^3.5.3, turbo@^2.5.0, typescript@^5.8.3, engines (+10 more)

### Community 5 - "otaDeployments.service.ts"
Cohesion: 0.07
Nodes (16): OtaResultReportDto, OtaDeploymentsController, mapOtaAttemptRowToDto(), mapOtaDeploymentRowToDto(), OtaDeploymentsRepository, NewOtaAttemptRow, NewOtaDeploymentRow, OtaAttemptRow (+8 more)

### Community 6 - "devices.dto.ts"
Cohesion: 0.18
Nodes (7): BulkImportDeviceItemDto, BulkImportDevicesDto, BulkImportQueryDto, CreateDeviceDto, HardwareIdentityInputDto, ListDevicesQueryDto, UpdateDeviceDto

### Community 7 - "svgSanitizer.ts"
Cohesion: 0.12
Nodes (15): @xmldom/xmldom@^0.9.8, buildQrSvgGroup(), composeBatchSheetSvg(), escapeXml(), LabelRenderContext, renderLabelSvg(), ALLOWED_LABEL_VARIABLES, ALLOWED_VAR_SET (+7 more)

### Community 8 - "commissioning.schema.ts"
Cohesion: 0.10
Nodes (19): toCommissioningAttemptDto(), toCommissioningSessionDto(), toMatterFabricDto(), CommissioningRepository, CommissioningAttemptRow, commissioningAttempts, CommissioningSessionRow, commissioningSessions (+11 more)

### Community 9 - "manufacturing-agent/package.json"
Cohesion: 0.09
Nodes (24): bin, aura-manufacturing-agent, dependencies, @aura/contracts@workspace:*, devDependencies, tsx@^4.19.3, @types/node@^22.15.3, vitest@^3.1.2 (+16 more)

### Community 10 - "web/package.json"
Cohesion: 0.11
Nodes (23): devDependencies, eslint-plugin-react-hooks@^5.2.0, jsdom@^26.1.0, tailwindcss@^4.1.4, @testing-library/jest-dom@^6.6.3, tw-animate-css@^1.2.5, @types/node@^22.15.3, @types/react@^19.1.2 (+15 more)

### Community 11 - "cn"
Cohesion: 0.14
Nodes (19): CommandPalette(), GlobalSearchResult, getBenchStatus(), OneTimeSecretDialog(), OneTimeSecretDialogProps, CardAction(), CardFooter(), Checkbox() (+11 more)

### Community 12 - "Turborepo Skill Overview"
Cohesion: 0.15
Nodes (16): Turborepo Task Orchestration Command Workflow, Dependency Management Guide, Creating Internal Packages Guide, Monorepo Best Practices Overview, Repository Structure Guide, Turborepo Boundaries Overview (Experimental), Tag-Based Boundary Rules (allow/deny dependencies and dependents), Debugging Cache Issues Guide (+8 more)

### Community 13 - "env.schema.ts"
Cohesion: 0.18
Nodes (12): pg@^8.15.6, zod@^3.24.3, DoctorCheck, runDoctor(), assertSeedAllowed(), main(), loadAppConfig(), parseBooleanFlag() (+4 more)

### Community 15 - "tasks"
Cohesion: 0.10
Nodes (20): dependsOn, inputs, outputs, cache, cache, dependsOn, persistent, dependsOn (+12 more)

### Community 16 - "generateUuidV7"
Cohesion: 0.12
Nodes (24): ApiException, generateUuidV7(), decodeCursor(), encodeCursor(), mapAuditLogRowToDto(), AuditListQuery, RecordAuditInput, FirmwareArtifactsService (+16 more)

### Community 17 - ".findById"
Cohesion: 0.12
Nodes (6): HardwareRevisionsController, mapHardwareRevisionRowToDto(), HardwareRevisionRow, NewHardwareRevisionRow, HardwareRevisionsService, HardwareRevisionDto

### Community 19 - "hardwareRevisions.controller.ts"
Cohesion: 0.28
Nodes (3): CreateHardwareRevisionDto, ListHardwareRevisionsQueryDto, UpdateHardwareRevisionDto

### Community 20 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 21 - "catalogue.ts"
Cohesion: 0.16
Nodes (13): BATCH_STATUSES, BATCH_TRANSITIONS, COMMISSIONING_MODES, HardwareIdentityDto, PRODUCT_STATUSES, ProfileCommissioningConfigDto, ProfileEspMatterConfigDto, ProfileMatterConfigDto (+5 more)

### Community 22 - "api"
Cohesion: 0.05
Nodes (38): build, depends_on, environment, ports, profiles, restart, volumes, context (+30 more)

### Community 23 - "contracts/package.json"
Cohesion: 0.12
Nodes (17): devDependencies, vitest@^3.1.2, exports, vitest, main, module, name, private (+9 more)

### Community 24 - "createTestApp.ts"
Cohesion: 0.14
Nodes (17): UsersService, createTestApp(), TestAppHandle, StartedTestPostgres, startTestPostgres(), AuthSession, AuthSession, AuthSession (+9 more)

### Community 25 - "matter.ts"
Cohesion: 0.12
Nodes (20): MatterAttestationRecord, MatterHardwareBindingRecord, matterIdentities, MatterIdentityMetadataRecord, MatterLastErrorRecord, MatterVerificationRecord, MatterIssueOutcome, MatterVerifyOutcome (+12 more)

### Community 26 - "steps"
Cohesion: 0.10
Nodes (21): if, needs, runs-on, steps, jobs, docker, verify, name (+13 more)

### Community 27 - "diagnostics.schema.ts"
Cohesion: 0.16
Nodes (8): DeviceRow, DiagnosticsRepository, DeviceDiagnosticEventRow, deviceDiagnosticEvents, DeviceHealthReportRow, deviceHealthReports, NewDeviceDiagnosticEventRow, NewDeviceHealthReportRow

### Community 28 - "shadcn/ui Skill"
Cohesion: 0.14
Nodes (12): shadcn CLI Reference, Framework Templates and Monorepo Support, Registry Address Schemes and Dependencies, Registry Authoring and Addresses, Source vs Built Registry Mental Model, Icons Rules, Pass Icons as Component Objects, shadcn/ui Skill (+4 more)

### Community 29 - "[3.0.0] — Clean-Room Release"
Cohesion: 0.50
Nodes (3): [3.0.0] — Clean-Room Release, Added, Changelog

### Community 30 - "scripts"
Cohesion: 0.11
Nodes (18): scripts, build, clean, cli:create-admin, cli:create-agent, cli:doctor, cli:signing-generate-key, db:generate (+10 more)

### Community 31 - "Base vs Radix API Rules"
Cohesion: 0.14
Nodes (13): Checkbox Indeterminate Split and Switch Mapping, Form Controls Props Mapping, RadioGroup and Radio Namespace Split Mapping, Select Portal-Positioner-Popup and GroupLabel Mapping, Slider Control-Track-Indicator and thumbAlignment Mapping, Radix-to-Base UI Coverage Matrix, Universal Migration Patterns and Matrix, Dual Radix Import Forms to Base UI Subpaths (+5 more)

### Community 32 - "rbac.ts"
Cohesion: 0.09
Nodes (7): CapabilityGuard, mapSessionRowToDto(), AuthRepository, AuthService, CreatedSession, sha256Hex(), SessionInfoDto

### Community 33 - "domains.ts"
Cohesion: 0.15
Nodes (15): AGENT_PROVIDERS, AGENT_REPORTABLE_ERROR_CODES, COMMISSIONING_STATUSES, CREDENTIAL_PROFILES, DEVICE_FRESHNESS_STATES, DEVICE_HEALTH_STATUSES, DIAGNOSTIC_CATEGORIES, DIAGNOSTIC_SEVERITIES (+7 more)

### Community 34 - "FirmwareReleasesPage.tsx"
Cohesion: 0.11
Nodes (20): ApiError, STATUS_VARIANTS, CredentialProfileMetadata, TableEmptyStateProps, alertVariants, badgeVariants, buttonVariants, Select() (+12 more)

### Community 35 - "Vercel Deployment Reference"
Cohesion: 0.17
Nodes (10): Vercel Deployment Reference, Vercel Monorepo Root Directory & Build Command, Vercel Automatic Remote Cache, turbo-ignore Ignored Build Step on Vercel, turbo-ignore CLI Usage & Exit Codes, Environment Variable Gotchas, Next.js .env Configuration & global.inputs Opt-Out Example, Automatic Framework Inference & Opt-Out (--framework-inference=false) (+2 more)

### Community 36 - "types.ts"
Cohesion: 0.16
Nodes (17): defaultExecFile(), ExecFileFn, SafeExecError, SafeExecOptions, SafeExecResult, sanitizeOutput(), generateLocalMatterDiscriminator(), generateLocalMatterPasscode() (+9 more)

### Community 37 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, lib, noFallthroughCasesInSwitch, noImplicitOverride, noUncheckedIndexedAccess (+4 more)

### Community 38 - "migrate-radix-to-base Skill"
Cohesion: 0.20
Nodes (7): migrate-radix-to-base Skill, Per-Component .migration Report Format, Migration Preflight Workflow, Progressive Strangler-Fig Migration Mode, Whole-Project Migration Mode, Tooltip Arrow Classes and Accordion Panel Inner Div Shape, Target Wrapper Shapes (Golden-Derived)

### Community 39 - "contracts/src/index.ts"
Cohesion: 0.11
Nodes (36): AuraDatabase, enumCheck(), PaginationCursor, APP_LOGGER, agentCredentials, AuditListFilter, AuditLogRow, auditLogs (+28 more)

### Community 40 - ".create"
Cohesion: 0.23
Nodes (9): assertDeviceTransition(), formatPublicDeviceId(), MAX_DEVICE_SEQUENCE, normalizeEfuseId(), normalizeMacAddress(), normalizeSerialNumber(), BulkImportDevicesResult, DEVICE_TRANSITIONS (+1 more)

### Community 41 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, declaration, declarationDir, module, moduleResolution, outDir, rootDir, exclude (+3 more)

### Community 42 - "AdminAuthenticatedRequest"
Cohesion: 0.15
Nodes (11): AdminAuthenticatedRequest, AUTHENTICATED_ONLY_META_KEY, AuthenticatedOnly(), AuthenticatedOperator, CAPABILITY_META_KEY, PUBLIC_ADMIN_META_KEY, PublicAdminRoute(), AuthController (+3 more)

### Community 43 - "manufacturingBatches.controller.ts"
Cohesion: 0.17
Nodes (4): FirmwareReferenceInputDto, CreateManufacturingBatchDto, ListManufacturingBatchesQueryDto, UpdateManufacturingBatchDto

### Community 44 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, baseUrl, emitDecoratorMetadata, experimentalDecorators, isolatedModules, module, moduleResolution, outDir (+5 more)

### Community 45 - "OverviewPage.tsx"
Cohesion: 0.07
Nodes (16): AppShell(), NAV_SECTIONS, NavItem, NavSection, resolveBreadcrumb(), SURFACE_DETAILS, RootLayout(), SESSION_QUERY_KEY (+8 more)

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

### Community 50 - "DevicesService"
Cohesion: 0.16
Nodes (3): DevicesController, DevicesService, DeviceTimelineEntryDto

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

### Community 61 - "DownloadsService"
Cohesion: 0.13
Nodes (4): DownloadsController, DownloadsService, DownloadStatsDto, FirmwareFileEntryDto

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

### Community 70 - "adminFetch"
Cohesion: 0.36
Nodes (45): OverviewPage(), adminFetch(), AgentCredentialsPage(), AuditLogsPage(), AccountPage(), LoginPage(), DeviceDetailPage(), DeviceCrossDomainCards() (+37 more)

### Community 71 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ./tsconfig.json

### Community 73 - "shadcn/ui Logo"
Cohesion: 0.67
Nodes (3): Black Rounded Square with Two Parallel White Diagonal Pill Bars, shadcn Skill Brand Icon Asset, shadcn/ui Logo

### Community 74 - "Application Packages (apps/) vs Library Packages (packages/)"
Cohesion: 0.67
Nodes (3): JIT vs Compiled Package Strategies, Application Packages (apps/) vs Library Packages (packages/), Workspace Boundary Violations and Circular Dependency Checks

### Community 75 - ".record"
Cohesion: 0.14
Nodes (15): AuraTransaction, RecordAuditOptions, isProvisioningJobStale(), PROVISIONING_STALE_THRESHOLD_MS, toProvisioningAttemptDto(), toProvisioningJobDto(), ProvisioningJobsRepository, ProvisioningAttemptRow (+7 more)

### Community 79 - "Environment Variables in Turborepo"
Cohesion: 0.50
Nodes (4): global.env and global.passThroughEnv Rename under globalConfiguration, Hashed (env/globalEnv) vs Runtime-Only (passThroughEnv/globalPassThroughEnv), Environment Variables in Turborepo, Env Variable Wildcards (*) and Negation (!)

### Community 80 - "DatabaseService"
Cohesion: 0.05
Nodes (30): DatabaseService, AuditService, ELIGIBLE_DEVICE_STATUSES, ELIGIBLE_IDENTITY_STATUSES, findMatterController(), MATTER_CONTROLLERS_CATALOGUE, DevicesRepository, HardwareRevisionsRepository (+22 more)

### Community 92 - "manufacturingProfiles.dto.ts"
Cohesion: 0.20
Nodes (8): CreateManufacturingProfileDto, ListManufacturingProfilesQueryDto, ProfileCommissioningInputDto, ProfileEspMatterInputDto, ProfileMatterInputDto, ProfileToolingInputDto, UpdateManufacturingProfileDto, CommissioningMode

### Community 94 - "app.module.ts"
Cohesion: 0.20
Nodes (5): AuditModule, DevicesModule, MatterIdentitiesModule, OnboardingAssetsModule, ProductsModule

### Community 95 - ".findById"
Cohesion: 0.12
Nodes (7): ProductsController, deriveProductSlug(), mapProductRowToDto(), NewProductRow, ProductRow, ProductsService, ProductDto

### Community 97 - "ManufacturingBatchesRepository"
Cohesion: 0.12
Nodes (6): ManufacturingBatchesController, mapManufacturingBatchRowToDto(), ManufacturingBatchesRepository, ManufacturingBatchesService, BatchStatus, ManufacturingBatchDto

### Community 98 - "configurePlatform.ts"
Cohesion: 0.09
Nodes (34): pino@^10.4.0, configurePlatform(), ConfigurePlatformOptions, CONTENT_SECURITY_POLICY, flattenValidationErrors(), clientIp(), getRequestContext(), RequestActor (+26 more)

### Community 100 - "apiException.ts"
Cohesion: 0.10
Nodes (17): AllExceptionsFilter, DEFAULT_CODES, extractFieldErrors(), isPgUniqueViolation(), STATUS_NAMES, ApiExceptionOptions, Phase R2 — Hardened, Auditable Backend Server (`@aura/api`), R2.1 Perimeter, Headers & Payload Limits (OWASP ASVS V14) (+9 more)

### Community 101 - "Aura Console v3 — Refinement & Release-Readiness Plan"
Cohesion: 0.12
Nodes (16): Aura Console v3 — Refinement & Release-Readiness Plan, Design Philosophy (Industrial SaaS & IoT Operations), Executive Overview & Phase Roadmap, Phase R1 — Polished Industrial SaaS Web App (`@aura/web`), Phase R4 — Elaborative Documentation & README, Phase R5 — Release Readiness & Verification Gate, R1.1 Typography, Spatial Density & Quiet Chrome, R1.2 Anti-Stoplight Semantic Status System (+8 more)

### Community 102 - "ref_node_path"
Cohesion: 0.12
Nodes (19): main(), readStdin(), CliResult, parseFlagValue(), runCli(), loadAgentConfig(), parseBoundedInt(), PreflightCheckItem (+11 more)

### Community 103 - "firmwareReleases.repository.ts"
Cohesion: 0.08
Nodes (15): FirmwareReleasesController, CreateFirmwareReleaseDto, ListFirmwareReleasesQueryDto, UpdateFirmwareReleaseDto, mapFirmwareReleaseRowToDto(), FirmwareReleasesRepository, FirmwareReleaseRow, NewFirmwareReleaseRow (+7 more)

### Community 104 - "compilerOptions"
Cohesion: 0.50
Nodes (3): compilerOptions, baseUrl, paths

### Community 105 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, @aura/contracts@workspace:*, class-variance-authority@^0.7.1, clsx@^2.1.1, cn@^0.5.2, lucide-react@^0.503.0, radix-ui@^1.8.4, react@^19.1.0 (+9 more)

### Community 106 - "router.tsx"
Cohesion: 0.04
Nodes (24): accountRoute, agentCredentialsRoute, auditLogsRoute, deviceDetailRoute, devicesRoute, diagnosticsRoute, downloadsRoute, firmwareArtifactsRoute (+16 more)

### Community 107 - "downloads.service.ts"
Cohesion: 0.05
Nodes (35): APP_CONFIG, AppConfig, decodeFirmwareId(), encodeFirmwareId(), ResolvedFirmwareFile, mapDownloadRowToDto(), DownloadsRepository, DownloadRow (+27 more)

### Community 108 - "IngestDiagnosticsDto"
Cohesion: 0.17
Nodes (5): CreateOperatorNoteDto, DiagnosticEventInputDto, FleetHealthQueryDto, IngestDiagnosticsDto, DiagnosticSeverity

### Community 109 - "api/package.json"
Cohesion: 0.04
Nodes (64): dependencies, @aura/contracts@workspace:*, @aura/matter-codec@workspace:*, class-transformer@^0.5.1, class-validator@^0.14.1, cookie-parser@^1.4.7, drizzle-orm@^0.43.1, express@^5.2.1 (+56 more)

### Community 110 - "createAdmin/index.ts"
Cohesion: 0.17
Nodes (10): dotenv@^16.5.0, @nestjs/core@^11.1.0, main(), parseCreateAdminArgs(), readStdin(), filterByPrefix(), generate(), AppModule (+2 more)

### Community 112 - "authAudit.ts"
Cohesion: 0.13
Nodes (13): AUDIT_ACTIONS, AUDIT_ACTOR_TYPES, AUDIT_RESULTS, CreateUserResponse, FAIL_CLOSED_AUDIT_ACTIONS, ResetPasswordResponse, USER_STATUSES, ADMIN_EXTRA_CAPABILITIES (+5 more)

### Community 113 - "onboardingAssets.controller.ts"
Cohesion: 0.18
Nodes (6): GenerateOnboardingAssetsDto, ListOnboardingAssetsQueryDto, ONBOARDING_ASSET_KINDS, ONBOARDING_ASSET_STATUSES, OnboardingAssetKind, OnboardingAssetStatus

### Community 114 - "matterIdentities.controller.ts"
Cohesion: 0.23
Nodes (6): IssueMatterIdentityDto, ListMatterIdentitiesQueryDto, RegisterMatterIdentityDto, RevokeMatterIdentityDto, UpdateMatterIdentityDto, MATTER_IDENTITY_STATUSES

### Community 115 - "jobRunner.ts"
Cohesion: 0.20
Nodes (13): AgentConfig, JobRunner, JobRunnerOptions, EspMatterProvisioningProvider, EsptoolProvisioningProvider, MockProvisioningProvider, createProviderRegistry(), ProvisioningProvider (+5 more)

### Community 116 - "ListAuditLogsQueryDto"
Cohesion: 0.11
Nodes (7): AuditController, ExportAuditLogsQueryDto, ListAuditLogsQueryDto, escapeCsvCell(), formatAuditLogsCsv(), sanitizeAuditMetadata(), sanitizeValue()

### Community 117 - "UpdateProductDto"
Cohesion: 0.30
Nodes (4): CreateProductDto, ListProductsQueryDto, UpdateProductDto, ProductStatus

### Community 118 - "CreateAgentCredentialDto"
Cohesion: 0.23
Nodes (5): CreateAgentCredentialDto, ListAgentCredentialsQueryDto, RotateAgentCredentialDto, AGENT_CREDENTIAL_STATUSES, AGENT_ID_PATTERN

### Community 120 - "labelStudio.controller.ts"
Cohesion: 0.18
Nodes (9): BatchLabelPrintDto, BatchLayoutDto, CreateLabelPrintJobDto, CreateLabelTemplateDto, ListLabelPrintJobsQueryDto, PreviewLabelDto, UpdateLabelTemplateDto, UpdateLabelTemplateStatusDto (+1 more)

### Community 121 - "@eslint/js"
Cohesion: 0.36
Nodes (4): @eslint/js@^9.25.0, typescript-eslint@^8.31.0, @eslint/js, typescript-eslint

### Community 122 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, clean, dev, format, format:check, lint, test (+1 more)

### Community 126 - "class-validator"
Cohesion: 0.11
Nodes (4): FirmwareArtifactsController, FirmwareArtifactBuildInputDto, ImportFirmwareArtifactDto, ListFirmwareArtifactsQueryDto

### Community 127 - "StatusBadge.tsx"
Cohesion: 0.39
Nodes (6): STATUS_TONE_MAP, StatusBadge(), StatusBadgeProps, StatusTone, TONE_CLASSES, ToneIcon()

### Community 128 - ".generate"
Cohesion: 0.15
Nodes (21): `@aura/matter-codec` — Pure Matter 1.x Setup Payload Codec, DecodedManualCode, decodeManualCode(), encodeManualCode(), formatManualCode(), ManualCodeInput, decodeBase38(), DecodedMatterQrPayload (+13 more)

### Community 129 - "AgentApiClient"
Cohesion: 0.20
Nodes (6): AgentApiClient, Phase R3 — Robust Manufacturing Utility (`@aura/manufacturing-agent`), R3.1 Network Resilience & Bounded Retries, R3.2 Full 10-Point Bench `--preflight` (Spec §7.2), R3.3 Bench Artifact `--cleanup` CLI Mode, R3.4 Structured Bench Logging & Operator Ergonomics

### Community 130 - "security.ts"
Cohesion: 0.27
Nodes (8): assertSafeProvisioningSpecification(), findForbiddenSpecificationKey(), FORBIDDEN_KEY_SET, isPublicDeviceId(), MANUFACTURING_REFERENCE_PATTERN, PRODUCT_CODE_PATTERN, PUBLIC_DEVICE_ID_PATTERN, SPECIFICATION_FORBIDDEN_KEYS

### Community 133 - "diagnostics.service.ts"
Cohesion: 0.26
Nodes (8): toDeviceDiagnosticEventDto(), toDeviceHealthReportDto(), DiagnosticsService, stripControlChars(), deriveDeviceHealth(), DeviceDiagnosticEventDto, DeviceDiagnosticsDetailDto, DIAGNOSTIC_THRESHOLDS

### Community 134 - "App.test.tsx"
Cohesion: 0.26
Nodes (9): @testing-library/react@^16.3.0, App(), appRouter, createAppRouter(), createTestRouter(), makeSession(), renderWithSession(), capabilitiesForRole() (+1 more)

### Community 135 - "downloads.controller.ts"
Cohesion: 0.20
Nodes (3): DownloadStatsQueryDto, ListDownloadsQueryDto, UploadFirmwareDto

### Community 136 - "Physical-Unit Layer (ManufacturingBatch, DeviceSequence, Device)"
Cohesion: 0.20
Nodes (10): Device Diagnostics & Health Derivation, Firmware Domain & ECDSA P-256 Signing, Forbidden Specification Keys Firewall, Matter Onboarding Codecs & SVG Label Studio, Matter Identity & Commissioning Control Plane, OTA Delivery Control Plane (OtaDeployment, OtaAttempt), Physical-Unit Layer (ManufacturingBatch, DeviceSequence, Device), Product Catalogue Domain (Product, HardwareRevision, ManufacturingProfile) (+2 more)

### Community 137 - "OnboardingAssetsService"
Cohesion: 0.21
Nodes (4): toOnboardingAssetDto(), OnboardingAssetsService, DeviceOnboardingSummaryDto, MatterOnboardingAssetDto

### Community 139 - "manufacturingCredentials.service.ts"
Cohesion: 0.06
Nodes (51): ArtifactRefInputDto, AttestationInputDto, ClaimNextJobDto, FailedManufacturingContextDto, HardwareIdentityInputDto, ManufacturingEvidenceInputDto, ReportJobFailureDto, ReportJobResultDto (+43 more)

### Community 140 - "matter-codec/package.json"
Cohesion: 0.12
Nodes (17): devDependencies, vitest@^3.1.2, exports, vitest, main, module, name, private (+9 more)

### Community 142 - "Manufacturing Bench Setup — `@aura/manufacturing-agent`"
Cohesion: 0.22
Nodes (6): `@aura/manufacturing-agent` — Local Bench Execution Plane, Configuration (`apps/manufacturing-agent/.env`), Manufacturing Bench Setup — `@aura/manufacturing-agent`, Prerequisites, Verification Commands, Hardware-in-the-Loop (HIL) Verification Checklist — ESP32 / Matter

### Community 143 - "Deployment Runbook — Aura Console v3"
Cohesion: 0.40
Nodes (4): 1. Pre-Deployment Checklist, 2. Production Environment Variables, 3. Reverse Proxy (nginx), Deployment Runbook — Aura Console v3

### Community 144 - "commissioning.controller.ts"
Cohesion: 0.31
Nodes (6): CreateCommissioningSessionDto, ListCommissioningSessionsQueryDto, ReconcileCommissioningSessionDto, RecordCommissioningResultDto, COMMISSIONING_SESSION_STATUSES, CommissioningSessionStatus

### Community 145 - "web/eslint.config.mjs"
Cohesion: 0.22
Nodes (8): APP_DEEP_MODULE_IMPORT_PATTERN, APP_IMPORT_PATTERN, BUSINESS_MODULES, INFRASTRUCTURE_IMPORT_PATTERN, MODULES_IMPORT_PATTERN, RELATIVE_IMPORT_PATTERN, SHARED_IMPORT_PATTERN, THEME_IMPORT_PATTERN

### Community 146 - "Backup & Restore Runbook — Aura Console v3"
Cohesion: 0.50
Nodes (3): Backup & Restore Runbook — Aura Console v3, Coordinated Snapshot Procedure, Restore Drill Checklist

### Community 147 - "frontendStructure.test.ts"
Cohesion: 0.22
Nodes (8): ESLINT_CONFIG_PATH, MODULE_ROLE_DIRS, MODULES_ROOT, SRC_ROOT, TOP_LEVEL_SRC_DIRS, TOP_LEVEL_SRC_FILES, walk(), WEB_ROOT

### Community 148 - "ListProvisioningJobsQueryDto"
Cohesion: 0.18
Nodes (4): @nestjs/swagger@^11.2.0, CreateProvisioningJobDto, ListProvisioningJobsQueryDto, @nestjs/swagger

### Community 149 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, declaration, declarationDir, module, moduleResolution, outDir, rootDir, exclude (+3 more)

### Community 150 - "Aura Console — Clean-Room Technical Specification Sheet"
Cohesion: 0.32
Nodes (8): Aura Console Web SPA HTML Shell, Control Plane (API Server), Aura Console — Clean-Room Technical Specification Sheet, Execution Plane (Manufacturing Agent), Operations Dashboard (Web SPA), Seven-Step Hardware Manufacturing Sequence (esp-matter), Aura Console README, Aura Console Workspace Packages

### Community 151 - "vite.config.ts"
Cohesion: 0.25
Nodes (6): @tailwindcss/vite@^4.1.4, vite@^6.3.2, @vitejs/plugin-react@^4.4.1, @tailwindcss/vite, vite, @vitejs/plugin-react

### Community 152 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, declaration, module, moduleResolution, outDir, rootDir, exclude, extends (+2 more)

### Community 153 - "users.dto.ts"
Cohesion: 0.21
Nodes (7): ParsedArgs, CreateUserDto, ListUsersQueryDto, ResetUserPasswordDto, UpdateUserDto, UserStatus, UserRole

### Community 154 - "Aura Console v3 — Module-by-Module Implementation Plan"
Cohesion: 0.29
Nodes (8): Approved Added Features Beyond Specsheet (★1–★22), Approved Architecture Decisions (D1–D8), Cross-Cutting Engineering Conventions, Delivery Strategy & Phases (P0–P6, M0–M20), M20 Deployment, Operations & Release Engineering, Aura Console v3 — Module-by-Module Implementation Plan, MongoDB to PostgreSQL 16 + Drizzle ORM Translation, Multi-Layer Testing Strategy

### Community 155 - "matter-codec/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, module, moduleResolution, noEmit, extends, include, ../../tsconfig.base.json

### Community 156 - ".record"
Cohesion: 0.11
Nodes (15): toLabelPrintJobDto(), toLabelTemplateDto(), LabelStudioRepository, LabelPrintJobRow, labelPrintJobs, LabelTemplateRow, labelTemplates, NewLabelPrintJobRow (+7 more)

### Community 157 - "Frontend Guidelines — Aura Console (`apps/web`)"
Cohesion: 0.29
Nodes (7): restrictImports(), 1. File Naming, 2. Module Structure, 3. Around the Modules, 4. Import & Boundary Rules, 5. Automated Enforcement, Frontend Guidelines — Aura Console (`apps/web`)

### Community 158 - "Frontend Structure & Naming Conventions (`apps/web`)"
Cohesion: 0.40
Nodes (4): Directory Layout, File Naming, Frontend Structure & Naming Conventions (`apps/web`), Import & Boundary Rules (Enforced by ESLint & Vitest)

### Community 159 - ".create"
Cohesion: 0.26
Nodes (6): mapManufacturingProfileRowToDto(), ManufacturingProfileRow, NewManufacturingProfileRow, ManufacturingProfilesService, normalizeEspMatter(), ManufacturingProfileDto

### Community 161 - "SearchQueryDto"
Cohesion: 0.09
Nodes (5): SearchController, SearchQueryDto, SearchModule, SearchService, roleHasCapability()

### Community 162 - "DevicesPage.tsx"
Cohesion: 0.17
Nodes (3): IdentifierChip(), IdentifierKind, KIND_LABELS

### Community 163 - "FirmwareFsService"
Cohesion: 0.33
Nodes (3): compareBinFiles(), FirmwareFsService, assertSafePathSegment()

### Community 164 - "`@aura/api` — Aura Console Control Plane"
Cohesion: 0.50
Nodes (3): `@aura/api` — Aura Console Control Plane, Commands, Key Conventions

### Community 165 - "apiClient.ts"
Cohesion: 0.22
Nodes (4): AgentApiClientOptions, AgentApiError, ClaimedJobEnvelope, TRANSIENT_HTTP_STATUSES

### Community 166 - "UsersRepository"
Cohesion: 0.18
Nodes (4): UsersRepository, NewUserRow, PublicUserRow, UserRow

### Community 167 - "provisioningJobs.module.ts"
Cohesion: 0.13
Nodes (5): FirmwareArtifactsModule, FirmwareReleasesModule, HardwareRevisionsModule, ManufacturingCredentialsModule, ManufacturingProfilesModule

### Community 168 - "ThemeProvider.tsx"
Cohesion: 0.31
Nodes (8): DensityPreference, readInitialDensity(), readInitialTheme(), ThemeContext, ThemeContextValue, ThemePreference, ThemeProvider(), useTheme()

### Community 173 - "users.policy.ts"
Cohesion: 0.14
Nodes (8): UsersModule, COMMON_PASSWORDS, computeLockoutDurationMs(), LOCKOUT_MAX_MINUTES, LOCKOUT_THRESHOLD, PasswordPolicyContext, scryptAsync(), UsersPolicy

### Community 175 - "FirmwaresPage.tsx"
Cohesion: 0.24
Nodes (4): buildHeaders(), downloadAdminBlob(), readCookie(), SAFE_METHODS

### Community 176 - ".list"
Cohesion: 0.50
Nodes (6): mapDeviceRowToDto(), DeviceListFilter, DeviceDto, CommissioningStatus, DeviceStatus, ProvisioningStatus

### Community 178 - "diagnostics.ts"
Cohesion: 0.47
Nodes (8): DerivedDeviceHealth, DeviceHealthDerivationInput, DeviceHealthReportDto, FleetDeviceHealthDto, FleetHealthResponseDto, DeviceFreshnessState, DeviceHealthStatus, ResetReason

### Community 181 - "class-validator"
Cohesion: 0.29
Nodes (3): OTA_DEPLOYMENT_STATUSES, class-transformer, class-validator

### Community 182 - "auth.repository.ts"
Cohesion: 0.46
Nodes (5): SessionWithUserRow, NewSessionRow, SessionRow, sessions, users

### Community 183 - ".sign"
Cohesion: 0.17
Nodes (3): SigningController, SignFirmwareDto, VerifyFirmwareDto

### Community 184 - "app.module.ts"
Cohesion: 0.09
Nodes (9): DatabaseModule, AgentCredentialsModule, AgentProvisioningModule, AuthModule, CommissioningModule, LabelStudioModule, OtaDeploymentsModule, ProvisioningJobsModule (+1 more)

### Community 186 - "onboardingAssets.schema.ts"
Cohesion: 0.32
Nodes (5): MatterOnboardingAssetRow, matterOnboardingAssets, NewMatterOnboardingAssetRow, OnboardingDecodedMetadataRecord, OnboardingValidationRecord

### Community 188 - "moduleStructure.test.ts"
Cohesion: 0.25
Nodes (7): ALLOWED_EXCEPTIONS, MODULE_KINDS, MODULES_ROOT, PROJECT_CODE_ROOTS, REPO_ROOT, SRC_ROOT, walkEntries()

## Knowledge Gaps
- **116 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json`, `RFC-9562`, `../../tsconfig.base.json` (+111 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1017 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **47 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ApiException` connect `generateUuidV7` to `AgentCredentialsService`, `.generate`, `.resetPassword`, `diagnostics.service.ts`, `devices.dto.ts`, `svgSanitizer.ts`, `commissioning.schema.ts`, `OnboardingAssetsService`, `otaDeployments.service.ts`, `manufacturingCredentials.service.ts`, `manufacturingProfiles.controller.ts`, `.findById`, `users.dto.ts`, `diagnostics.schema.ts`, `.record`, `.create`, `rbac.ts`, `FirmwareFsService`, `contracts/src/index.ts`, `.create`, `AdminAuthenticatedRequest`, `users.policy.ts`, `.list`, `DevicesService`, `.sign`, `.uploadFirmwareWithQuarantine`, `.record`, `DatabaseService`, `.update`, `.findById`, `ManufacturingBatchesRepository`, `configurePlatform.ts`, `AgentCredentialsController`, `apiException.ts`, `firmwareReleases.repository.ts`, `downloads.service.ts`, `.reportDiagnostics`, `UpdateProductDto`, `AgentProvisioningController`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `../../tsconfig.base.json` to the rest of the system?**
  _116 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `AgentCredentialsService` be split into smaller, more focused modules?**
  _Cohesion score 0.14532019704433496 - nodes in this community are weakly interconnected._
- **Why does `RequireCapability()` connect `RequireCapability` to `ProvisioningJobsController`, `otaDeployments.service.ts`, `devices.dto.ts`, `downloads.controller.ts`, `manufacturingCredentials.service.ts`, `manufacturingProfiles.controller.ts`, `generateUuidV7`, `commissioning.controller.ts`, `.findById`, `ListProvisioningJobsQueryDto`, `users.dto.ts`, `SearchQueryDto`, `AdminAuthenticatedRequest`, `DiagnosticsController`, `DevicesService`, `.sign`, `DownloadsService`, `.uploadFirmwareWithQuarantine`, `.update`, `.findById`, `MatterIdentitiesController`, `ManufacturingBatchesRepository`, `configurePlatform.ts`, `AgentCredentialsController`, `firmwareReleases.repository.ts`, `downloads.service.ts`, `IngestDiagnosticsDto`, `onboardingAssets.controller.ts`, `matterIdentities.controller.ts`, `ListAuditLogsQueryDto`, `UpdateProductDto`, `LabelStudioController`, `labelStudio.controller.ts`, `OnboardingAssetsController`, `class-validator`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Should `AGENTS.md — Aura Console (v3 Clean-Room)` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Why does `@nestjs/common` connect `generateUuidV7` to `diagnostics.service.ts`, `devices.dto.ts`, `downloads.controller.ts`, `commissioning.schema.ts`, `svgSanitizer.ts`, `manufacturingCredentials.service.ts`, `manufacturingProfiles.controller.ts`, `commissioning.controller.ts`, `ListProvisioningJobsQueryDto`, `createTestApp.ts`, `users.dto.ts`, `diagnostics.schema.ts`, `.record`, `rbac.ts`, `SearchQueryDto`, `contracts/src/index.ts`, `.create`, `provisioningJobs.module.ts`, `AdminAuthenticatedRequest`, `users.policy.ts`, `auth.repository.ts`, `app.module.ts`, `deviceSurface.module.ts`, `downloads.module.ts`, `health.controller.ts`, `DatabaseService`, `app.module.ts`, `configurePlatform.ts`, `apiException.ts`, `firmwareReleases.repository.ts`, `downloads.service.ts`, `IngestDiagnosticsDto`, `api/package.json`, `onboardingAssets.controller.ts`, `matterIdentities.controller.ts`, `ListAuditLogsQueryDto`, `UpdateProductDto`, `labelStudio.controller.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.13450292397660818 - nodes in this community are weakly interconnected._