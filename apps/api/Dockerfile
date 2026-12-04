# Base image for both API stages. Build context must be the repository root.
FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@10.34.9
WORKDIR /app

# Install all workspace dependencies (needed to build shared + api).
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

# Compile the shared package first, then the API (migrations are copied too).
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @portalone/shared build \
  && pnpm --filter @portalone/api build

# Produce an isolated production deployment for the API.
FROM build AS production
RUN pnpm --filter @portalone/api deploy --prod --legacy /prod/api

# Runtime image: only the deployed API, production dependencies and migrations.
FROM node:22-alpine AS runner
ENV NODE_ENV=production
ENV PORT=3000
ENV UPLOAD_DIR=/data/uploads
ENV CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium-browser
WORKDIR /app

# Chromium is required by the server-side PDF renderer. Fonts are installed so
# contract previews match the editor instead of falling back to bitmap fonts.
RUN apk add --no-cache \
  chromium \
  nss \
  freetype \
  harfbuzz \
  ca-certificates \
  ttf-dejavu \
  font-noto

COPY --from=production /prod/api/package.json ./
COPY --from=production /prod/api/dist ./dist
COPY --from=production /prod/api/node_modules ./node_modules

# UPLOAD_DIR defaults to /data/uploads. Create it with the runtime user so a
# mounted volume inherits the expected ownership on first boot.
RUN mkdir -p /data/uploads && chown -R node:node /app /data

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/public/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Migrations are idempotent and run automatically on every boot, then the
# compiled Fastify server starts. No interactive command is involved.
CMD ["sh", "-c", "node dist/db/migrate.js && node dist/server.js"]
