# Deploy with Coolify

This deployment keeps SQLite on the VPS (persistent volume) and leaves Neon
available for future database work. A single Node process serves the built
frontend from `dist/` and handles `/api`, `/v1`, and `/i`, so no separate
nginx reverse proxy or host port 80/443 binding is needed — Coolify's own
proxy routes public traffic to the container.

## 1. Create the application

1. In Coolify, add a **New Resource → Application** and connect the GitHub
   repository `alfianfahrurlukito-dev/tokenation-gate`.
2. Build pack: **Dockerfile** (repository root).
3. Port: **8787**.
4. Persistent storage: add a volume mounted at **`/data`** (SQLite and activity
   logs live there).

## 2. Environment variables

Set these in Coolify. Replace the generated hostname with the domain Coolify
assigned to the application (for example
`tokenation-gate-abc123.203.0.113.10.sslip.io`).

```env
NODE_ENV=production
HOST=0.0.0.0
PORT=8787
DB_PATH=/data/gateway.sqlite
DATA_DIR=/data
ACTIVITY_LOG_DIR=/data/activity-logs

ADMIN_PASSWORD=replace-with-a-long-random-password

SITE_NAME=Tokenation
SITE_URL=https://REPLACE_WITH_COOLIFY_HOST
API_BASE_URL=https://REPLACE_WITH_COOLIFY_HOST/v1
API_ORIGIN=https://REPLACE_WITH_COOLIFY_HOST
CONTACT_EMAIL=support@tokenation.biz.id
CORS_ORIGINS=https://REPLACE_WITH_COOLIFY_HOST
COOKIE_DOMAIN=

# Temporary single-host admin access while tokenation.biz.id is not attached.
# Remove this and use admin.<domain> once the real domain is live.
ADMIN_ALLOWED_HOSTS=REPLACE_WITH_COOLIFY_HOST

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=https://REPLACE_WITH_COOLIFY_HOST/api/user/auth/google/callback
```

Neon values are optional in this release. The application does not read them
yet; keep them only if you plan to migrate later.

```env
DATABASE_URL=postgresql://...neon.tech/neondb?sslmode=require
NEON_AUTH_BASE_URL=https://...neonauth.../neondb/auth
NEON_AUTH_JWKS_URL=https://...neonauth.../neondb/auth/.well-known/jwks.json
```

## 3. Google OAuth

In the Google Cloud console add:

- Authorized JavaScript origin: `https://REPLACE_WITH_COOLIFY_HOST`
- Authorized redirect URI: `https://REPLACE_WITH_COOLIFY_HOST/api/user/auth/google/callback`

Only verified consumer `gmail.com` accounts are accepted by the current code.

## 4. Deploy and verify

1. Deploy the application and wait for the health check to pass.
2. Open `https://REPLACE_WITH_COOLIFY_HOST/` and confirm the Tokenation branding.
3. Open `/admin/login`, sign in with `ADMIN_PASSWORD`, and add the upstream
   APInex key under **Admin → Providers**.
4. Import the catalog under **Admin → Models**, then set retail prices.

## 5. Backups

Back up the `/data` volume, not just the container. For a consistent SQLite
copy, stop the application first or use the SQLite backup API; copying a live
WAL database can produce a corrupt snapshot.

## 6. Moving to `tokenation.biz.id`

When the domain is attached in Coolify:

1. Update `SITE_URL`, `API_BASE_URL`, `API_ORIGIN`, `CORS_ORIGINS`, and
   `GOOGLE_REDIRECT_URI` to the real domain.
2. Remove the temporary `ADMIN_ALLOWED_HOSTS` entry and use
   `admin.tokenation.biz.id` (Coolify can proxy the same application).
3. Add the new redirect URI in Google Cloud and redeploy.
