# Graph Report - Aura-Console  (2026-12-18)

## Corpus Check
- 242 files · ~115,274 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 10 file(s) not represented in the graph (top: (none) 6, .example 2, .css 1)

## Summary
- 1659 nodes · 4431 edges · 109 communities (86 shown, 23 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 208 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8fcac342`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- users-page.tsx
- ApiException
- turbo run Flags and CLI Commands Reference
- Aura Console v3 — Module-by-Module Implementation Plan
- package.json
- devDependencies
- domains.ts
- all-exceptions.filter.ts
- audit.controller.ts
- manufacturing-agent/package.json
- web/package.json
- manufacturing-batches.controller.ts
- Turborepo Skill Overview
- dependencies
- src/index.ts
- tasks
- env.schema.ts
- ApiException
- auth.service.ts
- auth.repository.ts
- components.json
- src/index.ts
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
- OtaResultStubDto
- Vercel Deployment Reference
- roles.ts
- compilerOptions
- migrate-radix-to-base Skill
- RequireCapability
- devices.dto.ts
- compilerOptions
- ref_vitest
- manufacturing-profiles.dto.ts
- compilerOptions
- .create
- compilerOptions
- Overlays Props Migration Mapping
- Display, Toast, Form and Misc Props Mapping
- Turborepo Filter Syntax Reference
- vite.config.ts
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
- catalogue.ts
- interface
- Configuration Gotchas Guide
- Global Options Reference
- manufacturing-agent/tsconfig.build.json
- Class-String Rewrites (Layer 2)
- Menu Family Props Mapping
- shadcn CLI Commands (init, apply, add, search, view, docs, info, build)
- Global Hash Inputs vs Task Hash Inputs and global.inputs Folding
- AuditRepository
- tsconfig.scripts.json
- health.controller.ts
- shadcn/ui Logo
- Application Packages (apps/) vs Library Packages (packages/)
- @nestjs/common
- Dual White Diagonal Slash Glyph on Rounded Black Badge
- Node.js Subpath Imports Over TypeScript paths and Project References
- Vercel Remote Cache and Self-Hosted Remote Cache Servers
- Environment Variables in Turborepo
- ProductsRepository
- .claude/CLAUDE.md Graphify Skill Trigger
- Dependency Version Sync (syncpack, manypkg, sherif, pnpm catalogs)
- Workspace Configuration (pnpm, npm/yarn/bun/nub, aube, polyglot)
- Remote Cache Artifact Signing and Cache Read/Write Modes
- Content-Addressed Local Cache (.turbo/cache/*.tar.zst) Outputs and Logs
- Package-Level turbo.json Configurations with extends
- Transit Nodes Pattern for Parallel Cache-Invalidated Tasks
- Dev Task ^dev Pattern for turbo watch
- Non-Destructive Lifecycle Invariant
- DatabaseService
- users.controller.ts
- @testing-library/jest-dom
- UpdateProductDto
- CreateHardwareRevisionDto
- api/package.json
- products.controller.ts
- DevicesRepository
- create-admin/index.ts
- DeviceStatus
- users.policy.ts
- class-validator
- compilerOptions
- @nestjs/cli@^11.0.7
- @nestjs/testing
- @testcontainers/postgresql
- tsx@^4.19.3

## God Nodes (most connected - your core abstractions)
1. `ApiException` - 72 edges
2. `cn()` - 51 edges
3. `@nestjs/common` - 48 edges
4. `RequireCapability()` - 37 edges
5. `UsersPage()` - 36 edges
6. `DevicesPage()` - 35 edges
7. `ManufacturingBatchesPage()` - 35 edges
8. `HardwareRevisionsPage()` - 34 edges
9. `ManufacturingProfilesPage()` - 34 edges
10. `DatabaseService` - 30 edges

## Surprising Connections (you probably didn't know these)
- `ParsedArgs` --references--> `UserRole`  [EXTRACTED]
  apps/api/scripts/create-admin/index.ts → packages/contracts/src/roles.ts
- `AuthenticatedOperator` --references--> `UserRole`  [EXTRACTED]
  apps/api/src/common/auth/rbac.ts → packages/contracts/src/roles.ts
- `ApiExceptionOptions` --references--> `ApiFieldError`  [EXTRACTED]
  apps/api/src/common/errors/api-exception.ts → packages/contracts/src/errors.ts
- `ApiException` --references--> `ApiErrorCode`  [EXTRACTED]
  apps/api/src/common/errors/api-exception.ts → packages/contracts/src/errors.ts
- `ApiException` --references--> `ApiFieldError`  [EXTRACTED]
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

## Communities (109 total, 23 thin omitted)

### Community 0 - "users-page.tsx"
Cohesion: 0.11
Nodes (102): AppShell(), NAV_SECTIONS, NavSection, IdentifierChip(), IdentifierKind, KIND_LABELS, OneTimeSecretDialog(), OneTimeSecretDialogProps (+94 more)

### Community 1 - "ApiException"
Cohesion: 0.20
Nodes (5): mapUserRowToDto(), UsersPolicy, UsersService, UserDto, UserRole

### Community 2 - "turbo run Flags and CLI Commands Reference"
Cohesion: 0.20
Nodes (9): Cache & Debugging Flags (--cache, --graph, --summarize, --output-logs, --profile, -v), Execution Control Flags (--dry, --force, --concurrency, --continue, --only, --parallel), turbo run Flags and CLI Commands Reference, Turborepo Subcommands (boundaries, watch, prune, link, login, generate, docs, ls, query, devtools, daemon), UI Output Modes (--ui stream|tui) & TUI Keybinds, futureFlags (globalConfiguration, affectedUsingTaskInputs, watchUsingTaskInputs, filterUsingTasks, etc.), Task env, passThroughEnv, cache, persistent, interactive, outputLogs, with, interruptible, extends, turbo watch Reference (+1 more)

### Community 3 - "Aura Console v3 — Module-by-Module Implementation Plan"
Cohesion: 0.06
Nodes (41): AGENTS.md — Aura Console (v3 Clean-Room), Clean-Room Implementation Rules, Turborepo 2 + pnpm Workspaces Layout, Non-Negotiable Invariants, Architecture & Plane Separation, Aura Console Web SPA HTML Shell, Operator Auth, Sessions, CSRF, RBAC & Audit Trail, Control Plane (API Server) (+33 more)

### Community 4 - "package.json"
Cohesion: 0.07
Nodes (31): description, devDependencies, eslint@^9.25.0, @eslint/js@^9.25.0, globals@^16.0.0, prettier@^3.5.3, turbo@^2.5.0, typescript@^5.8.3 (+23 more)

### Community 5 - "devDependencies"
Cohesion: 0.11
Nodes (18): devDependencies, drizzle-kit@^0.31.0, supertest@^7.1.0, @swc/core@^1.11.21, testcontainers@^12.2.3, tsc-alias@^1.9.12, tsconfig-paths@^4.2.0, @types/express@^5.0.1 (+10 more)

### Community 6 - "domains.ts"
Cohesion: 0.07
Nodes (26): AGENT_REPORTABLE_ERROR_CODES, AgentReportableErrorCode, COMMISSIONING_STATUSES, CREDENTIAL_PROFILES, DEVICE_FRESHNESS_STATES, DEVICE_HEALTH_STATUSES, DEVICE_STATUSES, DeviceFreshnessState (+18 more)

### Community 7 - "all-exceptions.filter.ts"
Cohesion: 0.14
Nodes (11): AllExceptionsFilter, DEFAULT_CODES, extractFieldErrors(), isPgUniqueViolation(), STATUS_NAMES, ApiExceptionOptions, API_ERROR_CODES, ApiErrorBody (+3 more)

### Community 8 - "audit.controller.ts"
Cohesion: 0.11
Nodes (7): AuditController, ExportAuditLogsQueryDto, ListAuditLogsQueryDto, escapeCsvCell(), formatAuditLogsCsv(), sanitizeAuditMetadata(), sanitizeValue()

### Community 9 - "manufacturing-agent/package.json"
Cohesion: 0.09
Nodes (24): bin, aura-manufacturing-agent, dependencies, @aura/contracts@workspace:*, devDependencies, tsx@^4.19.3, @types/node@^22.15.3, vitest@^3.1.2 (+16 more)

### Community 10 - "web/package.json"
Cohesion: 0.12
Nodes (23): devDependencies, eslint-plugin-react-hooks@^5.2.0, jsdom@^26.1.0, tailwindcss@^4.1.4, @testing-library/react@^16.3.0, tw-animate-css@^1.2.5, @types/node@^22.15.3, @types/react@^19.1.2 (+15 more)

### Community 11 - "manufacturing-batches.controller.ts"
Cohesion: 0.07
Nodes (12): ManufacturingBatchesController, CreateManufacturingBatchDto, ListManufacturingBatchesQueryDto, UpdateManufacturingBatchDto, mapManufacturingBatchRowToDto(), ManufacturingBatchesModule, ManufacturingBatchesRepository, ManufacturingBatchRow (+4 more)

### Community 12 - "Turborepo Skill Overview"
Cohesion: 0.15
Nodes (16): Turborepo Task Orchestration Command Workflow, Dependency Management Guide, Creating Internal Packages Guide, Monorepo Best Practices Overview, Repository Structure Guide, Turborepo Boundaries Overview (Experimental), Tag-Based Boundary Rules (allow/deny dependencies and dependents), Debugging Cache Issues Guide (+8 more)

### Community 13 - "dependencies"
Cohesion: 0.09
Nodes (23): dependencies, @aura/contracts@workspace:*, class-transformer@^0.5.1, cookie-parser@^1.4.7, drizzle-orm@^0.43.1, express@^5.2.1, @nestjs/common@^11.1.0, @nestjs/platform-express@^11.1.0 (+15 more)

### Community 14 - "src/index.ts"
Cohesion: 0.15
Nodes (24): generateUuidV7(), decodeCursor(), encodeCursor(), mapAuditLogRowToDto(), AuditListQuery, AuditService, RecordAuditInput, RFC-9562 (+16 more)

### Community 15 - "tasks"
Cohesion: 0.10
Nodes (20): dependsOn, inputs, outputs, cache, cache, dependsOn, persistent, dependsOn (+12 more)

### Community 16 - "env.schema.ts"
Cohesion: 0.21
Nodes (6): assertSeedAllowed(), main(), loadAppConfig(), parseBooleanFlag(), parseTrustProxy(), rawEnvSchema

### Community 17 - "ApiException"
Cohesion: 0.15
Nodes (11): ApiException, assertDeviceTransition(), formatPublicDeviceId(), MAX_DEVICE_SEQUENCE, normalizeEfuseId(), normalizeMacAddress(), normalizeSerialNumber(), deriveProductSlug() (+3 more)

### Community 18 - "auth.service.ts"
Cohesion: 0.09
Nodes (11): AuthenticatedOperator, mapSessionRowToDto(), AuthRepository, SessionRow, AuthService, CreatedSession, ResolvedSession, sha256Hex() (+3 more)

### Community 19 - "auth.repository.ts"
Cohesion: 0.16
Nodes (11): AuraTransaction, RecordAuditOptions, SessionWithUserRow, NewSessionRow, sessions, USER_PUBLIC_COLUMNS, UsersRepository, NewUserRow (+3 more)

### Community 20 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 21 - "src/index.ts"
Cohesion: 0.24
Nodes (15): AuraDatabase, enumCheck(), PaginationCursor, AuditListFilter, AuditLogRow, auditLogs, NewAuditLogRow, devices (+7 more)

### Community 22 - "postgres"
Cohesion: 0.11
Nodes (17): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, timeout, environment (+9 more)

### Community 23 - "contracts/package.json"
Cohesion: 0.12
Nodes (17): devDependencies, vitest@^3.1.2, exports, vitest, main, module, name, private (+9 more)

### Community 24 - "create-test-app.ts"
Cohesion: 0.20
Nodes (9): createTestApp(), TestAppHandle, StartedTestPostgres, startTestPostgres(), AuthSession, LoginCookies, BoomTestController, reflect-metadata (+1 more)

### Community 25 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, @aura/contracts@workspace:*, class-variance-authority@^0.7.1, clsx@^2.1.1, cn@^0.5.2, lucide-react@^0.503.0, radix-ui@^1.8.4, react@^19.1.0 (+9 more)

### Community 26 - "steps"
Cohesion: 0.12
Nodes (16): jobs, verify, name, on, pull_request, push, branches, branches (+8 more)

### Community 28 - "shadcn/ui Skill"
Cohesion: 0.14
Nodes (12): shadcn CLI Reference, Framework Templates and Monorepo Support, Registry Address Schemes and Dependencies, Registry Authoring and Addresses, Source vs Built Registry Mental Model, Icons Rules, Pass Icons as Component Objects, shadcn/ui Skill (+4 more)

### Community 29 - "app.module.ts"
Cohesion: 0.07
Nodes (14): APP_CONFIG, AppConfig, DatabaseModule, APP_LOGGER, createAppLogger(), LOGGER_REDACT_PATHS, AuditModule, AuthModule (+6 more)

### Community 30 - "scripts"
Cohesion: 0.13
Nodes (15): scripts, build, clean, cli:create-admin, db:generate, db:migrate, db:push, db:seed (+7 more)

### Community 31 - "Base vs Radix API Rules"
Cohesion: 0.14
Nodes (13): Checkbox Indeterminate Split and Switch Mapping, Form Controls Props Mapping, RadioGroup and Radio Namespace Split Mapping, Select Portal-Positioner-Popup and GroupLabel Mapping, Slider Control-Track-Indicator and thumbAlignment Mapping, Radix-to-Base UI Coverage Matrix, Universal Migration Patterns and Matrix, Dual Radix Import Forms to Base UI Subpaths (+5 more)

### Community 32 - ".login"
Cohesion: 0.08
Nodes (20): AdminAuthenticatedRequest, AuthenticatedOnly(), AuthController, ChangePasswordDto, LoginDto, App(), makeSession(), renderWithSession() (+12 more)

### Community 33 - "configure-platform.ts"
Cohesion: 0.09
Nodes (28): configurePlatform(), ConfigurePlatformOptions, CONTENT_SECURITY_POLICY, flattenValidationErrors(), PublicAdminRoute(), clientIp(), getRequestContext(), RequestActor (+20 more)

### Community 34 - "OtaResultStubDto"
Cohesion: 0.16
Nodes (3): DeviceSurfaceController, OtaResultStubDto, DeviceSurfaceModule

### Community 35 - "Vercel Deployment Reference"
Cohesion: 0.17
Nodes (10): Vercel Deployment Reference, Vercel Monorepo Root Directory & Build Command, Vercel Automatic Remote Cache, turbo-ignore Ignored Build Step on Vercel, turbo-ignore CLI Usage & Exit Codes, Environment Variable Gotchas, Next.js .env Configuration & global.inputs Opt-Out Example, Automatic Framework Inference & Opt-Out (--framework-inference=false) (+2 more)

### Community 36 - "roles.ts"
Cohesion: 0.06
Nodes (30): CapabilityGuard, CliResult, runCli(), AgentConfig, loadAgentConfig(), parseBoundedInt(), validateJobSpecification(), deriveTargetId() (+22 more)

### Community 37 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, lib, noFallthroughCasesInSwitch, noImplicitOverride, noUncheckedIndexedAccess (+4 more)

### Community 38 - "migrate-radix-to-base Skill"
Cohesion: 0.20
Nodes (7): migrate-radix-to-base Skill, Per-Component .migration Report Format, Migration Preflight Workflow, Progressive Strangler-Fig Migration Mode, Whole-Project Migration Mode, Tooltip Arrow Classes and Accordion Panel Inner Div Shape, Target Wrapper Shapes (Golden-Derived)

### Community 39 - "RequireCapability"
Cohesion: 0.12
Nodes (3): RequireCapability(), DevicesController, HardwareRevisionsController

### Community 40 - "devices.dto.ts"
Cohesion: 0.18
Nodes (7): BulkImportDeviceItemDto, BulkImportDevicesDto, BulkImportQueryDto, CreateDeviceDto, HardwareIdentityInputDto, ListDevicesQueryDto, UpdateDeviceDto

### Community 41 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, declaration, declarationDir, module, moduleResolution, outDir, rootDir, exclude (+3 more)

### Community 42 - "ref_vitest"
Cohesion: 0.16
Nodes (9): unplugin-swc@^1.5.5, filterByPrefix(), generate(), ALLOWED_EXCEPTIONS, MODULE_KINDS, MODULES_ROOT, SRC_ROOT, walkTsFiles() (+1 more)

### Community 43 - "manufacturing-profiles.dto.ts"
Cohesion: 0.20
Nodes (8): CreateManufacturingProfileDto, ListManufacturingProfilesQueryDto, ProfileCommissioningInputDto, ProfileEspMatterInputDto, ProfileMatterInputDto, ProfileToolingInputDto, UpdateManufacturingProfileDto, CommissioningMode

### Community 44 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, baseUrl, emitDecoratorMetadata, experimentalDecorators, isolatedModules, module, moduleResolution, outDir (+5 more)

### Community 45 - ".create"
Cohesion: 0.14
Nodes (5): ManufacturingProfilesController, mapManufacturingProfileRowToDto(), ManufacturingProfilesService, normalizeEspMatter(), ManufacturingProfileDto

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

### Community 50 - "vite.config.ts"
Cohesion: 0.25
Nodes (6): @tailwindcss/vite@^4.1.4, vite@^6.3.2, @vitejs/plugin-react@^4.4.1, @tailwindcss/vite, vite, @vitejs/plugin-react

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

### Community 61 - "catalogue.ts"
Cohesion: 0.14
Nodes (15): BATCH_STATUSES, BATCH_TRANSITIONS, BulkImportDevicesResult, COMMISSIONING_MODES, HardwareIdentityDto, PRODUCT_STATUSES, ProfileCommissioningConfigDto, ProfileEspMatterConfigDto (+7 more)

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

### Community 71 - "tsconfig.scripts.json"
Cohesion: 0.25
Nodes (7): compilerOptions, outDir, rootDir, exclude, extends, include, ./tsconfig.json

### Community 73 - "shadcn/ui Logo"
Cohesion: 0.67
Nodes (3): Black Rounded Square with Two Parallel White Diagonal Pill Bars, shadcn Skill Brand Icon Asset, shadcn/ui Logo

### Community 74 - "Application Packages (apps/) vs Library Packages (packages/)"
Cohesion: 0.67
Nodes (3): JIT vs Compiled Package Strategies, Application Packages (apps/) vs Library Packages (packages/), Workspace Boundary Violations and Circular Dependency Checks

### Community 75 - "@nestjs/common"
Cohesion: 0.18
Nodes (7): AUTHENTICATED_ONLY_META_KEY, CAPABILITY_META_KEY, PUBLIC_ADMIN_META_KEY, mapHardwareRevisionRowToDto(), HardwareRevisionsService, HardwareRevisionDto, @nestjs/common

### Community 79 - "Environment Variables in Turborepo"
Cohesion: 0.50
Nodes (4): global.env and global.passThroughEnv Rename under globalConfiguration, Hashed (env/globalEnv) vs Runtime-Only (passThroughEnv/globalPassThroughEnv), Environment Variables in Turborepo, Env Variable Wildcards (*) and Negation (!)

### Community 80 - "ProductsRepository"
Cohesion: 0.14
Nodes (6): HardwareRevisionsRepository, HardwareRevisionRow, NewHardwareRevisionRow, ProductsRepository, NewProductRow, ProductRow

### Community 92 - "DatabaseService"
Cohesion: 0.17
Nodes (4): DatabaseService, ManufacturingProfilesRepository, ManufacturingProfileRow, NewManufacturingProfileRow

### Community 93 - "users.controller.ts"
Cohesion: 0.24
Nodes (5): CreateUserDto, ListUsersQueryDto, ResetUserPasswordDto, UpdateUserDto, UserStatus

### Community 95 - "UpdateProductDto"
Cohesion: 0.24
Nodes (3): CreateProductDto, ListProductsQueryDto, UpdateProductDto

### Community 96 - "CreateHardwareRevisionDto"
Cohesion: 0.28
Nodes (3): CreateHardwareRevisionDto, ListHardwareRevisionsQueryDto, UpdateHardwareRevisionDto

### Community 97 - "api/package.json"
Cohesion: 0.14
Nodes (13): pg@^8.15.6, pino-pretty@^13.2.0, @types/cookie-parser@^1.4.8, @types/pg@^8.11.14, vitest@^3.1.2, vitest, name, private (+5 more)

### Community 98 - "products.controller.ts"
Cohesion: 0.20
Nodes (5): ProductsController, ProductsService, AUDIT_RESULTS, ProductStatus, class-transformer

### Community 99 - "DevicesRepository"
Cohesion: 0.22
Nodes (4): DevicesRepository, DeviceRow, NewDeviceRow, DeviceTimelineEntryDto

### Community 100 - "create-admin/index.ts"
Cohesion: 0.20
Nodes (9): dotenv@^16.5.0, @nestjs/core@^11.1.0, main(), parseCreateAdminArgs(), ParsedArgs, readStdin(), AppModule, dotenv (+1 more)

### Community 101 - "DeviceStatus"
Cohesion: 0.38
Nodes (7): mapDeviceRowToDto(), DeviceListFilter, DevicesService, DeviceDto, CommissioningStatus, DeviceStatus, ProvisioningStatus

### Community 102 - "users.policy.ts"
Cohesion: 0.29
Nodes (6): COMMON_PASSWORDS, computeLockoutDurationMs(), LOCKOUT_MAX_MINUTES, LOCKOUT_THRESHOLD, PasswordPolicyContext, scryptAsync()

### Community 103 - "class-validator"
Cohesion: 0.29
Nodes (3): class-validator@^0.14.1, FirmwareReferenceInputDto, class-validator

### Community 104 - "compilerOptions"
Cohesion: 0.50
Nodes (3): compilerOptions, baseUrl, paths

## Knowledge Gaps
- **113 isolated node(s):** `RFC-9562`, `./tsconfig.json`, `../../tsconfig.base.json`, `./tsconfig.json`, `./tsconfig.json` (+108 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 582 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `ApiException` connect `ApiException` to `.login`, `configure-platform.ts`, `products.controller.ts`, `DevicesRepository`, `roles.ts`, `DeviceStatus`, `users.policy.ts`, `all-exceptions.filter.ts`, `devices.dto.ts`, `RequireCapability`, `ApiException`, `@nestjs/common`, `manufacturing-batches.controller.ts`, `manufacturing-profiles.dto.ts`, `src/index.ts`, `.create`, `isUuid`, `users.controller.ts`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **What connects `RFC-9562`, `./tsconfig.json`, `../../tsconfig.base.json` to the rest of the system?**
  _113 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `users-page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11300023132084201 - nodes in this community are weakly interconnected._
- **Why does `@nestjs/common` connect `@nestjs/common` to `all-exceptions.filter.ts`, `manufacturing-batches.controller.ts`, `dependencies`, `src/index.ts`, `ApiException`, `auth.service.ts`, `auth.repository.ts`, `src/index.ts`, `create-test-app.ts`, `isUuid`, `app.module.ts`, `configure-platform.ts`, `OtaResultStubDto`, `devices.dto.ts`, `manufacturing-profiles.dto.ts`, `health.controller.ts`, `DatabaseService`, `users.controller.ts`, `api/package.json`, `products.controller.ts`, `users.policy.ts`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `Aura Console v3 — Module-by-Module Implementation Plan` be split into smaller, more focused modules?**
  _Cohesion score 0.05609756097560976 - nodes in this community are weakly interconnected._
- **Why does `DatabaseService` connect `DatabaseService` to `ApiException`, `DevicesRepository`, `AuditRepository`, `manufacturing-batches.controller.ts`, `src/index.ts`, `ProductsRepository`, `auth.service.ts`, `auth.repository.ts`, `src/index.ts`, `create-test-app.ts`, `app.module.ts`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.0746031746031746 - nodes in this community are weakly interconnected._