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
- One automatic API key per account for managing avatars
- Account administration and reversible moderation at `/admin`
- A browser-based photo booth with six screen prints, duotone inks and PNG export
- An avatar library with crop controls and URL, HTML or Markdown sharing
- Local avatar upload/storage (`jpeg`, `png`, `gif`)
- Public avatar endpoint by email hash (`/avatar/:hash`)

## Photo booth

Open the home page to try a print or open your own JPG, PNG or WebP up to 5 MB. Zoom in and drag, or focus the preview and use the arrow keys. Choose a square or transparent circle and download a 128, 256 or 512 pixel PNG. Editing and downloading run entirely in your browser.

**Save to library** carries the finished PNG through sign-in for review. Only **Save print** uploads it. The first avatar is public automatically. Later uploads stay private until you select **Set active**. For an animated GIF, use the upload area in **My avatars**.

Your public link works before the first upload. Without an active avatar it displays a geometric pattern generated from the email hash. Publishing another avatar keeps the same link.

If you are integrating with the API, use `POST /api/avatars?publishIfFirst=false` for a private upload, even when the library is empty. Omitting the parameter keeps the default first-upload behavior.

## API keys

Every account gets one key automatically, including accounts created with Google. Sign in and open **Account** from the footer or the account icon in the header. Use **Copy key** to copy it while it stays hidden, or **Show** to read it. **Rotate key** asks for confirmation and immediately invalidates the old key. Update any apps that used it.

Keep the key private. Store it in a secret manager or an environment variable on your server. Use HTTPS outside localhost and send the key in the `Authorization` header. Keep it out of URLs, browser code and source control.

```sh
curl -H "Authorization: Bearer $AVATARES_API_KEY" \
  http://localhost:3332/api/avatars
```

| Request | Access |
| --- | --- |
| `GET /api/avatars` | List your avatars |
| `POST /api/avatars` | Upload a multipart image in the `file` field |
| `GET /api/avatars/:id` | Download one of your originals |
| `PATCH /api/avatars/:id/current` | Make an avatar public |
| `DELETE /api/avatars/:id` | Delete an avatar |

Keys only work on the owner's avatar library. The admin panel, account details and key management require a browser session. Signing out leaves the key active. Suspending an account blocks its key until the account is restored.

The database stores a random seed per account. The API derives the key using a separate signing secret generated on first start at `UPLOAD_DIR/.avatares/api-key.secret`. Back up this private file securely, share the same volume across API instances and keep the uploads directory out of your web server's static files. Losing the file invalidates all existing keys.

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
- `ALLOW_REGISTRATION` (disabled by default)
- `ADMIN_USER_IDS` (optional UUIDs for additional administrators)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`

## Local Development

Use `DATABASE_HOST=postgres` inside Compose and `DATABASE_HOST=localhost` when connecting to the exposed PostgreSQL port from your host.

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

Run the following from the project root with Node.js 24 or newer.

```bash
pnpm --filter avatares-client typecheck
pnpm --filter avatares-client test
pnpm --filter avatares-server test
```

To include the account and avatar integration tests, set `AVATARES_TEST_DATABASE_URL` to a disposable PostgreSQL database initialized with the project schema. Start with an empty database to test concurrent first registrations. These tests create temporary accounts and uploads.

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

The local PostgreSQL service initializes new data volumes from `server/db/init.sql`. The server health check at `/api/ready` verifies that the session tables are usable.

## Admin mode

The first registered account automatically gets **Admin** access at `/admin`. This applies to both password and Google registration. The server identifies the earliest existing account by creation time and breaks ties by UUID. Removing that account directly from the database passes access to the next oldest account.

On a new instance, create your own account before opening registration to others. Set `ALLOW_REGISTRATION=true` for sign-up and restore your preferred setting afterward.

To add another administrator, verify their identity and copy their UUID from the admin account details. Set `ADMIN_USER_IDS` to the additional UUIDs separated by commas and restart the API. Remove a UUID and restart the API to revoke that extra grant. The first account keeps its access independently of this setting.

Admins can search accounts by username or email and see public avatars, sign-in dates, counts and upload sizes. Storage excludes thumbnails. Admins cannot access other users’ private images or moderate other admin accounts. The API logs the actor, target and action for successful moderation.

- **Unpublish avatar** clears the selected image without deleting it. The owner can publish it again.
- **Sign out everywhere** revokes the account’s current sessions. The owner can log in again.
- **Suspend account** also prevents login and hides the public avatar. **Restore account** allows new logins and reveals any still-selected avatar.

Each browser has its own session. Logging out ends that session, and **Sign out everywhere** ends all sessions for the selected account. Use HTTPS outside localhost. Session cookies are marked Secure.

## Notes

- Avatar files are stored in `uploads/` (or `UPLOAD_DIR` if configured).
- After upload the API generates the default 80×80 thumbnail in the background. Other sizes and thumbnails for earlier uploads are generated on first request. They persist under `UPLOAD_DIR/thumbnails/<avatar-id>/` on the uploads volume and are removed with the avatar.
- The public URL accepts `?size=` in pixels (16, 32, 48, 64, 80, 96, 128, 256, or 512). The default is 80. Uploaded images are center-cropped to a square. The authenticated download returns the original file.
- Each input frame can contain up to 48 million pixels. Animated GIF uploads can contain up to 96 million pixels across all frames. GIF thumbnails retain animation unless the combined output frames would exceed 48 million pixels, in which case the thumbnail shows the first frame.
- Public avatar responses require cache revalidation so the same URL reflects a new selection. Previously cached responses from older releases may remain visible until their original 24-hour lifetime expires.
- Frontend and API are reverse-proxied by Nginx in containerized setups.

## License

This project is licensed under the Apache License 2.0 (`Apache-2.0`).
