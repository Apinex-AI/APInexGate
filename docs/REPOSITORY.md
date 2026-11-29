# Repository presentation

## Positioning and topics

About description:

> Self-hosted AI API storefront with customer wallets, subscriptions, vouchers, and an admin panel — powered by APInex.

Homepage: <https://apinex.bond/resell>

Topics: `ai-gateway`, `llm-gateway`, `api-gateway`, `openai-compatible`, `self-hosted`, `white-label`, `billing`, `typescript`, `fastify`, `apinex`.

Maintainers can update these using an authorized GitHub CLI account:

```sh
gh repo edit Apinex-AI/APInexGate \
  --description 'Self-hosted AI API storefront with customer wallets, subscriptions, vouchers, and an admin panel — powered by APInex.' \
  --homepage https://apinex.bond/resell \
  --add-topic ai-gateway,llm-gateway,api-gateway,openai-compatible,self-hosted,white-label,billing,typescript,fastify,apinex
```

## Social preview

The repository card is [public/brand/social-preview-gateway.png](../public/brand/social-preview-gateway.png), **1280 × 640 PNG**. It uses APInex's brand mark and a synthetic dashboard illustration, not customer data or screenshots of a live account. Interface content is illustrative, not a promise of model prices, catalog size, or account performance.

Regenerate with optional Python 3 + Pillow tooling (not a runtime dependency):

```sh
python3 scripts/render-social-preview.py
# On Linux, provide paths to your installed regular/bold TrueType fonts:
python3 scripts/render-social-preview.py --font /path/to/regular.ttf --bold-font /path/to/bold.ttf
```

GitHub repository social preview is a **separate setting**, not the README image or website Open Graph metadata. GitHub CLI and the documented REST/GraphQL repository APIs do not expose a supported social-preview upload field. Do not mistake a committed image or release asset for an applied setting.

An administrator must upload the PNG in **Settings → General → Social preview → Edit → Upload an image**. The card is also attached to the release for easy download. This last UI step is required unless GitHub adds a supported API.

For the APInex marketing site's `/resell` page, use the same card as its `og:image` and `twitter:image`, with width `1280`, height `640`, and descriptive alt text. That site's deployment is separate from this repository. Do not replace a reseller's customer-facing card with the APInexGate project advertisement by default.

## Private security reporting

Enable GitHub's private reporting separately from the policy file:

```sh
gh api --method PUT repos/Apinex-AI/APInexGate/private-vulnerability-reporting
gh api repos/Apinex-AI/APInexGate/private-vulnerability-reporting
```

Keep [SECURITY.md](../SECURITY.md) and [SUPPORT.md](../SUPPORT.md) accurate. Do not promise a dedicated security mailbox, response SLA, or bounty unless one has actually been established.
