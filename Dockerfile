# Multi-stage image for the API workspace.
#
# The build context is the repository root (see docker-compose.yml) because the install needs
# `package.json`, `package-lock.json`, `turbo.json`, `packages/contracts` and `apps/api` — the API
# workspace alone does not describe the dependency graph.
#
# The dashboard is NOT built here. It is a separate artifact served by this process from
# `apps/web/dist`; building it inside the API image would add a full Vite toolchain to a runtime image
# whose only job is to stream binaries. That is a deliberate choice (see docs/webui-design.md).

# ---- dependency + build stage -------------------------------------------------
FROM node:20-alpine AS build-stage

WORKDIR /app

# Manifests first, so a source-only change does not invalidate the install layer.
COPY package.json package-lock.json turbo.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/

# `--ignore-scripts` skips husky (there are no git hooks in an image) and mongodb-memory-server's binary
# download (a test-only dependency the runtime never uses).
RUN npm ci --ignore-scripts

COPY apps/api apps/api
COPY packages/contracts packages/contracts

# Built from the workspace root so Turborepo resolves the dependency graph.
RUN npx turbo run build --filter=@aura/api

# ---- runtime stage ------------------------------------------------------------
FROM node:20-alpine AS production-build-stage

ENV NODE_ENV=production

WORKDIR /app

COPY --from=build-stage /app/package.json /app/package-lock.json ./
COPY --from=build-stage /app/apps/api/package.json apps/api/
COPY --from=build-stage /app/apps/web/package.json apps/web/
COPY --from=build-stage /app/packages/contracts packages/contracts

# Production dependencies only. `--workspace=@aura/api` keeps the dashboard's React/Vite tree out.
RUN npm ci --omit=dev --ignore-scripts --workspace=@aura/api --include-workspace-root

COPY --from=build-stage /app/apps/api/dist apps/api/dist

# Firmware and keys are mounted at runtime (see docker-compose.yml); the directories are created here so
# the service can start before any artifact exists.
RUN mkdir -p apps/api/firmwares/logs apps/api/keys

EXPOSE 3000

CMD ["node", "apps/api/dist/main.js"]

# ---- development stage --------------------------------------------------------
FROM build-stage AS development-build-stage

ENV NODE_ENV=development

WORKDIR /app/apps/api

EXPOSE 3000

CMD ["npm", "run", "dev"]
