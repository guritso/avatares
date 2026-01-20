# build stage
FROM node:24-alpine AS builder

WORKDIR /app

COPY client/package.json pnpm-lock.yaml ./client/

WORKDIR /app/client

RUN corepack enable
RUN pnpm install --filter=avataris-client

COPY common ../common
COPY client .

RUN pnpm build

# nginx stage

FROM nginx:alpine AS nginx

COPY --from=builder /app/client/dist /usr/share/nginx/html

RUN rm /etc/nginx/conf.d/default.conf

COPY client/nginx.conf /etc/nginx/conf.d/default.conf

RUN mkdir -p /var/log/nginx /var/tmp/nginx

RUN apk add --no-cache curl

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:3331/ || exit 1

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]