FROM node:24-alpine AS workspace
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY client/package.json ./client/package.json

FROM workspace AS build-env
RUN pnpm --filter avatares-client install --frozen-lockfile
COPY client ./client
RUN pnpm --filter avatares-client build

FROM nginx:alpine
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build-env /app/client/build/client /usr/share/nginx/html
EXPOSE 80
