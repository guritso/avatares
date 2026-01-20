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

CMD ["pnpm", "start"]