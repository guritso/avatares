FROM postgres:18-alpine AS initsql

WORKDIR /docker-entrypoint-initdb.d

COPY server/db/init.sql .

FROM node:24-alpine AS builder

WORKDIR /build

COPY server/package.json pnpm-lock.yaml ./server/

WORKDIR /build/server

RUN corepack enable
RUN pnpm install --filter=avataris-server

COPY common ../common
COPY server .

RUN pnpm build:ts

FROM node:24-alpine AS runner

WORKDIR /app/server

COPY --from=builder /build/server/package.json ./
COPY --from=builder /build/server/pnpm-lock.yaml ./
COPY --from=builder /build/server/dist ./dist

RUN corepack enable
RUN pnpm install --filter=avataris-server --prod

RUN apk add --no-cache curl

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:3331/api || exit 1

EXPOSE 3331

CMD ["pnpm", "start"]