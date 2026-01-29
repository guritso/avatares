# Avataris

Full-stack project with React (Vite) frontend and Fastify backend.

## Environment Variables

### Required

| Variable | Description |
|----------|-------------|
| `DATABASE_USER` | PostgreSQL app user |
| `DATABASE_PASS` | PostgreSQL app password |

### Optional

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_NAME` | `postgres` | Database name |
| `DATABASE_HOST` | `localhost` | Database host |
| `DATABASE_PORT` | `5432` | Database port |
| `JWT_SECRET` | random | Secret for JWT signing |
| `JWT_SESSION_EXPIRES_IN` | `7d` | JWT expiration time |
| `ALLOW_REGISTRATION` | `false` | Enable user registration |

### Docker only

| Variable | Description |
|----------|-------------|
| `DATABASE_ADMIN_USER` | PostgreSQL admin user |
| `DATABASE_ADMIN_PASS` | PostgreSQL admin password |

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
- `POST /auth/logout` - Logout (clears cookie)
- `GET /auth/me` - Get current user (requires auth)
