# Graph Report - Aura-Console  (2026-12-18)

## Corpus Check
- 413 files · ~207,224 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 6, .example 2, .css 1)

## Summary
- 3090 nodes · 10067 edges · 160 communities (125 shown, 35 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 643 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `341a9785`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- users-page.tsx
- UsersService
- turbo run Flags and CLI Commands Reference
- Aura Console v3 — Module-by-Module Implementation Plan
- package.json
- otaDeployments.service.ts
- devices.dto.ts
- ManufacturingProfilesRepository
- commissioning.service.ts
- manufacturing-agent/package.json
- web/package.json
- AdminAuthenticatedRequest
- Turborepo Skill Overview
- dependencies
- contracts/src/index.ts
- tasks
- onboardingAssets.service.ts
- ApiException
- auth.repository.ts
- hardwareRevisions.controller.ts
- components.json
- database.service.ts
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
- rbac.ts
- apiException.ts
- ref_node_path
- Vercel Deployment Reference
- types.ts
- compilerOptions
- migrate-radix-to-base Skill
- svgSanitizer.ts
- ImportFirmwareArtifactDto
- compilerOptions
- manufacturingCredentials.repository.ts
- manufacturingProfiles.dto.ts
- compilerOptions
- dependencies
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
- agentProvisioning.dto.ts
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
- catalogue.ts
- RequireCapability
- provisioningJobs.module.ts
- products.controller.ts
- devDependencies
- class-validator
- downloads.service.ts
- FirmwareChannel
- AgentProvisioningController
- UpdateFirmwareReleaseDto
- cli.ts
- FirmwareReleasesService
- compilerOptions
- users.dto.ts
- api/package.json
- SigningService
- domains.ts
- .findById
- users.service.ts
- ApiException
- ProvisioningJobsController
- downloads.controller.ts
- .search
- CreateAgentCredentialDto
- ListAuditLogsQueryDto
- firmwareOta.ts
- RetentionService
- LabelStudioController
- labelStudio.controller.ts
- @eslint/js
- scripts
- BoomTestController
- CreateManufacturingBatchDto
- @nestjs/common
- ListOtaDeploymentsQueryDto
- OtaResultReportDto
- .generate
- .createTemplate
- HardwareRevisionsRepository
- users.policy.ts
- MetricsServerService
- CommissioningController
- agentProvisioning.module.ts
- deviceSurface.module.ts
- hardwareRevisions.module.ts
- AuthModule
- MatterIdentitiesController
- manufacturingCredentials.service.ts
- matter-codec/package.json
- Manufacturing Bench Setup — `@aura/manufacturing-agent`
- Deployment Runbook — Aura Console v3
- commissioning.controller.ts
- OtaDeploymentsModule
- Backup & Restore Runbook — Aura Console v3
- @nestjs/testing
- ListProvisioningJobsQueryDto
- compilerOptions
- @swc/core@^1.11.21
- security.ts
- compilerOptions
- @types/express@^5.0.1
- vitest@^3.1.2
- matter-codec/tsconfig.json
- LabelStudioService
- app.module.ts
- createAdmin/index.ts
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
- `ParsedArgs` --references--> `UserRole`  [EXTRACTED]
  apps/api/scripts/createAdmin/index.ts → packages/contracts/src/roles.ts
- `JobRunOutcome` --references--> `ProvisioningJobDto`  [EXTRACTED]
  apps/manufacturing-agent/src/jobRunner.ts → packages/contracts/src/manufacturing.ts
- `makeSession()` --calls--> `capabilitiesForRole()`  [EXTRACTED]
  apps/web/src/app.test.tsx → packages/contracts/src/roles.ts
- `AuthenticatedOperator` --references--> `UserRole`  [EXTRACTED]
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

## Communities (160 total, 35 thin omitted)

### Community 0 - "users-page.tsx"
Cohesion: 0.10
Nodes (140): App(), makeSession(), renderWithSession(), AppShell(), NAV_SECTIONS, NavSection, CommandPalette(), GlobalSearchResult (+132 more)

### Community 1 - "UsersService"
Cohesion: 0.13
Nodes (6): mapUserRowToDto(), scryptAsync(), UsersPolicy, UsersRepository, PublicUserRow, UsersService

### Community 2 - "turbo run Flags and CLI Commands Reference"
Cohesion: 0.20
Nodes (9): Cache & Debugging Flags (--cache, --graph, --summarize, --output-logs, --profile, -v), Execution Control Flags (--dry, --force, --concurrency, --continue, --only, --parallel), turbo run Flags and CLI Commands Reference, Turborepo Subcommands (boundaries, watch, prune, link, login, generate, docs, ls, query, devtools, daemon), UI Output Modes (--ui stream|tui) & TUI Keybinds, futureFlags (globalConfiguration, affectedUsingTaskInputs, watchUsingTaskInputs, filterUsingTasks, etc.), Task env, passThroughEnv, cache, persistent, interactive, outputLogs, with, interruptible, extends, turbo watch Reference (+1 more)

### Community 3 - "Aura Console v3 — Module-by-Module Implementation Plan"
Cohesion: 0.06
Nodes (41): AGENTS.md — Aura Console (v3 Clean-Room), Clean-Room Implementation Rules, Turborepo 2 + pnpm Workspaces Layout, Non-Negotiable Invariants, Architecture & Plane Separation, Aura Console Web SPA HTML Shell, Operator Auth, Sessions, CSRF, RBAC & Audit Trail, Control Plane (API Server) (+33 more)

### Community 4 - "package.json"
Cohesion: 0.12
Nodes (20): description, devDependencies, eslint@^9.25.0, @eslint/js@^9.25.0, globals@^16.0.0, prettier@^3.5.3, turbo@^2.5.0, typescript@^5.8.3 (+12 more)

### Community 5 - "otaDeployments.service.ts"
Cohesion: 0.13
Nodes (14): mapOtaAttemptRowToDto(), mapOtaDeploymentRowToDto(), OtaDeploymentsRepository, NewOtaAttemptRow, NewOtaDeploymentRow, OtaAttemptRow, otaAttempts, OtaDeploymentRow (+6 more)

### Community 6 - "devices.dto.ts"
Cohesion: 0.16
Nodes (7): BulkImportDeviceItemDto, BulkImportDevicesDto, BulkImportQueryDto, CreateDeviceDto, HardwareIdentityInputDto, ListDevicesQueryDto, UpdateDeviceDto

### Community 7 - "ManufacturingProfilesRepository"
Cohesion: 0.18
Nodes (7): mapManufacturingProfileRowToDto(), ManufacturingProfilesRepository, ManufacturingProfileRow, NewManufacturingProfileRow, ManufacturingProfilesService, normalizeEspMatter(), ManufacturingProfileDto

### Community 8 - "commissioning.service.ts"
Cohesion: 0.11
Nodes (13): AuraTransaction, RecordAuditOptions, toCommissioningAttemptDto(), toCommissioningSessionDto(), toMatterFabricDto(), CommissioningRepository, CommissioningAttemptRow, CommissioningSessionRow (+5 more)

### Community 9 - "manufacturing-agent/package.json"
Cohesion: 0.09
Nodes (24): bin, aura-manufacturing-agent, dependencies, @aura/contracts@workspace:*, devDependencies, tsx@^4.19.3, @types/node@^22.15.3, vitest@^3.1.2 (+16 more)

### Community 10 - "web/package.json"
Cohesion: 0.09
Nodes (29): devDependencies, jsdom@^26.1.0, tailwindcss@^4.1.4, @tailwindcss/vite@^4.1.4, @testing-library/jest-dom@^6.6.3, @testing-library/react@^16.3.0, tw-animate-css@^1.2.5, @types/node@^22.15.3 (+21 more)

### Community 11 - "AdminAuthenticatedRequest"
Cohesion: 0.10
Nodes (3): AdminAuthenticatedRequest, AgentCredentialsController, OtaDeploymentsController

### Community 12 - "Turborepo Skill Overview"
Cohesion: 0.15
Nodes (16): Turborepo Task Orchestration Command Workflow, Dependency Management Guide, Creating Internal Packages Guide, Monorepo Best Practices Overview, Repository Structure Guide, Turborepo Boundaries Overview (Experimental), Tag-Based Boundary Rules (allow/deny dependencies and dependents), Debugging Cache Issues Guide (+8 more)

### Community 13 - "dependencies"
Cohesion: 0.08
Nodes (26): dependencies, @aura/matter-codec@workspace:*, class-validator@^0.14.1, cookie-parser@^1.4.7, dotenv@^16.5.0, drizzle-orm@^0.43.1, express@^5.2.1, @nestjs/common@^11.1.0 (+18 more)

### Community 14 - "contracts/src/index.ts"
Cohesion: 0.18
Nodes (21): generateUuidV7(), decodeCursor(), encodeCursor(), AuditService, DeviceListFilter, BUILTIN_LABEL_TEMPLATES, SeedLabelTemplateSpec, OnIdentityInvalidatedHook (+13 more)

### Community 15 - "tasks"
Cohesion: 0.10
Nodes (20): dependsOn, inputs, outputs, cache, cache, dependsOn, persistent, dependsOn (+12 more)

### Community 16 - "onboardingAssets.service.ts"
Cohesion: 0.15
Nodes (12): toOnboardingAssetDto(), OnboardingAssetsRepository, MatterOnboardingAssetRow, matterOnboardingAssets, NewMatterOnboardingAssetRow, OnboardingDecodedMetadataRecord, OnboardingValidationRecord, OnboardingAssetsService (+4 more)

### Community 17 - "ApiException"
Cohesion: 0.19
Nodes (9): mapDeviceRowToDto(), assertDeviceTransition(), formatPublicDeviceId(), MAX_DEVICE_SEQUENCE, normalizeEfuseId(), normalizeMacAddress(), normalizeSerialNumber(), DevicesService (+1 more)

### Community 18 - "auth.repository.ts"
Cohesion: 0.30
Nodes (8): SessionWithUserRow, NewSessionRow, SessionRow, sessions, USER_PUBLIC_COLUMNS, NewUserRow, UserRow, users

### Community 19 - "hardwareRevisions.controller.ts"
Cohesion: 0.14
Nodes (4): HardwareRevisionsController, CreateHardwareRevisionDto, ListHardwareRevisionsQueryDto, UpdateHardwareRevisionDto

### Community 20 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 21 - "database.service.ts"
Cohesion: 0.09
Nodes (41): AuraDatabase, enumCheck(), commissioningAttempts, commissioningSessions, matterFabrics, NewCommissioningAttemptRow, NewCommissioningSessionRow, devices (+33 more)

### Community 22 - "api"
Cohesion: 0.05
Nodes (38): build, depends_on, environment, ports, profiles, restart, volumes, context (+30 more)

### Community 23 - "contracts/package.json"
Cohesion: 0.12
Nodes (17): devDependencies, vitest@^3.1.2, exports, vitest, main, module, name, private (+9 more)

### Community 24 - "createTestApp.ts"
Cohesion: 0.15
Nodes (15): createAppLogger(), createTestApp(), CreateTestAppOptions, TestAppHandle, StartedTestPostgres, startTestPostgres(), AuthSession, AuthSession (+7 more)

### Community 25 - "matter.ts"
Cohesion: 0.07
Nodes (31): MatterAttestationRecord, MatterHardwareBindingRecord, MatterIdentityMetadataRecord, MatterIdentityRow, MatterLastErrorRecord, MatterVerificationRecord, NewMatterIdentityRow, DevelopmentMatterCredentialProvider (+23 more)

### Community 26 - "steps"
Cohesion: 0.10
Nodes (21): if, needs, runs-on, steps, jobs, docker, verify, name (+13 more)

### Community 27 - "MatterIdentitiesService"
Cohesion: 0.13
Nodes (6): toMatterIdentityDto(), MatterIdentitiesRepository, MatterIdentitiesService, getMatterCredentialProvider(), MatterIdentityStatus, MatterIdentityDto

### Community 28 - "shadcn/ui Skill"
Cohesion: 0.14
Nodes (12): shadcn CLI Reference, Framework Templates and Monorepo Support, Registry Address Schemes and Dependencies, Registry Authoring and Addresses, Source vs Built Registry Mental Model, Icons Rules, Pass Icons as Component Objects, shadcn/ui Skill (+4 more)

### Community 29 - "jobRunner.ts"
Cohesion: 0.12
Nodes (14): AgentApiClient, AgentApiError, AgentConfig, ExecFileFn, JobRunner, JobRunnerOptions, JobRunOutcome, cleanupOldJobDirectories() (+6 more)

### Community 30 - "scripts"
Cohesion: 0.11
Nodes (18): scripts, build, clean, cli:create-admin, cli:create-agent, cli:doctor, cli:signing-generate-key, db:generate (+10 more)

### Community 31 - "Base vs Radix API Rules"
Cohesion: 0.14
Nodes (13): Checkbox Indeterminate Split and Switch Mapping, Form Controls Props Mapping, RadioGroup and Radio Namespace Split Mapping, Select Portal-Positioner-Popup and GroupLabel Mapping, Slider Control-Track-Indicator and thumbAlignment Mapping, Radix-to-Base UI Coverage Matrix, Universal Migration Patterns and Matrix, Dual Radix Import Forms to Base UI Subpaths (+5 more)

### Community 32 - "rbac.ts"
Cohesion: 0.05
Nodes (20): AUTHENTICATED_ONLY_META_KEY, AuthenticatedOnly(), AuthenticatedOperator, CAPABILITY_META_KEY, CapabilityGuard, PUBLIC_ADMIN_META_KEY, PublicAdminRoute(), AuthController (+12 more)

### Community 33 - "apiException.ts"
Cohesion: 0.07
Nodes (39): configurePlatform(), ConfigurePlatformOptions, CONTENT_SECURITY_POLICY, flattenValidationErrors(), AllExceptionsFilter, DEFAULT_CODES, extractFieldErrors(), isPgUniqueViolation() (+31 more)

### Community 34 - "ref_node_path"
Cohesion: 0.11
Nodes (15): DoctorCheck, runDoctor(), assertSeedAllowed(), main(), main(), readStdin(), loadAppConfig(), parseTrustProxy() (+7 more)

### Community 35 - "Vercel Deployment Reference"
Cohesion: 0.17
Nodes (10): Vercel Deployment Reference, Vercel Monorepo Root Directory & Build Command, Vercel Automatic Remote Cache, turbo-ignore Ignored Build Step on Vercel, turbo-ignore CLI Usage & Exit Codes, Environment Variable Gotchas, Next.js .env Configuration & global.inputs Opt-Out Example, Automatic Framework Inference & Opt-Out (--framework-inference=false) (+2 more)

### Community 36 - "types.ts"
Cohesion: 0.14
Nodes (21): defaultExecFile(), SafeExecError, SafeExecOptions, SafeExecResult, sanitizeOutput(), EspMatterProvisioningProvider, generateLocalMatterDiscriminator(), generateLocalMatterPasscode() (+13 more)

### Community 37 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, lib, noFallthroughCasesInSwitch, noImplicitOverride, noUncheckedIndexedAccess (+4 more)

### Community 38 - "migrate-radix-to-base Skill"
Cohesion: 0.20
Nodes (7): migrate-radix-to-base Skill, Per-Component .migration Report Format, Migration Preflight Workflow, Progressive Strangler-Fig Migration Mode, Whole-Project Migration Mode, Tooltip Arrow Classes and Accordion Panel Inner Div Shape, Target Wrapper Shapes (Golden-Derived)

### Community 39 - "svgSanitizer.ts"
Cohesion: 0.11
Nodes (19): qrcode@^1.5.4, @xmldom/xmldom@^0.9.8, buildQrSvgGroup(), composeBatchSheetSvg(), escapeXml(), LabelRenderContext, renderLabelSvg(), ALLOWED_LABEL_VARIABLES (+11 more)

### Community 40 - "ImportFirmwareArtifactDto"
Cohesion: 0.11
Nodes (4): FirmwareArtifactsController, FirmwareArtifactBuildInputDto, ImportFirmwareArtifactDto, ListFirmwareArtifactsQueryDto

### Community 41 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, declaration, declarationDir, module, moduleResolution, outDir, rootDir, exclude (+3 more)

### Community 42 - "manufacturingCredentials.repository.ts"
Cohesion: 0.12
Nodes (6): ManufacturingCredentialsController, ManufacturingCredentialsRepository, MatterManufacturingCredentialRow, matterManufacturingCredentials, NewMatterManufacturingCredentialRow, ManufacturingCredentialsService

### Community 43 - "manufacturingProfiles.dto.ts"
Cohesion: 0.18
Nodes (10): CreateManufacturingProfileDto, ListManufacturingProfilesQueryDto, ProfileCommissioningInputDto, ProfileEspMatterInputDto, ProfileMatterInputDto, ProfileToolingInputDto, UpdateManufacturingProfileDto, COMMISSIONING_MODES (+2 more)

### Community 44 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, baseUrl, emitDecoratorMetadata, experimentalDecorators, isolatedModules, module, moduleResolution, outDir (+5 more)

### Community 45 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, @aura/contracts@workspace:*, class-variance-authority@^0.7.1, clsx@^2.1.1, cn@^0.5.2, lucide-react@^0.503.0, radix-ui@^1.8.4, react@^19.1.0 (+9 more)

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
Cohesion: 0.12
Nodes (13): deriveEffectiveAgentStatus(), mapAgentCredentialRowToDto(), AgentCredentialsRepository, AgentCredentialRow, agentCredentials, NewAgentCredentialRow, AgentCredentialsService, generateAgentToken() (+5 more)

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

### Community 61 - "agentProvisioning.dto.ts"
Cohesion: 0.27
Nodes (11): ArtifactRefInputDto, AttestationInputDto, ClaimNextJobDto, FailedManufacturingContextDto, HardwareIdentityInputDto, ManufacturingEvidenceInputDto, ReportJobFailureDto, ReportJobResultDto (+3 more)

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
Cohesion: 0.12
Nodes (14): PaginationCursor, mapAuditLogRowToDto(), AuditListFilter, AuditRepository, AuditLogRow, auditLogs, NewAuditLogRow, AuditListQuery (+6 more)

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
Nodes (16): isProvisioningJobStale(), PROVISIONING_STALE_THRESHOLD_MS, toProvisioningAttemptDto(), toProvisioningJobDto(), ProvisioningJobsRepository, ProvisioningAttemptRow, ProvisioningJobRow, isPgUniqueViolation() (+8 more)

### Community 79 - "Environment Variables in Turborepo"
Cohesion: 0.50
Nodes (4): global.env and global.passThroughEnv Rename under globalConfiguration, Hashed (env/globalEnv) vs Runtime-Only (passThroughEnv/globalPassThroughEnv), Environment Variables in Turborepo, Env Variable Wildcards (*) and Negation (!)

### Community 80 - "DatabaseService"
Cohesion: 0.07
Nodes (9): DatabaseService, DevicesRepository, DeviceRow, NewDeviceRow, mapFirmwareArtifactRowToDto(), FirmwareArtifactsRepository, FirmwareArtifactsService, FirmwareReleasesRepository (+1 more)

### Community 92 - "catalogue.ts"
Cohesion: 0.11
Nodes (17): mapManufacturingBatchRowToDto(), ManufacturingBatchesRepository, ManufacturingBatchRow, NewManufacturingBatchRow, ManufacturingBatchesService, BATCH_STATUSES, BATCH_TRANSITIONS, BatchStatus (+9 more)

### Community 93 - "RequireCapability"
Cohesion: 0.05
Nodes (7): RequireCapability(), DevicesController, FirmwareReleasesController, ManufacturingBatchesController, ManufacturingProfilesController, UsersController, isUuid()

### Community 94 - "provisioningJobs.module.ts"
Cohesion: 0.13
Nodes (6): FirmwareArtifactsModule, FirmwareReleasesModule, ManufacturingCredentialsModule, ManufacturingProfilesModule, MatterIdentitiesModule, ProductsModule

### Community 95 - "products.controller.ts"
Cohesion: 0.16
Nodes (4): ProductsController, CreateProductDto, ListProductsQueryDto, UpdateProductDto

### Community 96 - "devDependencies"
Cohesion: 0.10
Nodes (20): devDependencies, drizzle-kit@^0.31.0, @nestjs/cli@^11.0.7, pino-pretty@^13.2.0, supertest@^7.1.0, testcontainers@^12.2.3, @testcontainers/postgresql@^12.2.3, tsconfig-paths@^4.2.0 (+12 more)

### Community 97 - "class-validator"
Cohesion: 0.26
Nodes (5): class-transformer@^0.5.1, FirmwareReferenceInputDto, OTA_DEPLOYMENT_STATUSES, class-transformer, class-validator

### Community 98 - "downloads.service.ts"
Cohesion: 0.09
Nodes (21): APP_CONFIG, AppConfig, parseBooleanFlag(), rawEnvSchema, APP_LOGGER, LOGGER_REDACT_PATHS, decodeFirmwareId(), encodeFirmwareId() (+13 more)

### Community 99 - "FirmwareChannel"
Cohesion: 0.54
Nodes (4): mapFirmwareReleaseRowToDto(), FirmwareChannel, FirmwareReleaseStatus, FirmwareReleaseDto

### Community 101 - "UpdateFirmwareReleaseDto"
Cohesion: 0.19
Nodes (5): CreateFirmwareReleaseDto, ListFirmwareReleasesQueryDto, UpdateFirmwareReleaseDto, FIRMWARE_CHANNELS, FIRMWARE_RELEASE_STATUSES

### Community 102 - "cli.ts"
Cohesion: 0.22
Nodes (14): CliResult, parseFlagValue(), runCli(), loadAgentConfig(), parseBoundedInt(), PreflightCheckItem, PreflightResult, runPreflight() (+6 more)

### Community 103 - "FirmwareReleasesService"
Cohesion: 0.22
Nodes (4): FirmwareReleaseRow, NewFirmwareReleaseRow, FirmwareReleasesService, ReleaseReadinessDto

### Community 104 - "compilerOptions"
Cohesion: 0.50
Nodes (3): compilerOptions, baseUrl, paths

### Community 105 - "users.dto.ts"
Cohesion: 0.21
Nodes (6): CreateUserDto, ListUsersQueryDto, ResetUserPasswordDto, UpdateUserDto, USER_STATUSES, USER_ROLES

### Community 106 - "api/package.json"
Cohesion: 0.12
Nodes (15): @aura/contracts@workspace:*, tsc-alias@^1.9.12, tsx@^4.19.3, @types/cookie-parser@^1.4.8, @types/node@^22.15.3, @types/pg@^8.11.14, @aura/contracts, tsx (+7 more)

### Community 107 - "SigningService"
Cohesion: 0.07
Nodes (12): SigningController, SignFirmwareDto, VerifyFirmwareDto, mapSignatureRowToDto(), SigningRepository, NewSignatureRow, SignatureRow, signatures (+4 more)

### Community 108 - "domains.ts"
Cohesion: 0.05
Nodes (36): DiagnosticsController, CreateOperatorNoteDto, DiagnosticEventInputDto, FleetHealthQueryDto, IngestDiagnosticsDto, toDeviceDiagnosticEventDto(), toDeviceHealthReportDto(), DiagnosticsRepository (+28 more)

### Community 109 - ".findById"
Cohesion: 0.23
Nodes (6): deriveProductSlug(), mapProductRowToDto(), NewProductRow, ProductRow, ProductsService, ProductStatus

### Community 110 - "users.service.ts"
Cohesion: 0.18
Nodes (13): AUDIT_ACTIONS, AUDIT_ACTOR_TYPES, CreateUserResponse, FAIL_CLOSED_AUDIT_ACTIONS, ResetPasswordResponse, UserDto, UserStatus, ADMIN_EXTRA_CAPABILITIES (+5 more)

### Community 111 - "ApiException"
Cohesion: 0.13
Nodes (5): ApiException, compareBinFiles(), FirmwareFsService, DeviceSurfaceController, assertSafePathSegment()

### Community 113 - "downloads.controller.ts"
Cohesion: 0.08
Nodes (6): DownloadsController, DownloadStatsQueryDto, ListDownloadsQueryDto, UploadFirmwareDto, DOWNLOAD_STATUSES, FirmwareFileEntryDto

### Community 114 - ".search"
Cohesion: 0.09
Nodes (5): SearchController, SearchQueryDto, SearchModule, SearchService, roleHasCapability()

### Community 115 - "CreateAgentCredentialDto"
Cohesion: 0.25
Nodes (4): CreateAgentCredentialDto, ListAgentCredentialsQueryDto, RotateAgentCredentialDto, AGENT_CREDENTIAL_STATUSES

### Community 116 - "ListAuditLogsQueryDto"
Cohesion: 0.10
Nodes (8): AuditController, ExportAuditLogsQueryDto, ListAuditLogsQueryDto, escapeCsvCell(), formatAuditLogsCsv(), sanitizeAuditMetadata(), sanitizeValue(), AUDIT_RESULTS

### Community 117 - "firmwareOta.ts"
Cohesion: 0.12
Nodes (15): FIRMWARE_RELEASE_TRANSITIONS, FirmwareArtifactBuildDto, OTA_ATTEMPT_STATUSES, OTA_ATTEMPT_TRANSITIONS, OTA_DEPLOYMENT_TRANSITIONS, OtaAttemptStatus, RELEASE_BLOCKING_REASONS, ReleaseBlockingReason (+7 more)

### Community 120 - "labelStudio.controller.ts"
Cohesion: 0.18
Nodes (9): BatchLabelPrintDto, BatchLayoutDto, CreateLabelPrintJobDto, CreateLabelTemplateDto, ListLabelPrintJobsQueryDto, PreviewLabelDto, UpdateLabelTemplateDto, UpdateLabelTemplateStatusDto (+1 more)

### Community 121 - "@eslint/js"
Cohesion: 0.33
Nodes (4): eslint-plugin-react-hooks@^5.2.0, @eslint/js, eslint-plugin-react-hooks, typescript-eslint

### Community 122 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, clean, dev, format, format:check, lint, test (+1 more)

### Community 124 - "CreateManufacturingBatchDto"
Cohesion: 0.23
Nodes (3): CreateManufacturingBatchDto, ListManufacturingBatchesQueryDto, UpdateManufacturingBatchDto

### Community 125 - "@nestjs/common"
Cohesion: 0.21
Nodes (5): AuditModule, DevicesModule, OnboardingAssetsModule, @nestjs/common, @nestjs/swagger

### Community 127 - "OtaResultReportDto"
Cohesion: 0.25
Nodes (3): OtaResultReportDto, OTA_DEVICE_REPORT_RESULTS, OtaDeviceReportResult

### Community 128 - ".generate"
Cohesion: 0.06
Nodes (25): OnboardingAssetsController, GenerateOnboardingAssetsDto, ListOnboardingAssetsQueryDto, ONBOARDING_ASSET_KINDS, ONBOARDING_ASSET_STATUSES, DecodedManualCode, decodeManualCode(), encodeManualCode() (+17 more)

### Community 129 - ".createTemplate"
Cohesion: 0.39
Nodes (3): toLabelTemplateDto(), TemplatesResponse, LabelTemplateDto

### Community 130 - "HardwareRevisionsRepository"
Cohesion: 0.20
Nodes (6): mapHardwareRevisionRowToDto(), HardwareRevisionsRepository, HardwareRevisionRow, NewHardwareRevisionRow, HardwareRevisionsService, HardwareRevisionDto

### Community 131 - "users.policy.ts"
Cohesion: 0.29
Nodes (5): COMMON_PASSWORDS, computeLockoutDurationMs(), LOCKOUT_MAX_MINUTES, LOCKOUT_THRESHOLD, PasswordPolicyContext

### Community 138 - "MatterIdentitiesController"
Cohesion: 0.11
Nodes (7): MatterIdentitiesController, IssueMatterIdentityDto, ListMatterIdentitiesQueryDto, RegisterMatterIdentityDto, RevokeMatterIdentityDto, UpdateMatterIdentityDto, MATTER_IDENTITY_STATUSES

### Community 139 - "manufacturingCredentials.service.ts"
Cohesion: 0.13
Nodes (33): toManufacturingCredentialDto(), assertBasenameOnlyToolchain(), assertOptionalSafeRef(), CREDENTIAL_PROFILE_CATALOGUE, CredentialProfileMetadata, deriveHardwareVerification(), validateManufacturingEvidencePayload(), ManufacturingAttestationRecord (+25 more)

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
Cohesion: 0.20
Nodes (10): CreateCommissioningSessionDto, ListCommissioningSessionsQueryDto, ReconcileCommissioningSessionDto, RecordCommissioningResultDto, ELIGIBLE_DEVICE_STATUSES, ELIGIBLE_IDENTITY_STATUSES, findMatterController(), MATTER_CONTROLLERS_CATALOGUE (+2 more)

### Community 146 - "Backup & Restore Runbook — Aura Console v3"
Cohesion: 0.50
Nodes (3): Backup & Restore Runbook — Aura Console v3, Coordinated Snapshot Procedure, Restore Drill Checklist

### Community 148 - "ListProvisioningJobsQueryDto"
Cohesion: 0.19
Nodes (3): CreateProvisioningJobDto, ListProvisioningJobsQueryDto, PROVISIONING_JOB_STATUSES

### Community 149 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, declaration, declarationDir, module, moduleResolution, outDir, rootDir, exclude (+3 more)

### Community 151 - "security.ts"
Cohesion: 0.19
Nodes (10): validateJobSpecification(), AGENT_ID_PATTERN, assertSafeProvisioningSpecification(), findForbiddenSpecificationKey(), FORBIDDEN_KEY_SET, isPublicDeviceId(), MANUFACTURING_REFERENCE_PATTERN, PRODUCT_CODE_PATTERN (+2 more)

### Community 152 - "compilerOptions"
Cohesion: 0.18
Nodes (10): compilerOptions, declaration, module, moduleResolution, outDir, rootDir, exclude, extends (+2 more)

### Community 155 - "matter-codec/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, module, moduleResolution, noEmit, extends, include, ../../tsconfig.base.json

### Community 156 - "LabelStudioService"
Cohesion: 0.15
Nodes (6): toLabelPrintJobDto(), LabelStudioRepository, LabelPrintJobRow, LabelTemplateRow, LabelStudioService, LabelPrintJobDto

### Community 158 - "app.module.ts"
Cohesion: 0.07
Nodes (10): DatabaseModule, AgentCredentialsModule, CommissioningModule, DownloadsModule, HealthController, LabelStudioModule, ManufacturingBatchesModule, RetentionModule (+2 more)

### Community 161 - "createAdmin/index.ts"
Cohesion: 0.19
Nodes (9): main(), parseCreateAdminArgs(), ParsedArgs, readStdin(), filterByPrefix(), generate(), AppModule, dotenv (+1 more)

## Knowledge Gaps
- **116 isolated node(s):** `RFC-9562`, `./tsconfig.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+111 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 908 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **35 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ApiException` connect `ApiException` to `.generate`, `.createTemplate`, `HardwareRevisionsRepository`, `users.policy.ts`, `UsersService`, `otaDeployments.service.ts`, `devices.dto.ts`, `ManufacturingProfilesRepository`, `commissioning.service.ts`, `AdminAuthenticatedRequest`, `manufacturingCredentials.service.ts`, `contracts/src/index.ts`, `commissioning.controller.ts`, `ApiException`, `onboardingAssets.service.ts`, `hardwareRevisions.controller.ts`, `matter.ts`, `MatterIdentitiesService`, `LabelStudioService`, `rbac.ts`, `apiException.ts`, `svgSanitizer.ts`, `manufacturingCredentials.repository.ts`, `AgentCredentialsService`, `.record`, `DatabaseService`, `catalogue.ts`, `RequireCapability`, `products.controller.ts`, `downloads.service.ts`, `FirmwareChannel`, `AgentProvisioningController`, `FirmwareReleasesService`, `SigningService`, `domains.ts`, `.findById`, `users.service.ts`?**
  _High betweenness centrality (0.119) - this node is a cross-community bridge._
- **What connects `RFC-9562`, `./tsconfig.json`, `../../tsconfig.base.json` to the rest of the system?**
  _116 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `users-page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09760216143194866 - nodes in this community are weakly interconnected._
- **Why does `@nestjs/common` connect `@nestjs/common` to `users.policy.ts`, `otaDeployments.service.ts`, `agentProvisioning.module.ts`, `devices.dto.ts`, `deviceSurface.module.ts`, `hardwareRevisions.module.ts`, `MatterIdentitiesController`, `AdminAuthenticatedRequest`, `manufacturingCredentials.service.ts`, `dependencies`, `contracts/src/index.ts`, `commissioning.controller.ts`, `ApiException`, `auth.repository.ts`, `hardwareRevisions.controller.ts`, `onboardingAssets.service.ts`, `database.service.ts`, `createTestApp.ts`, `matter.ts`, `app.module.ts`, `rbac.ts`, `apiException.ts`, `svgSanitizer.ts`, `manufacturingCredentials.repository.ts`, `AgentCredentialsService`, `PaginationCursor`, `RequireCapability`, `provisioningJobs.module.ts`, `products.controller.ts`, `downloads.service.ts`, `api/package.json`, `SigningService`, `domains.ts`, `users.service.ts`, `downloads.controller.ts`, `.search`, `labelStudio.controller.ts`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Should `UsersService` be split into smaller, more focused modules?**
  _Cohesion score 0.12698412698412698 - nodes in this community are weakly interconnected._
- **Why does `RequireCapability()` connect `RequireCapability` to `.generate`, `CommissioningController`, `devices.dto.ts`, `MatterIdentitiesController`, `AdminAuthenticatedRequest`, `.create`, `commissioning.controller.ts`, `hardwareRevisions.controller.ts`, `rbac.ts`, `apiException.ts`, `ImportFirmwareArtifactDto`, `manufacturingCredentials.repository.ts`, `products.controller.ts`, `SigningService`, `domains.ts`, `ProvisioningJobsController`, `downloads.controller.ts`, `.search`, `ListAuditLogsQueryDto`, `LabelStudioController`, `labelStudio.controller.ts`, `@nestjs/common`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Should `Aura Console v3 — Module-by-Module Implementation Plan` be split into smaller, more focused modules?**
  _Cohesion score 0.05609756097560976 - nodes in this community are weakly interconnected._