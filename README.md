<p align="center">
  <img src="./client/public/favicon.svg" alt="Avatares Logo" width="84" />
</p>
<h1 align="center">AVATARES</h1>
<p align="center">Self-hosted avatar management platform.</p>

## Overview

Avatares is a full-stack app for user authentication and avatar hosting.
It includes:

- React Router + Vite frontend
- Fastify + TypeScript API
- PostgreSQL database
- JWT session + refresh token flow
- Local avatar upload/storage (`jpeg`, `png`, `gif`)
- Public avatar endpoint by email hash (`/avatar/:hash`)

## Tech Stack

- Frontend: React 19, React Router 7, Vite, Tailwind CSS
- Backend: Fastify 5, TypeScript, `@fastify/jwt`, `@fastify/oauth2`
- Database: PostgreSQL 18
- Workspace: PNPM workspaces
- Containers: Docker Compose

## Project Structure

```txt
.
├── client/              # Frontend app
├── server/              # Fastify API and DB layer
├── compose.dev.yaml     # Local development stack
├── compose.yaml         # GHCR-based deployment stack
└── .env.example         # Environment variables template
```

## Environment Variables

Copy the template and set your values:

```bash
cp .env.example .env
```

Main variables:

- `DATABASE_USER`, `DATABASE_PASS`
- `DATABASE_NAME`, `DATABASE_HOST`, `DATABASE_PORT`
- `DATABASE_ADMIN_USER`, `DATABASE_ADMIN_PASS` (Docker Postgres init)
- `JWT_SECRET`, `JWT_SESSION_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN`
- `ALLOW_REGISTRATION`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`

## Local Development

```bash
pnpm install
pnpm dev
```

Other scripts:

```bash
pnpm dev:client
pnpm dev:server
pnpm build
pnpm build:client
pnpm build:server
```

## Docker

Development stack:

```bash
docker compose -f compose.dev.yaml up -d --build
```

Production-style stack (images from GHCR):

```bash
export GHCR_OWNER=YOUR_USER_OR_ORG
export IMAGE_TAG=latest
docker compose up -d
```

## Notes

- Avatar files are stored in `uploads/` (or `UPLOAD_DIR` if configured).
- Frontend and API are reverse-proxied by Nginx in containerized setups.

## License

This project is licensed under the Apache License 2.0 (`Apache-2.0`).
