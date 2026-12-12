# Tokenation

**Self-hosted AI API storefront with customer wallets, subscriptions, vouchers, and an admin panel — powered by [APInex](https://apinex.bond).**

Tokenation is a self-hosted, MIT-licensed AI API storefront built on the open-source APInex gateway for operators who want to offer AI API access under their own brand. It combines a multi-protocol proxy with a customer dashboard and usage accounting, so you do not have to build the storefront and billing ledger from scratch.

[Local setup](#local-setup) · [Production deployment](./docs/DEPLOYMENT.md) · [Support](./SUPPORT.md) · [Security](./SECURITY.md)

| Included in Gateway | Configure or provide separately |
| --- | --- |
| API proxy, customer API keys, USD wallets, token subscriptions and daily allowances, RPM tiers, vouchers, customer dashboard, admin panel | APInex upstream account/key and available balance/quota, Google OAuth, payment processor, domain/HTTPS, hosting and backups |

- **MIT covers the source code, not free upstream API usage.** APInex model access, pricing, limits, and account eligibility remain separate.
- **Self-hosted means you run the gateway, not the AI models.** Customer requests are forwarded to APInex and onward to the upstream services used to fulfill them. Messages, files/images included in requests, and other submitted content leave your gateway; publish an appropriate privacy notice.
- **Customer entitlements and upstream resources are separate.** A local wallet credit, subscription, or daily allowance does not fund or expand your APInex account. APInex's own free-access conditions do not automatically become your storefront's policy.
- **You operate the storefront.** You set retail prices and customer terms and manage payments, refunds, support, privacy, security, and availability. A markup is not guaranteed net profit: hosting, payment fees, and other operating costs still apply.

![Tokenation Storefront](./public/screenshots/storefront.png)

![Tokenation Admin Control Plane](./public/screenshots/admin-models.png)

## Features

- **Multi-Protocol AI Gateway**
  - `POST /v1/chat/completions` (OpenAI Chat Completions compatible)
  - `POST /v1/messages` (Anthropic Messages compatible)
  - `POST /v1/responses` (OpenAI Responses compatible)
  - `POST /v1/decisions` (Jev Group Decisions compatible)
  - `GET /v1/models` (OpenAI model list)
  - SSE streaming, tool/function calling, reasoning tokens, and typed decisions. Supported behavior depends on the selected model and upstream; protocol compatibility is not a promise to implement every vendor feature.
- **APInex Catalog & Pricing Import**
  - Connect your `sk-apx-...` upstream key and import the current catalog in **Admin → Models**.
  - Set your own input/output `$ / 1M` prices for resale.
- **Customer Portal & Usage Accounting**
  - Paid models charge the customer's local USD wallet; `free/*` models use their local subscription pool or daily allowance.
  - Configure RPM plans, subscriptions, promo codes, and balance/subscription vouchers.
  - Customize public branding through `SITE_NAME`, `SITE_URL`, `API_BASE_URL`, and `CONTACT_EMAIL`.

## Requirements

- **Node.js 22.x, version 22.13.0 or newer**, with npm. Use a current security-patched 22.x release; other Node majors are not the declared support baseline.
- Git, internet access, and a local persistent filesystem for SQLite. Native `better-sqlite3` installation may need a compiler toolchain if a prebuilt binary is unavailable.
- An APInex account and upstream key, with sufficient balance/quota for the models you enable.
- **Google OAuth Web application credentials for customer registration/login.** Only verified consumer `gmail.com` accounts are accepted currently; Google Workspace/custom-domain accounts are not supported. Email/password customer authentication is retired.

CI runs lint, build, and tests on **Ubuntu with Node 22**. This is the automated baseline, not proof of clean installation on every OS. Linux production hosting is described in the [deployment guide](./docs/DEPLOYMENT.md); the recipe still needs validation on your infrastructure.

## Local Setup

This starts development servers. It is **not** an Internet-facing production deployment or a ready-to-operate business in four commands.

```bash
git clone https://github.com/alfianfahrurlukito-dev/tokenation-gate.git
cd tokenation-gate
cp .env.example .env
npm ci
```

**Before starting**, edit `.env`:

1. Set a unique, strong `ADMIN_PASSWORD`.
2. For local setup, use `SITE_URL=http://localhost:5173` and `CORS_ORIGINS=http://localhost:5173`. Use `HOST=127.0.0.1` to keep the backend local.
3. Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Add the exact redirect URI `http://localhost:5173/api/user/auth/google/callback` to your Google OAuth Web application's authorized redirects. Configure its consent screen/test users as needed.

You can omit Google credentials **only to inspect the local storefront/admin UI**. Without them, customer onboarding is unavailable. Never share secrets or expose these development servers publicly.

```bash
npm run dev:full
```

Open `http://localhost:5173/admin` and log in with `ADMIN_PASSWORD`. The Fastify backend listens on port `8787`; Vite serves the frontend on port `5173` and proxies API requests. Restart the backend after changing its environment configuration.

## Configure Models and Verify the Customer Flow

1. **Add your APInex upstream key:** in **Admin → Providers**, add the key from [APInex](https://apinex.bond). Gateway syncs its upstream balance, RPM plan, and subscription pool.
2. **Import models:** in **Admin → Models**, select **Import all APInex models**. Review the current catalog and model availability; imported pricing is a starting point, not a guarantee of future upstream rates.
3. **Set your prices and entitlements:** review input/output rates, local subscription plans, RPM tiers, and daily allowances. Keep local grants within the upstream resources you can provide.
4. **Register a test customer:** use your own verified `gmail.com` account, then create a customer API key at `/keys`. Keep upstream credentials server-side; give clients only keys issued by your gateway.
5. **Check authenticated catalog access:** call `GET /v1/models` with that customer key. The [deployment guide](./docs/DEPLOYMENT.md#7-smoke-checks-and-the-first-api-request-no-generation) includes a no-generation example. This verifies local catalog/authentication, not upstream inference.
6. **Test real generation deliberately:** use a model you have enabled and agree on a spending limit. Confirm an actual answer, SSE streaming when applicable, and local usage/balance accounting. Generation may incur upstream charges; do not run it as an unattended smoke test.

## Payment Processing

There is **no preconfigured payment processor**. To automate customer top-ups or subscription checkout, integrate a processor/webhook and handle payment verification, idempotent crediting, refunds, and disputes. This is separate work, not an included turnkey checkout.

For a manual pilot, issue balance/subscription vouchers in **Admin → Promos** or manage credits and subscriptions through the admin console. Local credits do not top up your upstream APInex account.

## Supported API Endpoints

Customers authenticate with a **gateway-issued customer key**, using `Authorization: Bearer sk-...` or `x-api-key: sk-...`:

| Endpoint | Protocol | Description |
| --- | --- | --- |
| `GET /v1/models` | OpenAI | Active models in your local catalog |
| `GET /v1/balance` | Gateway | Spendable local USD balance and API key spend limits |
| `GET /v1/subscription` | Gateway | Local subscription pool or daily allowance |
| `GET /v1/rpm` | Gateway | Active local account RPM limit and tier |
| `POST /v1/chat/completions` | OpenAI Chat | Chat completions, streaming, tools, reasoning |
| `POST /v1/messages` | Anthropic | Messages format, streaming, tools |
| `POST /v1/responses` | OpenAI Responses | Responses format, streaming, tools |
| `POST /v1/decisions` | Jev Group Decisions | Typed classification, moderation, scoring |

## Environment Variables

Defaults below are application fallbacks or local examples; set explicit values for your deployment. See the [production guide](./docs/DEPLOYMENT.md) for secure cookies, admin hosts, persistent paths, CORS, and build-time branding.

| Variable | Default / requirement | Description |
| --- | --- | --- |
| `NODE_ENV` | Set explicitly | `production` enables production security behavior; `npm start` alone does not set it |
| `HOST` | `0.0.0.0` | Set `127.0.0.1` behind a local reverse proxy |
| `PORT` | `8787` | Backend port |
| `DB_PATH` | `./data/gateway.sqlite` | Persistent SQLite path |
| `ADMIN_PASSWORD` | Required before first start | Admin password; changing it and restarting revokes admin sessions |
| `SITE_NAME` | `Gateway` | Public brand name; also supply at frontend build time |
| `SITE_URL` | Local fallback | Canonical public origin and OAuth callback base; also supply at build time |
| `API_BASE_URL` | `http://127.0.0.1:8787/v1` | Customer-facing API base; set explicitly in production, not derived from `SITE_URL` |
| `API_ORIGIN` | `http://127.0.0.1:8787` | Optional origin used when `API_BASE_URL` is unset; set one explicitly in production |
| `CONTACT_EMAIL` | `info@<SITE_URL hostname>` | Your storefront's support contact; set it explicitly |
| `CORS_ORIGINS` | Local fallback | Comma-separated trusted frontend/admin origins |
| `ADMIN_ALLOWED_HOSTS` | Derived admin subdomains | Additional admin hostnames, not URLs; see deployment guide |
| `COOKIE_DOMAIN` | Derived from `SITE_URL` | Customer/OAuth cookie domain; admin cookies remain host-only |
| `GOOGLE_CLIENT_ID` | Required for customer onboarding | Google OAuth Web application client ID |
| `GOOGLE_CLIENT_SECRET` | Required for customer onboarding | Google OAuth secret; server-side only |
| `GOOGLE_REDIRECT_URI` | `<SITE_URL>/api/user/auth/google/callback` | Optional explicit override; must match Google configuration exactly |

## Production and Verification

Follow the [Linux VPS + Caddy + systemd guide](./docs/DEPLOYMENT.md) for HTTPS, frontend serving, isolated admin hostname, trusted ingress, persistent storage, online backups, and stopped-service restore. The guide is source-reviewed, not a claim of a tested production deployment.

```bash
npm run lint
npm run build   # Type-check and build dist/ + dist-server/
npm test        # Run in a disposable test environment, not with production state
# npm run ci runs all three checks
```

After deployment configuration is complete, `NODE_ENV=production npm start` starts the backend only. Serve `dist/` through the configured production web server. Do not use Vite dev/preview as the production server or copy a live SQLite file as a backup.

## Releases, Support, and Contributions

- [Releases](https://github.com/alfianfahrurlukito-dev/tokenation-gate/releases) and [CHANGELOG.md](./CHANGELOG.md): versioned source and known limitations.
- [SUPPORT.md](./SUPPORT.md): software support versus upstream-account and independent-storefront support.
- [SECURITY.md](./SECURITY.md): private vulnerability reporting; never put keys, cookies, customer content, or database dumps in public issues.
- [CONTRIBUTING.md](./CONTRIBUTING.md): development checks and pull request process.
- [Repository presentation](./docs/REPOSITORY.md): topics and social preview assets.

## License

Released under the [MIT License](./LICENSE). Built by [APInex](https://apinex.bond). The license does not include hosting, an upstream API entitlement, a payment integration, or a support SLA.
