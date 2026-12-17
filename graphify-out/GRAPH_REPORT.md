# Graph Report - Aura-Console  (2026-12-18)

## Corpus Check
- 464 files · ~209,980 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 6, .example 2, .css 1)

## Summary
- 3168 nodes · 10211 edges · 166 communities (126 shown, 40 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 644 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d178ae59`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- main.tsx
- UsersService
- turbo run Flags and CLI Commands Reference
- AGENTS.md — Aura Console (v3 Clean-Room)
- package.json
- otaDeployments.service.ts
- devices.dto.ts
- devices.service.ts
- commissioning.service.ts
- manufacturing-agent/package.json
- web/package.json
- isUuid
- Turborepo Skill Overview
- dependencies
- audit.service.ts
- tasks
- apiException.ts
- ApiException
- @nestjs/common
- hardwareRevisions.controller.ts
- components.json
- contracts/src/index.ts
- api
- contracts/package.json
- createTestApp.ts
- matter.ts
- steps
- MatterIdentitiesService
- shadcn/ui Skill
- jobRunner.ts
- scripts
- Base vs Radix API Rules
- auth.service.ts
- requestContext.ts
- moduleStructure.test.ts
- Vercel Deployment Reference
- types.ts
- compilerOptions
- migrate-radix-to-base Skill
- svgSanitizer.ts
- ImportFirmwareArtifactDto
- compilerOptions
- AdminAuthenticatedRequest
- manufacturingProfiles.dto.ts
- compilerOptions
- router.tsx
- compilerOptions
- Overlays Props Migration Mapping
- Display, Toast, Form and Misc Props Mapping
- Turborepo Filter Syntax Reference
- AgentCredentialsService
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
- firmwareFs.ts
- interface
- Configuration Gotchas Guide
- Global Options Reference
- manufacturing-agent/tsconfig.build.json
- Class-String Rewrites (Layer 2)
- Menu Family Props Mapping
- shadcn CLI Commands (init, apply, add, search, view, docs, info, build)
- Global Hash Inputs vs Task Hash Inputs and global.inputs Folding
- retention.service.ts
- tsconfig.scripts.json
- health.controller.ts
- shadcn/ui Logo
- Application Packages (apps/) vs Library Packages (packages/)
- .record
- Dual White Diagonal Slash Glyph on Rounded Black Badge
- Node.js Subpath Imports Over TypeScript paths and Project References
- Vercel Remote Cache and Self-Hosted Remote Cache Servers
- Environment Variables in Turborepo
- AuditService
- .claude/CLAUDE.md Graphify Skill Trigger
- Dependency Version Sync (syncpack, manypkg, sherif, pnpm catalogs)
- Workspace Configuration (pnpm, npm/yarn/bun/nub, aube, polyglot)
- Remote Cache Artifact Signing and Cache Read/Write Modes
- Content-Addressed Local Cache (.turbo/cache/*.tar.zst) Outputs and Logs
- Package-Level turbo.json Configurations with extends
- Transit Nodes Pattern for Parallel Cache-Invalidated Tasks
- Dev Task ^dev Pattern for turbo watch
- Non-Destructive Lifecycle Invariant
- manufacturingBatches.controller.ts
- UsersService
- provisioningJobs.module.ts
- products.controller.ts
- devDependencies
- class-validator
- app.module.ts
- matterIdentities.controller.ts
- AgentProvisioningController
- UpdateFirmwareReleaseDto
- cli.ts
- FirmwareReleasesService
- compilerOptions
- users.dto.ts
- api/package.json
- SigningService
- domains.ts
- diagnostics.schema.ts
- users.service.ts
- .reportDiagnostics
- ProvisioningJobsController
- downloads.controller.ts
- SearchQueryDto
- ManufacturingBatchesController
- ListAuditLogsQueryDto
- firmwareOta.ts
- firmwareArtifacts.repository.ts
- LabelStudioController
- labelStudio.controller.ts
- @eslint/js
- scripts
- BoomTestController
- CreateManufacturingBatchDto
- .update
- ListOtaDeploymentsQueryDto
- .update
- .generate
- AgentApiClient
- UsersRepository
- FirmwareArtifactsController
- MetricsServerService
- CommissioningController
- App.test.tsx
- safeExec.ts
- Physical-Unit Layer (ManufacturingBatch, DeviceSequence, Device)
- search.controller.ts
- MatterIdentitiesController
- manufacturingCredentials.service.ts
- matter-codec/package.json
- FirmwareReleasesController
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
- ThemeProvider.tsx
- Aura Console v3 — Module-by-Module Implementation Plan
- matter-codec/tsconfig.json
- LabelStudioService
- Frontend Guidelines — Aura Console (`apps/web`)
- Frontend Structure & Naming Conventions (`apps/web`)
- drizzle-kit
- api/vitest.config.ts
- @testing-library/jest-dom
- @testcontainers/postgresql
- @types/cookie-parser@^1.4.8
- @types/supertest@^6.0.3
- threat-model.md

## God Nodes (most connected - your core abstractions)
1. `ApiException` - 195 edges
2. `RequireCapability()` - 133 edges
3. `@nestjs/common` - 112 edges
4. `DatabaseService` - 83 edges
5. `AuraTransaction` - 68 edges
6. `generateUuidV7()` - 59 edges
7. `AuditService` - 53 edges
8. `drizzle-orm` - 51 edges
9. `Badge()` - 51 edges
10. `cn()` - 51 edges

## Surprising Connections (you probably didn't know these)
- `Hardware-in-the-Loop (HIL) Verification Checklist — ESP32 / Matter` --references--> `TargetLock`  [INFERRED]
  docs/manufacturing/hil-checklist.md → apps/manufacturing-agent/src/targetLock.ts
- `5. Automated Enforcement` --references--> `restrictImports()`  [INFERRED]
  docs/engineering/frontend-guidelines.md → apps/web/eslint.config.mjs
- `makeSession()` --calls--> `capabilitiesForRole()`  [EXTRACTED]
  apps/web/tests/unit/app/App.test.tsx → packages/contracts/src/roles.ts
- `ParsedArgs` --references--> `UserRole`  [EXTRACTED]
  apps/api/scripts/createAdmin/index.ts → packages/contracts/src/roles.ts
- `AuthenticatedOperator` --references--> `Capability`  [EXTRACTED]
  apps/api/src/common/auth/rbac.ts → packages/contracts/src/roles.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **CI Affected Builds with Git History and Remote Caching** — agents_skills_turborepo_skill_affected_flag, agents_skills_turborepo_references_ci_rule_fetch_depth, agents_skills_turborepo_references_ci_github_actions_auth, agents_skills_turborepo_references_ci_patterns_strategies [EXTRACTED 1.00]
- **globalConfiguration and global.inputs Cache Hashing Model** — agents_skills_turborepo_skill_global_dependencies_pitfall, agents_skills_turborepo_references_caching_rule_hash_inputs, agents_skills_turborepo_references_caching_gotchas_miss_hit_causes [EXTRACTED 1.00]
- **Core Non-Negotiable System Invariants** — docs_aura_console_specsheet_strict_identity_separation, docs_aura_console_specsheet_honest_state_principle, docs_aura_console_specsheet_not_an_hsm, docs_aura_console_specsheet_non_destructive_lifecycle [EXTRACTED 1.00]
- **Aura Console Three-Plane Architecture** — docs_aura_console_specsheet_control_plane, docs_aura_console_specsheet_execution_plane, docs_aura_console_specsheet_operations_dashboard, docs_aura_console_specsheet_five_http_surfaces [EXTRACTED 1.00]
- **End-to-End Device Lifecycle Domain Model** — docs_aura_console_specsheet_product_catalogue, docs_aura_console_specsheet_physical_unit_layer, docs_aura_console_specsheet_firmware_signing_domain, docs_aura_console_specsheet_ota_delivery_control_plane, docs_aura_console_specsheet_provisioning_control_plane, docs_aura_console_specsheet_matter_identity_commissioning, docs_aura_console_specsheet_matter_codecs_label_studio, docs_aura_console_specsheet_device_diagnostics_health [EXTRACTED 1.00]
- **Monorepo Package Structure, Exports, and Dependency Isolation** — agents_skills_turborepo_references_best_practices_rule_apps_vs_packages, agents_skills_turborepo_references_best_practices_dependencies_install_where_used, agents_skills_turborepo_references_best_practices_packages_jit_vs_compiled, agents_skills_turborepo_references_boundaries_rule_checks [INFERRED 0.95]

## Communities (166 total, 40 thin omitted)

### Community 0 - "main.tsx"
Cohesion: 0.33
Nodes (4): react-dom@^19.1.0, queryClient, rootEl, react-dom

### Community 1 - "UsersService"
Cohesion: 0.15
Nodes (7): COMMON_PASSWORDS, computeLockoutDurationMs(), LOCKOUT_MAX_MINUTES, LOCKOUT_THRESHOLD, PasswordPolicyContext, scryptAsync(), UsersPolicy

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
Cohesion: 0.14
Nodes (10): mapOtaAttemptRowToDto(), mapOtaDeploymentRowToDto(), OtaDeploymentsRepository, NewOtaAttemptRow, OtaAttemptRow, OtaDeploymentRow, OtaDeploymentsService, OtaAttemptDto (+2 more)

### Community 6 - "devices.dto.ts"
Cohesion: 0.09
Nodes (11): DevicesController, BulkImportDeviceItemDto, BulkImportDevicesDto, BulkImportQueryDto, CreateDeviceDto, HardwareIdentityInputDto, ListDevicesQueryDto, UpdateDeviceDto (+3 more)

### Community 7 - "devices.service.ts"
Cohesion: 0.12
Nodes (21): mapDeviceRowToDto(), DeviceListFilter, DeviceRow, deviceSequences, NewDeviceRow, DevicesService, BATCH_STATUSES, BATCH_TRANSITIONS (+13 more)

### Community 8 - "commissioning.service.ts"
Cohesion: 0.12
Nodes (17): toCommissioningAttemptDto(), toCommissioningSessionDto(), toMatterFabricDto(), CommissioningRepository, CommissioningAttemptRow, commissioningAttempts, CommissioningSessionRow, commissioningSessions (+9 more)

### Community 9 - "manufacturing-agent/package.json"
Cohesion: 0.09
Nodes (24): bin, aura-manufacturing-agent, dependencies, @aura/contracts@workspace:*, devDependencies, tsx@^4.19.3, @types/node@^22.15.3, vitest@^3.1.2 (+16 more)

### Community 10 - "web/package.json"
Cohesion: 0.10
Nodes (25): @aura/contracts@workspace:*, cn@^0.5.2, devDependencies, eslint-plugin-react-hooks@^5.2.0, jsdom@^26.1.0, tailwindcss@^4.1.4, tw-animate-css@^1.2.5, @types/node@^22.15.3 (+17 more)

### Community 12 - "Turborepo Skill Overview"
Cohesion: 0.15
Nodes (16): Turborepo Task Orchestration Command Workflow, Dependency Management Guide, Creating Internal Packages Guide, Monorepo Best Practices Overview, Repository Structure Guide, Turborepo Boundaries Overview (Experimental), Tag-Based Boundary Rules (allow/deny dependencies and dependents), Debugging Cache Issues Guide (+8 more)

### Community 13 - "dependencies"
Cohesion: 0.08
Nodes (26): dependencies, @aura/matter-codec@workspace:*, class-transformer@^0.5.1, class-validator@^0.14.1, cookie-parser@^1.4.7, dotenv@^16.5.0, drizzle-orm@^0.43.1, express@^5.2.1 (+18 more)

### Community 14 - "audit.service.ts"
Cohesion: 0.12
Nodes (25): decodeCursor(), encodeCursor(), mapAuditLogRowToDto(), AuditListQuery, RecordAuditInput, RecordAuditOptions, RFC-9562, AUDIT_ACTIONS (+17 more)

### Community 15 - "tasks"
Cohesion: 0.10
Nodes (20): dependsOn, inputs, outputs, cache, cache, dependsOn, persistent, dependsOn (+12 more)

### Community 16 - "apiException.ts"
Cohesion: 0.15
Nodes (13): ConfigurePlatformOptions, AUTHENTICATED_ONLY_META_KEY, CAPABILITY_META_KEY, PUBLIC_ADMIN_META_KEY, PublicAdminRoute(), FIXED_RATE_LIMITS, InMemorySlidingWindowRateLimiter, RATE_LIMITER (+5 more)

### Community 17 - "ApiException"
Cohesion: 0.10
Nodes (20): ApiException, generateUuidV7(), assertDeviceTransition(), formatPublicDeviceId(), MAX_DEVICE_SEQUENCE, normalizeEfuseId(), normalizeMacAddress(), normalizeSerialNumber() (+12 more)

### Community 18 - "@nestjs/common"
Cohesion: 0.11
Nodes (21): AuraDatabase, AuraTransaction, DatabaseService, PaginationCursor, AuditListFilter, NewDownloadRow, ListMatterIdentitiesFilter, OnIdentityInvalidatedHook (+13 more)

### Community 19 - "hardwareRevisions.controller.ts"
Cohesion: 0.26
Nodes (3): CreateHardwareRevisionDto, ListHardwareRevisionsQueryDto, UpdateHardwareRevisionDto

### Community 20 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 21 - "contracts/src/index.ts"
Cohesion: 0.12
Nodes (28): enumCheck(), agentCredentials, devices, downloads, firmwareReleases, hardwareRevisions, labelPrintJobs, labelTemplates (+20 more)

### Community 22 - "api"
Cohesion: 0.05
Nodes (38): build, depends_on, environment, ports, profiles, restart, volumes, context (+30 more)

### Community 23 - "contracts/package.json"
Cohesion: 0.12
Nodes (17): devDependencies, vitest@^3.1.2, exports, vitest, main, module, name, private (+9 more)

### Community 24 - "createTestApp.ts"
Cohesion: 0.16
Nodes (13): createTestApp(), TestAppHandle, StartedTestPostgres, startTestPostgres(), AuthSession, AuthSession, AuthSession, LoginCookies (+5 more)

### Community 25 - "matter.ts"
Cohesion: 0.08
Nodes (30): MatterAttestationRecord, MatterHardwareBindingRecord, MatterIdentityMetadataRecord, MatterLastErrorRecord, MatterVerificationRecord, NewMatterIdentityRow, MATTER_PROVIDER_CATALOGUE, MatterIssueOutcome (+22 more)

### Community 26 - "steps"
Cohesion: 0.10
Nodes (21): if, needs, runs-on, steps, jobs, docker, verify, name (+13 more)

### Community 27 - "MatterIdentitiesService"
Cohesion: 0.11
Nodes (11): toMatterIdentityDto(), MatterIdentitiesRepository, MatterIdentityRow, MatterIdentitiesService, DevelopmentMatterCredentialProvider, getMatterCredentialProvider(), MatterCredentialProvider, MockMatterCredentialProvider (+3 more)

### Community 28 - "shadcn/ui Skill"
Cohesion: 0.14
Nodes (12): shadcn CLI Reference, Framework Templates and Monorepo Support, Registry Address Schemes and Dependencies, Registry Authoring and Addresses, Source vs Built Registry Mental Model, Icons Rules, Pass Icons as Component Objects, shadcn/ui Skill (+4 more)

### Community 29 - "jobRunner.ts"
Cohesion: 0.14
Nodes (12): main(), readStdin(), AgentConfig, JobRunner, JobRunnerOptions, cleanupOldJobDirectories(), createJobDirectory(), deriveTargetId() (+4 more)

### Community 30 - "scripts"
Cohesion: 0.11
Nodes (18): scripts, build, clean, cli:create-admin, cli:create-agent, cli:doctor, cli:signing-generate-key, db:generate (+10 more)

### Community 31 - "Base vs Radix API Rules"
Cohesion: 0.14
Nodes (13): Checkbox Indeterminate Split and Switch Mapping, Form Controls Props Mapping, RadioGroup and Radio Namespace Split Mapping, Select Portal-Positioner-Popup and GroupLabel Mapping, Slider Control-Track-Indicator and thumbAlignment Mapping, Radix-to-Base UI Coverage Matrix, Universal Migration Patterns and Matrix, Dual Radix Import Forms to Base UI Subpaths (+5 more)

### Community 32 - "auth.service.ts"
Cohesion: 0.08
Nodes (11): AuthenticatedOperator, CapabilityGuard, mapSessionRowToDto(), AuthModule, AuthRepository, AuthService, CreatedSession, ResolvedSession (+3 more)

### Community 33 - "requestContext.ts"
Cohesion: 0.10
Nodes (24): AllExceptionsFilter, DEFAULT_CODES, extractFieldErrors(), isPgUniqueViolation(), STATUS_NAMES, ApiExceptionOptions, getRequestContext(), RequestActor (+16 more)

### Community 34 - "moduleStructure.test.ts"
Cohesion: 0.25
Nodes (7): ALLOWED_EXCEPTIONS, MODULE_KINDS, MODULES_ROOT, PROJECT_CODE_ROOTS, REPO_ROOT, SRC_ROOT, walkEntries()

### Community 35 - "Vercel Deployment Reference"
Cohesion: 0.17
Nodes (10): Vercel Deployment Reference, Vercel Monorepo Root Directory & Build Command, Vercel Automatic Remote Cache, turbo-ignore Ignored Build Step on Vercel, turbo-ignore CLI Usage & Exit Codes, Environment Variable Gotchas, Next.js .env Configuration & global.inputs Opt-Out Example, Automatic Framework Inference & Opt-Out (--framework-inference=false) (+2 more)

### Community 36 - "types.ts"
Cohesion: 0.19
Nodes (16): ExecFileFn, EspMatterProvisioningProvider, generateLocalMatterDiscriminator(), generateLocalMatterPasscode(), INVALID_MATTER_PASSCODES, EsptoolProvisioningProvider, readEspIdentity(), deterministicMockEfuse() (+8 more)

### Community 37 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, lib, noFallthroughCasesInSwitch, noImplicitOverride, noUncheckedIndexedAccess (+4 more)

### Community 38 - "migrate-radix-to-base Skill"
Cohesion: 0.20
Nodes (7): migrate-radix-to-base Skill, Per-Component .migration Report Format, Migration Preflight Workflow, Progressive Strangler-Fig Migration Mode, Whole-Project Migration Mode, Tooltip Arrow Classes and Accordion Panel Inner Div Shape, Target Wrapper Shapes (Golden-Derived)

### Community 39 - "svgSanitizer.ts"
Cohesion: 0.13
Nodes (15): buildQrSvgGroup(), composeBatchSheetSvg(), escapeXml(), LabelRenderContext, renderLabelSvg(), ALLOWED_LABEL_VARIABLES, ALLOWED_VAR_SET, DomNodeLike (+7 more)

### Community 40 - "ImportFirmwareArtifactDto"
Cohesion: 0.20
Nodes (3): FirmwareArtifactBuildInputDto, ImportFirmwareArtifactDto, ListFirmwareArtifactsQueryDto

### Community 41 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, declaration, declarationDir, module, moduleResolution, outDir, rootDir, exclude (+3 more)

### Community 42 - "AdminAuthenticatedRequest"
Cohesion: 0.16
Nodes (6): AdminAuthenticatedRequest, AuthenticatedOnly(), AuthController, ChangePasswordDto, LoginDto, AuthSessionResponse

### Community 43 - "manufacturingProfiles.dto.ts"
Cohesion: 0.20
Nodes (8): CreateManufacturingProfileDto, ListManufacturingProfilesQueryDto, ProfileCommissioningInputDto, ProfileEspMatterInputDto, ProfileMatterInputDto, ProfileToolingInputDto, UpdateManufacturingProfileDto, CommissioningMode

### Community 44 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, baseUrl, emitDecoratorMetadata, experimentalDecorators, isolatedModules, module, moduleResolution, outDir (+5 more)

### Community 45 - "router.tsx"
Cohesion: 0.07
Nodes (139): dependencies, class-variance-authority@^0.7.1, clsx@^2.1.1, lucide-react@^0.503.0, radix-ui@^1.8.4, react@^19.1.0, tailwind-merge@^3.2.0, @tanstack/react-query@^5.74.4 (+131 more)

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

### Community 50 - "AgentCredentialsService"
Cohesion: 0.05
Nodes (28): AgentCredentialsController, CreateAgentCredentialDto, ListAgentCredentialsQueryDto, RotateAgentCredentialDto, deriveEffectiveAgentStatus(), mapAgentCredentialRowToDto(), AgentCredentialsRepository, AgentCredentialRow (+20 more)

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

### Community 61 - "firmwareFs.ts"
Cohesion: 0.20
Nodes (6): compareBinFiles(), decodeFirmwareId(), encodeFirmwareId(), FirmwareFsService, ResolvedFirmwareFile, assertSafePathSegment()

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

### Community 70 - "retention.service.ts"
Cohesion: 0.11
Nodes (13): AuditRepository, AuditLogRow, auditLogs, NewAuditLogRow, SessionWithUserRow, NewSessionRow, SessionRow, sessions (+5 more)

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
Cohesion: 0.16
Nodes (12): toProvisioningAttemptDto(), toProvisioningJobDto(), ProvisioningJobsRepository, isPgUniqueViolation(), normalizeEfuse(), normalizeMac(), ProvisioningJobsService, ClaimedJobEnvelope (+4 more)

### Community 79 - "Environment Variables in Turborepo"
Cohesion: 0.50
Nodes (4): global.env and global.passThroughEnv Rename under globalConfiguration, Hashed (env/globalEnv) vs Runtime-Only (passThroughEnv/globalPassThroughEnv), Environment Variables in Turborepo, Env Variable Wildcards (*) and Negation (!)

### Community 80 - "AuditService"
Cohesion: 0.07
Nodes (12): AuditService, DevicesRepository, FirmwareReleasesRepository, HardwareRevisionsRepository, HardwareRevisionRow, NewHardwareRevisionRow, ManufacturingProfilesRepository, ManufacturingProfileRow (+4 more)

### Community 92 - "manufacturingBatches.controller.ts"
Cohesion: 0.20
Nodes (6): mapManufacturingBatchRowToDto(), ManufacturingBatchesRepository, ManufacturingBatchRow, NewManufacturingBatchRow, ManufacturingBatchesService, ManufacturingBatchDto

### Community 93 - "UsersService"
Cohesion: 0.12
Nodes (3): UsersController, UsersModule, UsersService

### Community 94 - "provisioningJobs.module.ts"
Cohesion: 0.07
Nodes (14): AuditModule, CommissioningModule, DevicesModule, FirmwareArtifactsModule, FirmwareReleasesModule, HardwareRevisionsModule, LabelStudioModule, ManufacturingCredentialsModule (+6 more)

### Community 95 - "products.controller.ts"
Cohesion: 0.14
Nodes (5): ProductsController, CreateProductDto, ListProductsQueryDto, UpdateProductDto, ProductStatus

### Community 96 - "devDependencies"
Cohesion: 0.09
Nodes (22): devDependencies, @nestjs/cli@^11.0.7, pino-pretty@^13.2.0, supertest@^7.1.0, testcontainers@^12.2.3, tsc-alias@^1.9.12, tsx@^4.19.3, @types/express@^5.0.1 (+14 more)

### Community 97 - "class-validator"
Cohesion: 0.29
Nodes (3): FirmwareReferenceInputDto, class-transformer, class-validator

### Community 98 - "app.module.ts"
Cohesion: 0.06
Nodes (32): DoctorCheck, runDoctor(), filterByPrefix(), generate(), assertSeedAllowed(), main(), AppModule, configurePlatform() (+24 more)

### Community 99 - "matterIdentities.controller.ts"
Cohesion: 0.22
Nodes (7): IssueMatterIdentityDto, ListMatterIdentitiesQueryDto, RegisterMatterIdentityDto, RevokeMatterIdentityDto, UpdateMatterIdentityDto, CREDENTIAL_PROFILES, MatterIdentityStatus

### Community 101 - "UpdateFirmwareReleaseDto"
Cohesion: 0.19
Nodes (5): CreateFirmwareReleaseDto, ListFirmwareReleasesQueryDto, UpdateFirmwareReleaseDto, FIRMWARE_CHANNELS, FIRMWARE_RELEASE_STATUSES

### Community 102 - "cli.ts"
Cohesion: 0.19
Nodes (15): CliResult, parseFlagValue(), runCli(), loadAgentConfig(), parseBoundedInt(), PreflightCheckItem, PreflightResult, runPreflight() (+7 more)

### Community 103 - "FirmwareReleasesService"
Cohesion: 0.19
Nodes (8): mapFirmwareReleaseRowToDto(), FirmwareReleaseRow, NewFirmwareReleaseRow, FirmwareReleasesService, FirmwareChannel, FirmwareReleaseStatus, FirmwareReleaseDto, ReleaseReadinessDto

### Community 104 - "compilerOptions"
Cohesion: 0.50
Nodes (3): compilerOptions, baseUrl, paths

### Community 105 - "users.dto.ts"
Cohesion: 0.24
Nodes (4): CreateUserDto, ListUsersQueryDto, ResetUserPasswordDto, UpdateUserDto

### Community 106 - "api/package.json"
Cohesion: 0.12
Nodes (15): @aura/contracts@workspace:*, @nestjs/platform-express@^11.1.0, rxjs@^7.8.2, @nestjs/testing@^11.1.0, @swc/core@^1.11.21, tsconfig-paths@^4.2.0, @aura/contracts, name (+7 more)

### Community 107 - "SigningService"
Cohesion: 0.06
Nodes (15): mapFirmwareArtifactRowToDto(), FirmwareArtifactsService, SigningController, SignFirmwareDto, VerifyFirmwareDto, mapSignatureRowToDto(), SigningModule, SigningRepository (+7 more)

### Community 108 - "domains.ts"
Cohesion: 0.07
Nodes (30): DiagnosticsController, CreateOperatorNoteDto, DiagnosticEventInputDto, FleetHealthQueryDto, IngestDiagnosticsDto, toDeviceDiagnosticEventDto(), toDeviceHealthReportDto(), DiagnosticsService (+22 more)

### Community 109 - "diagnostics.schema.ts"
Cohesion: 0.21
Nodes (7): DiagnosticsRepository, DeviceDiagnosticEventRow, deviceDiagnosticEvents, DeviceHealthReportRow, deviceHealthReports, NewDeviceDiagnosticEventRow, NewDeviceHealthReportRow

### Community 110 - "users.service.ts"
Cohesion: 0.15
Nodes (15): main(), parseCreateAdminArgs(), ParsedArgs, readStdin(), mapUserRowToDto(), UserDto, UserStatus, ADMIN_EXTRA_CAPABILITIES (+7 more)

### Community 111 - ".reportDiagnostics"
Cohesion: 0.11
Nodes (6): clientIp(), DeviceSurfaceController, OtaResultReportDto, DeviceSurfaceModule, DiagnosticsModule, pickDiagnosticHeaders()

### Community 113 - "downloads.controller.ts"
Cohesion: 0.06
Nodes (15): DownloadsController, DownloadStatsQueryDto, ListDownloadsQueryDto, UploadFirmwareDto, mapDownloadRowToDto(), DownloadsModule, DownloadsRepository, DownloadRow (+7 more)

### Community 116 - "ListAuditLogsQueryDto"
Cohesion: 0.11
Nodes (7): AuditController, ExportAuditLogsQueryDto, ListAuditLogsQueryDto, escapeCsvCell(), formatAuditLogsCsv(), sanitizeAuditMetadata(), sanitizeValue()

### Community 117 - "firmwareOta.ts"
Cohesion: 0.14
Nodes (13): FIRMWARE_RELEASE_TRANSITIONS, FirmwareArtifactBuildDto, OTA_ATTEMPT_STATUSES, OTA_ATTEMPT_TRANSITIONS, OTA_DEPLOYMENT_TRANSITIONS, OTA_DEVICE_REPORT_RESULTS, OtaReportResponseDto, RELEASE_BLOCKING_REASONS (+5 more)

### Community 118 - "firmwareArtifacts.repository.ts"
Cohesion: 0.24
Nodes (4): FirmwareArtifactsRepository, FirmwareArtifactRow, firmwareArtifacts, NewFirmwareArtifactRow

### Community 120 - "labelStudio.controller.ts"
Cohesion: 0.16
Nodes (11): BatchLabelPrintDto, BatchLayoutDto, CreateLabelPrintJobDto, CreateLabelTemplateDto, ListLabelPrintJobsQueryDto, PreviewLabelDto, UpdateLabelTemplateDto, UpdateLabelTemplateStatusDto (+3 more)

### Community 121 - "@eslint/js"
Cohesion: 0.36
Nodes (4): @eslint/js@^9.25.0, typescript-eslint@^8.31.0, @eslint/js, typescript-eslint

### Community 122 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, clean, dev, format, format:check, lint, test (+1 more)

### Community 124 - "CreateManufacturingBatchDto"
Cohesion: 0.23
Nodes (3): CreateManufacturingBatchDto, ListManufacturingBatchesQueryDto, UpdateManufacturingBatchDto

### Community 128 - ".generate"
Cohesion: 0.06
Nodes (33): OnboardingAssetsController, GenerateOnboardingAssetsDto, ListOnboardingAssetsQueryDto, toOnboardingAssetDto(), OnboardingAssetsRepository, MatterOnboardingAssetRow, OnboardingAssetsService, DeviceOnboardingSummaryDto (+25 more)

### Community 130 - "UsersRepository"
Cohesion: 0.21
Nodes (3): UsersRepository, PublicUserRow, UserRow

### Community 134 - "App.test.tsx"
Cohesion: 0.27
Nodes (8): @testing-library/react@^16.3.0, App(), appRouter, createAppRouter(), createTestRouter(), makeSession(), renderWithSession(), @testing-library/react

### Community 135 - "safeExec.ts"
Cohesion: 0.29
Nodes (6): defaultExecFile(), SafeExecError, SafeExecOptions, SafeExecResult, sanitizeOutput(), AgentReportableErrorCode

### Community 136 - "Physical-Unit Layer (ManufacturingBatch, DeviceSequence, Device)"
Cohesion: 0.20
Nodes (10): Device Diagnostics & Health Derivation, Firmware Domain & ECDSA P-256 Signing, Forbidden Specification Keys Firewall, Matter Onboarding Codecs & SVG Label Studio, Matter Identity & Commissioning Control Plane, OTA Delivery Control Plane (OtaDeployment, OtaAttempt), Physical-Unit Layer (ManufacturingBatch, DeviceSequence, Device), Product Catalogue Domain (Product, HardwareRevision, ManufacturingProfile) (+2 more)

### Community 139 - "manufacturingCredentials.service.ts"
Cohesion: 0.06
Nodes (49): ArtifactRefInputDto, AttestationInputDto, ClaimNextJobDto, FailedManufacturingContextDto, HardwareIdentityInputDto, ManufacturingEvidenceInputDto, ReportJobFailureDto, ReportJobResultDto (+41 more)

### Community 140 - "matter-codec/package.json"
Cohesion: 0.12
Nodes (17): devDependencies, vitest@^3.1.2, exports, vitest, main, module, name, private (+9 more)

### Community 142 - "Manufacturing Bench Setup — `@aura/manufacturing-agent`"
Cohesion: 0.40
Nodes (4): Configuration (`apps/manufacturing-agent/.env`), Manufacturing Bench Setup — `@aura/manufacturing-agent`, Prerequisites, Verification Commands

### Community 143 - "Deployment Runbook — Aura Console v3"
Cohesion: 0.40
Nodes (4): 1. Pre-Deployment Checklist, 2. Production Environment Variables, 3. Reverse Proxy (nginx), Deployment Runbook — Aura Console v3

### Community 144 - "commissioning.controller.ts"
Cohesion: 0.21
Nodes (9): CreateCommissioningSessionDto, ListCommissioningSessionsQueryDto, ReconcileCommissioningSessionDto, RecordCommissioningResultDto, ELIGIBLE_DEVICE_STATUSES, ELIGIBLE_IDENTITY_STATUSES, findMatterController(), MATTER_CONTROLLERS_CATALOGUE (+1 more)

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
Cohesion: 0.17
Nodes (5): @nestjs/swagger@^11.2.0, CreateProvisioningJobDto, ListProvisioningJobsQueryDto, PROVISIONING_JOB_STATUSES, @nestjs/swagger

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

### Community 153 - "ThemeProvider.tsx"
Cohesion: 0.39
Nodes (6): readInitialTheme(), ThemeContext, ThemeContextValue, ThemePreference, ThemeProvider(), useTheme()

### Community 154 - "Aura Console v3 — Module-by-Module Implementation Plan"
Cohesion: 0.29
Nodes (8): Approved Added Features Beyond Specsheet (★1–★22), Approved Architecture Decisions (D1–D8), Cross-Cutting Engineering Conventions, Delivery Strategy & Phases (P0–P6, M0–M20), M20 Deployment, Operations & Release Engineering, Aura Console v3 — Module-by-Module Implementation Plan, MongoDB to PostgreSQL 16 + Drizzle ORM Translation, Multi-Layer Testing Strategy

### Community 155 - "matter-codec/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, module, moduleResolution, noEmit, extends, include, ../../tsconfig.base.json

### Community 156 - "LabelStudioService"
Cohesion: 0.13
Nodes (9): toLabelPrintJobDto(), toLabelTemplateDto(), LabelStudioRepository, LabelPrintJobRow, LabelTemplateRow, LabelStudioService, TemplatesResponse, LabelPrintJobDto (+1 more)

### Community 157 - "Frontend Guidelines — Aura Console (`apps/web`)"
Cohesion: 0.29
Nodes (7): restrictImports(), 1. File Naming, 2. Module Structure, 3. Around the Modules, 4. Import & Boundary Rules, 5. Automated Enforcement, Frontend Guidelines — Aura Console (`apps/web`)

### Community 158 - "Frontend Structure & Naming Conventions (`apps/web`)"
Cohesion: 0.40
Nodes (4): Directory Layout, File Naming, Frontend Structure & Naming Conventions (`apps/web`), Import & Boundary Rules (Enforced by ESLint & Vitest)

## Knowledge Gaps
- **116 isolated node(s):** `RFC-9562`, `./tsconfig.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+111 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 930 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **40 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ApiException` connect `ApiException` to `.generate`, `UsersService`, `FirmwareArtifactsController`, `otaDeployments.service.ts`, `devices.dto.ts`, `devices.service.ts`, `commissioning.service.ts`, `manufacturingCredentials.service.ts`, `isUuid`, `FirmwareReleasesController`, `audit.service.ts`, `apiException.ts`, `commissioning.controller.ts`, `@nestjs/common`, `hardwareRevisions.controller.ts`, `matter.ts`, `MatterIdentitiesService`, `LabelStudioService`, `auth.service.ts`, `requestContext.ts`, `svgSanitizer.ts`, `AdminAuthenticatedRequest`, `manufacturingProfiles.dto.ts`, `AgentCredentialsService`, `firmwareFs.ts`, `.record`, `manufacturingBatches.controller.ts`, `UsersService`, `products.controller.ts`, `app.module.ts`, `AgentProvisioningController`, `UpdateFirmwareReleaseDto`, `FirmwareReleasesService`, `SigningService`, `domains.ts`, `users.service.ts`, `.reportDiagnostics`, `downloads.controller.ts`, `ManufacturingBatchesController`, `firmwareArtifacts.repository.ts`, `labelStudio.controller.ts`, `.update`, `.update`?**
  _High betweenness centrality (0.116) - this node is a cross-community bridge._
- **What connects `RFC-9562`, `./tsconfig.json`, `../../tsconfig.base.json` to the rest of the system?**
  _116 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `AGENTS.md — Aura Console (v3 Clean-Room)` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Why does `@nestjs/common` connect `@nestjs/common` to `.generate`, `UsersService`, `devices.dto.ts`, `devices.service.ts`, `commissioning.service.ts`, `search.controller.ts`, `manufacturingCredentials.service.ts`, `dependencies`, `audit.service.ts`, `apiException.ts`, `commissioning.controller.ts`, `ApiException`, `hardwareRevisions.controller.ts`, `ListProvisioningJobsQueryDto`, `contracts/src/index.ts`, `createTestApp.ts`, `matter.ts`, `auth.service.ts`, `requestContext.ts`, `svgSanitizer.ts`, `manufacturingProfiles.dto.ts`, `firmwareFs.ts`, `retention.service.ts`, `health.controller.ts`, `AuditService`, `manufacturingBatches.controller.ts`, `UsersService`, `provisioningJobs.module.ts`, `products.controller.ts`, `app.module.ts`, `matterIdentities.controller.ts`, `UpdateFirmwareReleaseDto`, `api/package.json`, `SigningService`, `domains.ts`, `diagnostics.schema.ts`, `users.service.ts`, `.reportDiagnostics`, `downloads.controller.ts`, `firmwareArtifacts.repository.ts`, `labelStudio.controller.ts`?**
  _High betweenness centrality (0.075) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.13450292397660818 - nodes in this community are weakly interconnected._
- **Why does `RequireCapability()` connect `CommissioningController` to `.generate`, `FirmwareArtifactsController`, `devices.dto.ts`, `search.controller.ts`, `MatterIdentitiesController`, `manufacturingCredentials.service.ts`, `isUuid`, `FirmwareReleasesController`, `apiException.ts`, `commissioning.controller.ts`, `@nestjs/common`, `hardwareRevisions.controller.ts`, `ListProvisioningJobsQueryDto`, `manufacturingProfiles.dto.ts`, `AgentCredentialsService`, `manufacturingBatches.controller.ts`, `UsersService`, `products.controller.ts`, `app.module.ts`, `matterIdentities.controller.ts`, `UpdateFirmwareReleaseDto`, `SigningService`, `domains.ts`, `ProvisioningJobsController`, `downloads.controller.ts`, `SearchQueryDto`, `ManufacturingBatchesController`, `ListAuditLogsQueryDto`, `firmwareArtifacts.repository.ts`, `LabelStudioController`, `labelStudio.controller.ts`, `.update`, `.update`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `otaDeployments.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13911290322580644 - nodes in this community are weakly interconnected._