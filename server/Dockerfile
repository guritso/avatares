FROM node:24-alpine AS builder

WORKDIR /build

COPY common ./common
COPY server ./server

WORKDIR /build/server

RUN corepack enable
RUN pnpm install
RUN pnpm build

FROM node:24-alpine AS runner

WORKDIR /app/server

COPY --from=builder /build/server/dist ./dist
COPY --from=builder /build/server/package.json ./
COPY --from=builder /build/server/pnpm-lock.yaml ./

RUN corepack enable
RUN pnpm install --frozen-lockfile --prod

CMD ["pnpm", "start"]