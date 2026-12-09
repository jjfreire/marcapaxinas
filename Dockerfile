# One container, one SQLite file in /app/data. Mount a volume there.
# Pinned by digest (Dependabot proposes newer ones after 7 days).
FROM node:22.23.5-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS base
WORKDIR /app
RUN corepack enable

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
