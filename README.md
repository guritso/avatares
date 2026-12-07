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

## Tests

Run `pnpm --filter avatares-client typecheck` and `pnpm --filter avatares-server test` from the project root. To include the avatar integration test, set `AVATARES_TEST_DATABASE_URL` to a PostgreSQL test database initialized with the project schema. The test creates temporary users and uploads.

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

### Upgrading an existing database

Fresh databases enforce one active avatar per account during initialization. For an existing database, run the migration as its owner before starting the updated API. From the project root with the PostgreSQL container running:

```bash
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < server/db/migrations/001_one_current_avatar.sql
```

If an account already has several active avatars, the migration keeps its newest active upload selected. All uploads are retained.

## Notes

- Avatar files are stored in `uploads/` (or `UPLOAD_DIR` if configured).
- After upload the API generates the default 80×80 thumbnail in the background. Other sizes and thumbnails for earlier uploads are generated on first request. They persist under `UPLOAD_DIR/thumbnails/<avatar-id>/` on the uploads volume and are removed with the avatar.
- The public URL accepts `?size=` in pixels (16, 32, 48, 64, 80, 96, 128, 256, or 512). The default is 80. Uploaded images are center-cropped to a square. The authenticated download returns the original file.
- Each input frame can contain up to 48 million pixels. Animated GIF uploads can contain up to 96 million pixels across all frames. GIF thumbnails retain animation unless the combined output frames would exceed 48 million pixels, in which case the thumbnail shows the first frame.
- Public avatar responses require cache revalidation so the same URL reflects a new selection. Previously cached responses from older releases may remain visible until their original 24-hour lifetime expires.
- Frontend and API are reverse-proxied by Nginx in containerized setups.

## License

This project is licensed under the Apache License 2.0 (`Apache-2.0`).
