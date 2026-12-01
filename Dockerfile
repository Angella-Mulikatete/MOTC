# One image for both Railway services (see railway/web.json and railway/worker.json):
#   web     node_modules/.bin/next start   (also runs db:migrate before each deploy)
#   worker  bun worker/index.ts
# No secrets at build time: settings are read when the app starts, from the service's variables.

FROM oven/bun:1.3.14 AS bun

FROM node:24-bookworm-slim AS base
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run build

FROM base AS runtime
ENV NODE_ENV=production
# Dev dependencies stay: drizzle-kit runs the migrations and the worker runs TypeScript under Bun.
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
# next start listens on $PORT (set by Railway), default 3000.
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0"]
