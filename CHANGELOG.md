# Changelog

## 1.0.2 — 2026-12-09

### Changed

- Rebrand the product as **Tokenation** for the `tokenation.biz.id` deployment. APInex remains the upstream provider and is still credited in the license and upstream documentation.
- Adopt the Tokenation brand kit: icon, favicon, logo lockup, palette, social preview, and the "Satu API, semua model" tagline.
- Rename the customer API key placeholder in docs and UI from `$APINEX_API_KEY` to `$TOKENATION_API_KEY`.
- Rename the package to `tokenation-gate` and update repository presentation, support, security, and issue-template links.
- Point `.env.example` at `SITE_NAME=Tokenation` and add a commented production block for `tokenation.biz.id`.

### Unchanged

- Gateway routing, billing, authentication, and payment behavior are unchanged in this release.
- The upstream provider integration (`api.apinex.bond`, `sk-apx-...` keys, admin provider management) stays as-is.

## 1.0.1 — 2026-11-29

### Changed

- Position the project as an APInex-powered customer storefront and usage-accounting gateway, with explicit upstream, privacy, payment, and operator boundaries.
- Declare Node.js `>=22.13.0 <23` and document reproducible `npm ci` setup; configure the admin password and Google OAuth before starting development servers.
- Document the current Google-only, verified `gmail.com` customer-auth requirement instead of describing OAuth as an optional onboarding feature.

### Added

- Linux VPS deployment guide using Caddy HTTPS and systemd, including frontend serving, admin hostname restrictions, loopback ingress, persistent state, online SQLite backups, and stopped-service restore.
- Contribution, support, and private security-reporting policies; safe public bug/feature forms.
- Reproducible 1280 × 640 repository social card and repository presentation instructions.
- Offline regression checks for runtime metadata, setup documentation, and social card dimensions.

### Release boundaries and known limitations

This release documents and packages the existing application; it does not change gateway routing, billing, authentication, or payment behavior.

- Customer registration/login requires configured Google OAuth and verified consumer `gmail.com` accounts; password and Google Workspace/custom-domain login are unavailable.
- No preconfigured automated payment processor is included. Operator integration is required; local credits do not fund upstream APInex access.
- Models execute through APInex/upstream services, not locally. A self-hosted gateway is not an offline model runtime.
- The production recipe is source-reviewed, not validated by a Linux deployment, TLS issuance, live customer OAuth, real generation, or backup/restore rehearsal.
- Automated validation targets Node 22 on Ubuntu. Clean install/build checks on another OS do not expand that CI support matrix.
- Repository social-preview upload remains a separate GitHub settings step; committing the PNG does not apply it.
- Upstream availability, privacy obligations, hosting costs, and support remain separate from the MIT code license.
