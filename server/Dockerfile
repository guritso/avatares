FROM node:24-alpine AS install-env
COPY ./server/package.json pnpm-lock.yaml /app/
WORKDIR /app
RUN corepack enable
RUN pnpm install --filter=avatares-server

FROM node:24-alpine AS build-env
COPY --from=install-env /app/node_modules /app/node_modules
COPY ./server /app
WORKDIR /app
RUN corepack enable
RUN pnpm build:ts

FROM node:24-alpine AS run-env
COPY --from=install-env /app/package.json /app/pnpm-lock.yaml /app/
COPY --from=build-env /app/dist /app/dist
WORKDIR /app
RUN corepack enable
RUN pnpm install --filter=avatares-server --prod

CMD ["pnpm", "start"]