FROM node:24-alpine as install-env
COPY ./client/package.json pnpm-lock.yaml /app/
WORKDIR /app
RUN corepack enable
RUN pnpm install --filter=avataris-client

FROM node:24-alpine as build-env
COPY --from=install-env /app/node_modules /app/node_modules
COPY ./client /app
WORKDIR /app
RUN corepack enable
RUN pnpm build

FROM nginx:alpine
RUN rm /etc/nginx/conf.d/default.conf
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build-env /app/build/client /usr/share/nginx/html
WORKDIR /usr/share/nginx/html
EXPOSE 80