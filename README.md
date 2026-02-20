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

## Docker

```bash
docker-compose up -d --build
```

## API

- `GET /` - Health check (status, timestamp, service)
- `POST /auth/register` - Register new user (username, email, password)
- `POST /auth/login` - Login (username, password)
- `GET /auth/google` - Start Google OAuth login flow
- `GET /auth/google/callback` - Google OAuth callback
- `POST /auth/refresh` - Rotate refresh token and issue new session cookie
- `POST /auth/logout` - Logout (clears cookie)
- `GET /auth/me` - Get current user (requires auth)
