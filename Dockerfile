# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/matter-codec/package.json packages/matter-codec/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/manufacturing-agent/package.json apps/manufacturing-agent/
RUN pnpm install --frozen-lockfile

FROM deps AS builder
WORKDIR /app
COPY packages/ packages/
COPY apps/ apps/
RUN pnpm turbo run build --filter=@aura/api --filter=@aura/web

FROM base AS runner
RUN apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV WEBUI_DIST_DIR=/app/apps/web/dist

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/contracts ./packages/contracts
COPY --from=builder /app/packages/matter-codec ./packages/matter-codec
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/dist-scripts ./apps/api/dist-scripts
COPY --from=builder /app/apps/api/drizzle ./apps/api/drizzle
COPY --from=builder /app/apps/web/dist ./apps/web/dist

RUN mkdir -p /app/apps/api/firmwares /app/apps/api/logs /app/apps/api/keys \
  && chown -R node:node /app/apps/api/firmwares /app/apps/api/logs /app/apps/api/keys \
  && chmod 700 /app/apps/api/keys

USER node
WORKDIR /app/apps/api
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/ || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
