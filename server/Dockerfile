FROM node:24-alpine AS workspace
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY server/package.json ./server/package.json

FROM workspace AS build-env
RUN pnpm --filter avatares-server install --frozen-lockfile
COPY server ./server
RUN pnpm --filter avatares-server build:ts

FROM workspace AS run-env
RUN pnpm --filter avatares-server install --prod --frozen-lockfile
COPY --from=build-env /app/server/dist ./server/dist
CMD ["./server/node_modules/.bin/fastify", "start", "-l", "info", "server/dist/src/app.js"]
