# One container, one SQLite file in /app/data. Mount a volume there.
# Pinned by digest (Dependabot proposes newer ones after 7 days).
FROM node:26.14.0-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS base
WORKDIR /app
# Node 25+ no longer ships corepack: install it from npm, pinned (npm doesn't
# apply pnpm's 7-day wait), then it fetches the pnpm in packageManager.
RUN npm install -g corepack@0.36.0 && corepack enable

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm build

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM base AS runner
ENV NODE_ENV=production
ENV DATABASE_URL=file:/app/data/marcapaxinas.db
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY package.json next.config.ts ./
COPY db/migrations ./db/migrations
COPY scripts ./scripts
RUN mkdir -p /app/data && chown node:node /app/data
VOLUME /app/data
EXPOSE 3000
# Starts as root to hand /app/data to `node`, then runs as `node`
# (scripts/docker-start.sh).
CMD ["sh", "scripts/docker-start.sh"]
