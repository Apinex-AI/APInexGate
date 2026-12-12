# Production deployment: Linux VPS, Caddy, and systemd

This is a **recommended, source-reviewed deployment recipe**, not a record of a tested production deployment. No Linux installation, build, service startup, HTTPS issuance, backup/restore, or live API request was run while writing it. Adapt and validate it on your VPS before admitting traffic.

Examples target a Debian/Ubuntu-style Linux VPS with systemd (for example, Ubuntu 24.04 or Debian 12), a local persistent filesystem, and direct Internet access to Caddy. Other distributions require different installation commands. Every `example.com`, `REPLACE_*`, sample key, and `deploy` account below is a placeholder; replace it before use. No example contains a real secret.

## 1. Architecture and prerequisites

```text
Internet HTTPS :443
        |
      Caddy (HTTP :80 for redirects / certificate validation)
        |-- example.com                  -> same built frontend
        |-- admin.example.com            -> same built frontend, /admin/login
        |-- /api, /api/*, /v1, /v1/*,
        |   /i, /i/* on either hostname   -> 127.0.0.1:8787, paths unchanged
        |
      systemd -> Node -> /var/lib/tokenation/gateway.sqlite (+ WAL/SHM)
```

- Point both hostnames' DNS A records at the VPS. Only publish AAAA records if IPv6 routing/firewall access actually works. Both names must be under a domain you control for shared customer cookies.
- Permit TCP 80 and 443 at both the VPS firewall and provider firewall. UDP 443 is optional for HTTP/3. Restrict SSH to your administrative access where possible; preserve working SSH before changing firewall rules.
- **Do not expose port 8787.** Bind Node to `127.0.0.1`, and do not publish it through a container port, tunnel, or another ingress.
- Use the latest security-patched **Node.js 22.x** available when you install. This means the maintained 22.x line, not the latest Node major and not 22.0.0. The lockfile includes requirements of at least 22.12/22.13 in build dependencies; using a current 22.x patch avoids those early-version incompatibilities.
- Use local SSD-backed persistent storage for SQLite, not an ephemeral release directory or a network-mounted database. Budget space for the database, growing WAL, activity logs, builds, and multiple backups. There is no capacity/load guarantee implied by this guide.
- Run one application process against this database. Do not add cluster workers or replicas as a deployment shortcut.

Suggested filesystem layout:

| Path | Purpose / access |
| --- | --- |
| `/home/deploy/Tokenation` | Reviewed source checkout/build workspace; existing non-root deployment account |
| `/srv/tokenation/app` | Compiled backend, production dependencies, package metadata; root-owned, read-only to the application |
| `/srv/tokenation/www/dist` | **Only** the contents of Vite `dist/`; readable by Caddy |
| `/etc/tokenation/tokenation.env` | Runtime configuration/secrets; `root:root`, mode `0600` |
| `/var/lib/tokenation` | Persistent SQLite and activity logs; `tokenation:tokenation`, mode `0700` |
| `/var/backups/tokenation` | Root-only backup snapshots; mode `0700`; also replicate encrypted off-host |

Never set the Caddy document root to the source checkout, `/srv/tokenation/app`, `/etc/tokenation`, or `/var/lib/tokenation`.

## 2. Install the runtime and Caddy

Run installation commands as a sudo-capable operator. These download packages/scripts from third parties; follow your organization’s package-source and signature-review policy. They were not executed for this documentation change.

```sh
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg debian-keyring debian-archive-keyring apt-transport-https build-essential python3 sqlite3 rsync
```

One concrete Node 22 option is NodeSource's 22.x APT repository. Download and inspect the repository setup script rather than piping a remote script straight into a root shell:

```sh
curl --fail --show-error --location https://deb.nodesource.com/setup_22.x --output /tmp/nodesource-22.sh
less /tmp/nodesource-22.sh
# Run only after reviewing/approving the repository setup script.
sudo bash /tmp/nodesource-22.sh
sudo apt-get install -y nodejs
/usr/bin/node --version
/usr/bin/npm --version
```

Verify that `/usr/bin/node` is a current `v22.x` release. The unit below deliberately uses this absolute path; an interactive-shell `nvm` installation is not a systemd runtime configuration. Native `better-sqlite3` installation may require the compiler toolchain when no matching prebuilt binary is available.

Install Caddy from its official stable APT repository:

```sh
curl --fail --show-error --location https://dl.cloudsmith.io/public/caddy/stable/gpg.key --output /tmp/caddy-stable.key
sudo gpg --dearmor --output /usr/share/keyrings/caddy-stable-archive-keyring.gpg /tmp/caddy-stable.key
curl --fail --show-error --location https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt --output /tmp/caddy-stable.list
# Inspect the downloaded key/repository against Caddy's installation instructions.
sudo install -m 0644 /tmp/caddy-stable.list /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update
sudo apt-get install -y caddy
caddy version
```

These are first-install commands; do not overwrite existing repository configuration blindly on an already managed machine. Use a current stable Caddy 2 release, preserve its persistent certificate storage (normally `/var/lib/caddy` with the packaged service), and keep the OS, Node 22, and Caddy patched.

Create the service identity and directories if they do not already exist:

```sh
sudo useradd --system --user-group --home-dir /var/lib/tokenation --no-create-home --shell /usr/sbin/nologin tokenation
sudo install -d -o root -g root -m 0755 /srv/tokenation/app /srv/tokenation/www/dist
sudo install -d -o root -g root -m 0700 /etc/tokenation /var/backups/tokenation
sudo install -d -o tokenation -g tokenation -m 0700 /var/lib/tokenation
```

## 3. Configure production and authentication

Create `/etc/tokenation/tokenation.env` with `sudoedit`, using the example below. Do not paste real credentials into shared terminal transcripts, source control, frontend assets, or documentation. Use simple `NAME=value` assignments, not shell `export` statements or command substitutions. The example password is a publicly known placeholder that **would authenticate if left unchanged**; replace it with a unique randomly generated password before starting the service.

```dotenv
NODE_ENV=production
HOST=127.0.0.1
PORT=8787

SITE_NAME=REPLACE_WITH_PUBLIC_BRAND_NAME
SITE_URL=https://example.com
ADMIN_ALLOWED_HOSTS=admin.example.com
CORS_ORIGINS=https://example.com,https://admin.example.com
COOKIE_DOMAIN=.example.com

API_BASE_URL=https://example.com/v1
API_ORIGIN=https://example.com
CONTACT_EMAIL=REPLACE_WITH_YOUR_SUPPORT_EMAIL

DB_PATH=/var/lib/tokenation/gateway.sqlite
DATA_DIR=/var/lib/tokenation
ACTIVITY_LOG_DIR=/var/lib/tokenation/activity-logs

ADMIN_PASSWORD=REPLACE_WITH_A_UNIQUE_RANDOM_ADMIN_PASSWORD

# Required for customer Google sign-in; leave both blank only if intentionally disabled.
GOOGLE_CLIENT_ID=REPLACE_WITH_GOOGLE_WEB_CLIENT_ID
GOOGLE_CLIENT_SECRET=REPLACE_WITH_GOOGLE_WEB_CLIENT_SECRET
GOOGLE_REDIRECT_URI=https://example.com/api/user/auth/google/callback
```

```sh
sudo chown root:root /etc/tokenation/tokenation.env
sudo chmod 0600 /etc/tokenation/tokenation.env
```

systemd reads this root-only file and passes its values to Node. `dotenv/config` is imported at startup, but this layout does not require a second `.env` in the application directory. Avoid competing `.env`/unit/environment definitions. The committed `.env.example` is a public template; keep your populated environment files private.

### Admin hostname and cookies

- Open `https://admin.example.com/admin/login`; `/` remains the storefront landing route even on the admin hostname. Both names serve the **same** `dist/` and talk to the same backend.
- `ADMIN_ALLOWED_HOSTS` takes comma-separated **hostnames**, not URLs or paths. The backend also derives `admin.<SITE_URL hostname>` and `dev-admin.<SITE_URL hostname>` as allowed names. It is an additive list, not an exclusive allowlist. Caddy below exposes only the two intended names; do not create wildcard ingress or route the derived development hostname to production.
- The frontend recognizes the `admin.`/`dev-admin.` prefixes and `/admin` paths. Runtime `ADMIN_ALLOWED_HOSTS` is not injected into a browser environment. Prefer the shown `admin.` hostname; a different hostname must be separately checked with `/admin/login` and the backend allowlist.
- In production, admin API routes reject storefront hosts and localhost/loopback hosts. Preserve the public `Host` at the proxy; replacing it with `127.0.0.1:8787` breaks admin access. Loading an `/admin` UI route on the storefront is **not** proof of API authorization: the backend host check is the enforcement boundary.
- `NODE_ENV=production` makes session cookies `Secure`, `HttpOnly`, and `SameSite=Lax`. Use HTTPS, not an HTTP browser session to the loopback backend.
- `COOKIE_DOMAIN=.example.com` shares **customer `user_session` and OAuth `oauth_state` cookies** between storefront and admin. It is needed when customer sign-in starts on admin but the canonical callback lands on the storefront. The default is derived from `SITE_URL`, but an explicit value makes the intended scope clear. Use the narrowest common parent you own; do not host untrusted tenants on its subdomains.
- **`admin_session` remains host-only**, even with `COOKIE_DOMAIN` set. Do not widen admin cookies with a reverse-proxy cookie rewrite.
- Admin login accepts the password only; the seeded account's internal email is `admin@localhost`, not a configurable login email. Startup seeds it from `ADMIN_PASSWORD`. Changing the password and restarting updates its hash and revokes its sessions. Leaving `ADMIN_PASSWORD` unset is not a safe revocation mechanism for a database that already contains an admin account.

### Google configuration

Create a Google OAuth **Web application** client with your actual values:

- Authorized JavaScript origins: `https://example.com` and `https://admin.example.com`.
- Authorized redirect URI: exactly `https://example.com/api/user/auth/google/callback` (no trailing slash). Keep it identical to `GOOGLE_REDIRECT_URI`.
- Configure the consent screen, authorized domain, publishing status, and any test-user restrictions for your audience.

`SITE_URL` is the canonical public origin for OAuth redirects, not the admin origin. Customer email/password registration/login is retired in the current routes; Google is the supported customer login, and the server currently permits only verified consumer `gmail.com` accounts, not Workspace/custom-domain accounts. If you do not configure Google, the storefront can load but customer onboarding is not complete. Do not run OAuth/token exchanges merely as an unattended deployment smoke test.

### CORS and optional configuration

`CORS_ORIGINS` must contain **both HTTPS origins**, comma-separated and without trailing slashes. `/api/*` uses credentialed trusted-origin CORS; `/v1/*` intentionally allows arbitrary origins without credentials for bearer-key clients. CORS is not authentication or a replacement for the admin-host check.

Do not enable `DEV_ADMIN_ACCESS_TOKEN` or `ALLOW_INTERNAL_UPSTREAM=true` in production. Leave `SQLITE_INTEGRITY_CHECK` unset for normal startup: enabling it scans the database before the server listens and can substantially delay readiness. Validate backups offline instead.

Provider keys/models and other operational settings are managed through the admin console and persist in SQLite. This checkout uses APInex-specific upstream URLs in `server/providerKeys.ts`; `SITE_URL` changes public branding/callbacks, not the upstream provider endpoint. A new deployment still needs valid provider credentials and business configuration before generation is usable. Do not invent environment variable names for unsupported integrations.

If outbound proxy credentials are needed, set `PROXY_FILE=/etc/tokenation/proxy.txt` and make only that file readable by the application group (`root:tokenation`, `0640`, with directory traversal permitted for that group). Keep it inaccessible to Caddy and include it in encrypted configuration backups. The default proxy path and optional `providers.json` import are relative to the process working directory; this recipe intentionally does not copy either into the release.

Startup enables existing background jobs, including provider balance synchronization after approximately 15 seconds and then every five minutes. With configured/restored credentials these jobs may contact external services; activity-log handling and subscription/payment features also require a separate privacy/network review. The smoke requests below do not generate model output, but starting the application is not a promise of zero background network activity.

## 4. Install dependencies and build

Transfer a reviewed source revision and its committed `package-lock.json` to the build workspace (the example assumes an existing `deploy` account). Build as that non-root deployment account, **not** as the runtime `tokenation` user and not as root.

Create a build-workspace `.env.production` containing only public branding metadata:

```dotenv
SITE_NAME=REPLACE_WITH_PUBLIC_BRAND_NAME
SITE_URL=https://example.com
```

Do not put server/provider/Google secrets in it. `vite.config.ts` uses these values to replace HTML branding; only deliberately public values belong in client build inputs. Never prefix a secret with `VITE_`, since Vite exposes such variables to the browser.

Run in `/home/deploy/Tokenation`:

```sh
cd /home/deploy/Tokenation
node --version
npm ci --include=dev
npm run lint
npm run build
# Build outputs expected by this checkout:
test -f dist/index.html
test -f dist-server/index.js
test -f dist-server/server/index.js
npm prune --omit=dev
```

`npm ci` installs from the lockfile. Build tools are dev dependencies, so do **not** omit dev dependencies before building. `npm run build` runs frontend type checking, server compilation, and Vite. `npm start` runs `node dist-server/index.js`; the root entry imports `dist-server/server/index.js`. `npm start` does **not** serve the frontend. Neither `npm run dev` nor `npm run preview` is the production web server.

Validate `npm run test` in a separate test environment, with temporary test state and no production environment or credentials. Do not source production configuration into tests. This checkout does not currently contain a `test:invariants`/`check:prod` package script or a prerender deployment script; do not assume tools from another APInex checkout are present. If they are introduced later, include the applicable project guards before deployment.

Publish only the built artifacts and runtime dependencies:

```sh
sudo rsync -a --delete dist-server/ /srv/tokenation/app/dist-server/
sudo rsync -a --delete node_modules/ /srv/tokenation/app/node_modules/
sudo install -o root -g root -m 0644 package.json package-lock.json /srv/tokenation/app/
sudo rsync -a --delete dist/ /srv/tokenation/www/dist/
sudo chown -R root:root /srv/tokenation/app /srv/tokenation/www
sudo chmod -R u=rwX,go=rX /srv/tokenation/app /srv/tokenation/www
```

Install native dependencies on the target Linux architecture/Node version, or an identical Linux build environment; do not copy macOS `node_modules` to Linux. Review `dist/` for accidentally included secrets, database files, dotfiles, private `public/` assets, or symlinks before publishing. Caddy's private-path denial is additional defense, not a substitute for a clean artifact.

For first installation these paths are empty. **Do not rsync over a running release during upgrades**; see the maintenance procedure below. No publish command should delete or replace `/var/lib/tokenation` or `/etc/tokenation`.

## 5. Run Node with systemd

Create `/etc/systemd/system/tokenation.service`:

```ini
[Unit]
Description=Tokenation API gateway
Wants=network-online.target
After=network-online.target
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
Type=simple
User=tokenation
Group=tokenation
WorkingDirectory=/srv/tokenation/app
EnvironmentFile=/etc/tokenation/tokenation.env
ExecStart=/usr/bin/node /srv/tokenation/app/dist-server/index.js
Restart=on-failure
RestartSec=5
TimeoutStopSec=60
UMask=0077
StateDirectory=tokenation
StateDirectoryMode=0700
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/tokenation
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
```

The application can write only persistent state (and its private temporary directory), not its release or secret files. SQLite needs write permission on the **directory** for WAL/SHM files as well as on the database. Do not add JIT-incompatible hardening such as `MemoryDenyWriteExecute` without testing Node/native modules.

```sh
sudo systemd-analyze verify /etc/systemd/system/tokenation.service
sudo systemctl daemon-reload
sudo systemctl enable --now tokenation.service
sudo systemctl status tokenation.service --no-pager
sudo journalctl -u tokenation.service -n 100 --no-pager
sudo ss -ltnp
curl --fail --show-error --silent --max-time 10 http://127.0.0.1:8787/api/health
```

Confirm the listener is **127.0.0.1:8787**, not `0.0.0.0:8787` or `[::]:8787`. Startup opens/migrates the persistent database and seeds the admin/catalog automatically; do not run a separate seed command against a live production database. A `Type=simple` active state alone does not establish API readiness; check `/api/health`.

## 6. Caddy: automatic HTTPS, host-safe proxy, and frontend

Create `/etc/caddy/Caddyfile`, substituting your two actual hostnames and certificate contact email:

```caddyfile
{
    email REPLACE_WITH_CERTIFICATE_CONTACT_EMAIL
}

example.com, admin.example.com {
    root * /srv/tokenation/www/dist

    route {
        # Deny dotfiles before SPA fallback or any backend routing.
        @dotfiles path_regexp dotfiles (^|/)\.
        respond @dotfiles 404

        # These must never be public, even if accidentally added to an artifact.
        @private path /package.json /package-lock.json /tsconfig* /providers.json /proxy.txt /server /server/* /shared /shared/* /src /src/* /dist-server /dist-server/* /node_modules /node_modules/* /data /data/* /backups /backups/* *.sqlite *.sqlite-wal *.sqlite-shm *.sqlite-journal
        respond @private 404

        # Match bare prefixes too: /i?tool=... is an actual installer route.
        @backend path /api /api/* /v1 /v1/* /i /i/*
        handle @backend {
            reverse_proxy 127.0.0.1:8787 {
                # Preserve the authoritative host; replace client proxy metadata.
                header_up Host {http.request.host}
                header_up X-Forwarded-Host {http.request.host}
                header_up X-Forwarded-Proto {http.request.scheme}
                header_up X-Forwarded-For {http.request.remote.host}
                header_up X-Real-IP {http.request.remote.host}
                header_up -CF-Connecting-IP
                header_up -Forwarded
                header_up -True-Client-IP

                # Forward SSE chunks immediately, without response buffering.
                flush_interval -1
            }
        }

        handle {
            # Compression applies only to static responses, never gateway SSE.
            encode zstd gzip
            header {
                X-Content-Type-Options nosniff
                X-Frame-Options DENY
                Referrer-Policy strict-origin-when-cross-origin
                Permissions-Policy "camera=(), microphone=(), geolocation=()"
                Cross-Origin-Opener-Policy same-origin
                Cross-Origin-Resource-Policy same-origin
                Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob:; connect-src 'self' https: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self';"
                Strict-Transport-Security "max-age=31536000; includeSubDomains"
                Cache-Control no-cache
            }
            try_files {path} /index.html
            file_server
        }
    }
}
```

Why these details matter:

- `handle`, **not `handle_path`**, keeps `/api`, `/v1`, and `/i` prefixes and query strings intact. API errors/unknown API paths remain backend responses, never SPA HTML. The exact `/i` endpoint returns installer text; `/i/*` is also forwarded even though not every suffix is a registered route.
- `server/index.ts` sets Fastify `trustProxy: true`. `server/rateLimit.ts` checks `CF-Connecting-IP`, then `X-Real-IP`, then the **first comma-separated value** in `X-Forwarded-For`, before falling back to Fastify/socket IPs. Removing a client-supplied CF header and overwriting the other IP headers is essential; merely appending to an incoming forwarded list permits spoofed rate-limit identities.
- The admin-host helper prefers `Host`, while Fastify can consume forwarded host/protocol data. Overwrite all relevant headers consistently. Never forward a client-provided admin `X-Forwarded-Host` unchanged.
- This recipe assumes **Caddy is the Internet-facing edge**. `{http.request.remote.host}` is the connecting client in that topology. With Cloudflare, another load balancer, or a CDN in front, it becomes the proxy address. Do not switch to trusting arbitrary forwarded headers: separately configure Caddy's trusted proxy CIDRs/strict parsing for your Caddy version, restrict origin access to that proxy, and consistently use its validated client IP. The shown direct-edge recipe is not a CDN configuration.
- No response buffering, gateway compression, cache, or short proxy read timeout is added. `flush_interval -1` provides immediate forwarding for SSE; any additional CDN/proxy must also avoid buffering/caching and allow the required stream duration. A deployment health check does not validate streaming.
- Backend security headers come from `server/securityHeaders.ts`; Caddy must add frontend headers because static requests do not reach Node. The static policy above mirrors that baseline rather than arbitrarily tightening it. Check Google sign-in and media behavior before changing CSP/COOP. HSTS with `includeSubDomains` requires HTTPS on every affected subdomain; the backend already emits it in production. Use a domain subtree entirely under your control and do not enable HSTS preload without a separate review.
- Caddy automatically obtains/renews certificates and redirects HTTP to HTTPS for the named sites. No wildcard/catch-all site is defined. Automatic certificate validation still needs correct public DNS, reachable challenge ports, compatible CAA records, and outbound ACME access.

Validate and activate:

```sh
sudo caddy fmt --overwrite /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl enable --now caddy.service
sudo systemctl reload caddy.service
sudo systemctl status caddy.service --no-pager
sudo journalctl -u caddy.service -n 100 --no-pager
```

## 7. Smoke checks and the first API request (no generation)

Run these on your deployment only after DNS, TLS, services, and actual placeholders have been configured. These commands were **not run** for this guide. Do not use `curl -k` to hide certificate failures.

```sh
# HTTPS frontend and deep-link SPA fallback on both hostnames: expect 200 HTML.
curl --silent --show-error --head https://example.com/
curl --silent --show-error --head https://example.com/models
curl --silent --show-error --head https://admin.example.com/admin/login

# HTTP redirects to HTTPS; both API origins return a health JSON with ok=true.
curl --silent --show-error --head http://example.com/
curl --fail --silent --show-error --max-time 10 https://example.com/api/health
curl --fail --silent --show-error --max-time 10 https://admin.example.com/api/health

# Private paths must return 404, not the SPA document.
curl --silent --show-error --output /dev/null --write-out '%{http_code}\n' https://example.com/.env
curl --silent --show-error --output /dev/null --write-out '%{http_code}\n' https://example.com/.git/config
curl --silent --show-error --output /dev/null --write-out '%{http_code}\n' https://example.com/data/gateway.sqlite

# Admin API on the storefront must return 404, even with spoofed proxy headers.
curl --silent --show-error --include https://example.com/api/auth/login \
  --header 'Content-Type: application/json' \
  --header 'X-Forwarded-Host: admin.example.com' \
  --header 'X-Forwarded-For: 192.0.2.123' \
  --header 'X-Real-IP: 192.0.2.123' \
  --header 'CF-Connecting-IP: 192.0.2.123' \
  --data '{}'

# Same empty login on admin should reach the handler: expect 400 Password is required.
curl --silent --show-error --include https://admin.example.com/api/auth/login \
  --header 'Content-Type: application/json' --data '{}'

# Credentialed API CORS: inspect Allow-Origin (exact origin) and Allow-Credentials.
curl --silent --show-error --include --request OPTIONS https://example.com/api/user/keys \
  --header 'Origin: https://example.com' \
  --header 'Access-Control-Request-Method: GET'
curl --silent --show-error --include --request OPTIONS https://admin.example.com/api/user/keys \
  --header 'Origin: https://admin.example.com' \
  --header 'Access-Control-Request-Method: GET'

# Installer routing check: expect text/plain, not HTML. Download only; do not execute.
curl --fail --silent --show-error --dump-header - \
  --output /tmp/tokenation-installer-smoke.txt 'https://example.com/i?tool=cursor&os=linux'
```

Also inspect authenticated browser cookies after a deliberate manual login: customer/OAuth cookies should have the shared domain; `admin_session` must not have a Domain attribute; session cookies must be Secure/HttpOnly. Check externally that port 8787 is unreachable. A host-spoof smoke check is not a complete security audit or proof of rate-limit client-IP correctness; inspect trusted ingress observations on your actual topology.

For the first authenticated gateway request, create a customer key in the UI (`/keys`) using your own verified account. Copy it at creation time and store it securely: API key listings do not return the original secret later. Use a **customer key issued by your gateway**, not `ADMIN_PASSWORD`, a session cookie, or an upstream APInex provider key.

The literal environment assignments below are an example only. Replace the sample key locally; it will not authenticate. Environment variables are not a secret vault, and pasting a real assignment can expose it in shell history/process inspection. Prefer your usual secure local credential-loading method and do not save the command with a real key.

```sh
env APINEX_BASE_URL='https://example.com/v1' \
    TOKENATION_API_KEY='sk-REPLACE_WITH_A_REAL_CUSTOMER_KEY' \
    sh -c 'exec curl --fail-with-body --silent --show-error --max-time 15 \
      --header "Authorization: Bearer $TOKENATION_API_KEY" \
      "$APINEX_BASE_URL/models"'
```

Expected response: a JSON object with `object: "list"` and model entries under `data`. `/v1/models` authenticates/rate-limits and reads the local catalog; it does **not** submit a paid generation request. A 401 requires checking the customer key, not supplying an admin password. This check establishes neither provider readiness nor model quality.

**Do not use chat/completions, responses, images, audio, or any generated-text request as an automatic smoke test.** Test real generation/SSE only with explicit authorization and an agreed spending limit. When authorized, observe chunk arrival through every proxy using an unbuffered client; that streaming validation is outside this no-generation recipe.

## 8. SQLite online backups and offline restore

SQLite runs in WAL mode. **Never copy, rsync, tar, or overwrite the live `gateway.sqlite` file as a database backup.** A raw copy can omit committed WAL data or capture an inconsistent state; copying live WAL/SHM files alongside it is not a substitute for an online backup. Do not add a checkpoint loop or heavy live integrity scan as a backup workaround.

Use the SQLite CLI's online backup API (`.backup`) to produce a consistent standalone snapshot. Backups contain user data, credential hashes, sessions, provider secrets/settings, and financial records. Keep them root-only, encrypt off-host copies, monitor backup failures and free disk space, define retention/recovery objectives, and rehearse restoring to an isolated instance without production egress/credentials.

### Scheduled backup example

Create `/usr/local/sbin/tokenation-backup` as `root:root`, mode `0750`:

```sh
#!/bin/sh
set -eu
umask 077

base=/var/backups/tokenation
stamp=$(date -u +%Y%m%dT%H%M%SZ)
work="$base/$stamp.partial"
finished="$base/$stamp"
# mkdir fails on collision; never reuse/overwrite a snapshot directory.
mkdir "$work"
trap 'rm -rf -- "$work"' EXIT
trap 'exit 1' HUP INT TERM

test -f /var/lib/tokenation/gateway.sqlite
sqlite3 -readonly /var/lib/tokenation/gateway.sqlite \
  '.timeout 10000' ".backup '$work/gateway.sqlite'"

# Check the snapshot, not the live production database.
check=$(sqlite3 -readonly "$work/gateway.sqlite" 'PRAGMA quick_check;')
if [ "$check" != ok ]; then
    printf '%s\n' "Backup validation failed: $check" >&2
    exit 1
fi

install -m 0600 /etc/tokenation/tokenation.env "$work/tokenation.env"
install -m 0600 /etc/caddy/Caddyfile "$work/Caddyfile"
install -m 0600 /etc/systemd/system/tokenation.service "$work/tokenation.service"
if [ -f /etc/tokenation/proxy.txt ]; then
    install -m 0600 /etc/tokenation/proxy.txt "$work/proxy.txt"
fi
sha256sum /srv/tokenation/app/package-lock.json > "$work/package-lock.sha256"
# Record the deployed source revision in your release inventory as well.
mv "$work" "$finished"
trap - EXIT HUP INT TERM
printf '%s\n' "Completed backup: $finished"
```

The timestamp substitutions here are ordinary shell syntax inside the **example script**. This is a file to install on the VPS, not a request to execute a production backup while editing documentation.

Create `/etc/systemd/system/tokenation-backup.service`:

```ini
[Unit]
Description=APInex SQLite online backup

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/tokenation-backup
User=root
UMask=0077
Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=7
TimeoutStartSec=30min
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=full
```

Create `/etc/systemd/system/tokenation-backup.timer`:

```ini
[Unit]
Description=Daily APInex backup

[Timer]
OnCalendar=*-*-* 03:15:00 UTC
RandomizedDelaySec=15min
Persistent=true
Unit=tokenation-backup.service

[Install]
WantedBy=timers.target
```

```sh
sudo systemd-analyze verify /etc/systemd/system/tokenation-backup.service /etc/systemd/system/tokenation-backup.timer
sudo systemctl daemon-reload
# First deliberate online backup; wait for completion and inspect its log.
sudo systemctl start tokenation-backup.service
sudo journalctl -u tokenation-backup.service -n 50 --no-pager
sudo systemctl enable --now tokenation-backup.timer
sudo systemctl list-timers tokenation-backup.timer --no-pager
```

The completed snapshot appears only after `.backup` and the offline check succeed. Size the timeout/disk space for your database; large backups still consume I/O and may need scheduling outside busy hours. Do not treat failed/`.partial` snapshots as restore candidates. Do not delete the last known-good snapshot until another completed backup exists off-host.

This example backs up the main database and configuration, **not** a transactionally coordinated copy of activity logs or every future auxiliary database. For required log retention, preserve `/var/lib/tokenation/activity-logs` separately; capture mutable files during a maintenance stop if exact consistency is required. Inventory additional SQLite files when upgrading and use `.backup` for each live database. Preserve source revision/build artifacts separately; a lockfile hash alone is not a complete release archive. Back up private configuration and any separately managed integration credentials according to your secret-storage policy.

### Restore only with the application stopped

Use a **completed** snapshot and a compatible reviewed application revision. Restoring an old database under an arbitrary new schema can trigger migrations; restoring data is not an automatic safe code rollback. Disable production egress when rehearsing so restored sessions/provider credentials/background jobs cannot contact production services.

Example paths below contain `REPLACE_SNAPSHOT` and `REPLACE_TIMESTAMP`; replace them with an existing completed snapshot and a new unique quarantine timestamp:

```sh
# Verify the chosen standalone snapshot offline; expect exactly "ok".
sudo sqlite3 -readonly /var/backups/tokenation/REPLACE_SNAPSHOT/gateway.sqlite 'PRAGMA quick_check;'

# Prevent concurrent backups, then stop Node. Caddy can remain up and return 502
# for APIs during maintenance; publish a maintenance response if appropriate.
sudo systemctl stop tokenation-backup.timer tokenation-backup.service
sudo systemctl stop tokenation.service
sudo systemctl is-active tokenation.service
# Expect inactive (nonzero exit status). Confirm no application/worker process
# still holds this database, including any manually started seed/test/server.

# Preserve the old state directory, including DB, WAL, SHM, and activity logs.
# Do not mix its WAL/SHM with the restored standalone database.
sudo mv /var/lib/tokenation /var/lib/tokenation.before-restore-REPLACE_TIMESTAMP
sudo install -d -o tokenation -g tokenation -m 0700 /var/lib/tokenation
sudo install -o tokenation -g tokenation -m 0600 \
  /var/backups/tokenation/REPLACE_SNAPSHOT/gateway.sqlite /var/lib/tokenation/gateway.sqlite
```

Keep the quarantined directory private (`0700`) until the restore is accepted. Recover historical activity logs separately from it or a log archive if required; the fresh state directory will otherwise start new logs. **Never restore old `-wal`/`-shm` files onto a `.backup` snapshot.**

Review the saved configuration before restoring it. Keep current DNS/origins, valid secrets, and the intended admin password unless you deliberately need the old values. If restoring the saved environment, install it as `root:root`, `0600` at `/etc/tokenation/tokenation.env`; do not copy it into the web root. Review Caddy/systemd settings rather than blindly replacing them. Remember that startup reconciles the admin password with the environment, and restored customer/admin sessions may become valid again; handle incident-related session/key revocation through the supported administrative workflow.

```sh
sudo systemctl start tokenation.service
sudo systemctl status tokenation.service --no-pager
sudo journalctl -u tokenation.service -n 100 --no-pager
curl --fail --show-error --silent --max-time 10 http://127.0.0.1:8787/api/health
# Repeat the external HTTPS/admin-host/no-generation smoke checks.
# Re-enable backups only after accepting the restore.
sudo systemctl start tokenation-backup.timer
```

## 9. Upgrades, monitoring, and limits

1. Review the target revision, dependencies, migrations, and existing project guards. Build/test in a separate non-production workspace using `npm ci`; keep the previous complete release.
2. Take and verify a `.backup` snapshot and configuration backup before the change. Choose a maintenance window: stopping/restarting Node interrupts in-flight requests/SSE; this recipe does not promise graceful draining or zero downtime.
3. Stop `tokenation.service` and pause/wait for backups before changing release files. Publish the compiled backend, compatible Linux dependencies, and frontend together using the artifact commands in section 4. Do not alter persistent state or runtime secrets as part of `rsync --delete`.
4. Validate changed Caddy/unit files, reload systemd if necessary, restart the application, and run the no-generation checks. If rollback is required, restore a compatible code/database pair with Node stopped; do not assume migrations are reversible.
5. Monitor readiness (`/api/health`), errors, restart loops, latency, disk/WAL/log growth, backup success and off-host replication, certificate renewal, and resource usage. Health success does not prove the upstream provider is usable.

Use `journalctl -u tokenation.service` and `journalctl -u caddy.service` for initial diagnosis; apply journal retention limits appropriate to the VPS. Logs/URLs may contain sensitive information—control access and retention rather than uploading them indiscriminately. A 502 usually means Node is not listening/ready or has failed startup; inspect permissions, runtime/version, the unit, and migration logs before restarting repeatedly. Do not run a heavy database scan on the live API thread to diagnose it.

This is a single-VPS deployment, not high availability. Automated generation tests, CDN trust configuration, payment/integration provisioning, performance/load testing, disaster-recovery timing, and a full security audit are deliberately outside the recipe. Validate these operational requirements separately; no production readiness claim follows from documentation alone.
