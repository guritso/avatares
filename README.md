# Avatares

Full-stack project with React (Vite) frontend and Fastify backend.

## Setup

```bash
# copy and define the variables
cp .env.example .env
```

## Development

```bash
pnpm install
pnpm dev          # Run both client and server
pnpm dev:client   # Run only client (Vite)
pnpm dev:server   # Run only server (Fastify)
```

## Build

```bash
pnpm build          # Build both
pnpm build:client   # Build client only
pnpm build:server   # Build server only
```

## Docker Compose

### Dev (current compose)

```bash
docker compose -f compose.dev.yaml up -d --build
```

### Deploy with images published to GitHub Packages (GHCR)

```bash
# optional: define owner/tag
export GHCR_OWNER=YOUR_USER_OR_ORG
export IMAGE_TAG=latest

# if images are private
# echo "$GITHUB_TOKEN" | docker login ghcr.io -u YOUR_USER --password-stdin

docker compose up -d
```

## GitHub Packages (Docker)

The workflow `.github/workflows/docker-publish.yml` publishes:

- `ghcr.io/<owner>/avatares-client`
- `ghcr.io/<owner>/avatares-server`

Triggers:

- `push` on `main`
- tags `v*`
- manual run (`workflow_dispatch`)

## API

- `GET /` - Health check (status, timestamp, service)
- `POST /auth/register` - Register new user (username, email, password)
- `POST /auth/login` - Login (username, password)
- `GET /auth/google` - Start Google OAuth login flow
- `GET /auth/google/callback` - Google OAuth callback
- `POST /auth/refresh` - Rotate refresh token and issue new session cookie
- `POST /auth/logout` - Logout (clears cookie)
- `GET /auth/me` - Get current user (requires auth)
