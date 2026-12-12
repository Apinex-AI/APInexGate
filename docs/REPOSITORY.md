# Repository presentation

## Positioning and topics

About description:

> Storefront API AI self-hosted dengan dompet pelanggan, langganan, voucher, dan panel admin — ditenagai upstream APInex.

Homepage: <https://tokenation.biz.id>

Topics: `ai-gateway`, `llm-gateway`, `api-gateway`, `openai-compatible`, `self-hosted`, `white-label`, `billing`, `rupiah`, `typescript`, `fastify`, `apinex`.

Maintainers can update these using an authorized GitHub CLI account:

```sh
gh repo edit alfianfahrurlukito-dev/tokenation-gate \
  --description 'Storefront API AI self-hosted dengan dompet pelanggan, langganan, voucher, dan panel admin — ditenagai upstream APInex.' \
  --homepage https://tokenation.biz.id \
  --add-topic ai-gateway,llm-gateway,api-gateway,openai-compatible,self-hosted,white-label,billing,rupiah,typescript,fastify,apinex
```

## Social preview

The repository card is [public/brand/social-preview-tokenation.png](../public/brand/social-preview-tokenation.png), **1280 × 640 PNG**. It uses the Tokenation brand kit palette and a synthetic dashboard illustration, not customer data or screenshots of a live account. Interface content is illustrative, not a promise of model prices, catalog size, or account performance.

Regenerate with optional Python 3 + Pillow tooling (not a runtime dependency). The brand kit wordmark uses Plus Jakarta Sans; pass its TTF as `--brand-font` for the closest match:

```sh
python3 scripts/render-social-preview.py --brand-font /path/to/PlusJakartaSans.ttf
# On Linux, also provide paths to your installed regular/bold TrueType fonts:
python3 scripts/render-social-preview.py --font /path/to/regular.ttf --bold-font /path/to/bold.ttf --brand-font /path/to/PlusJakartaSans.ttf
```

GitHub repository social preview is a **separate setting**, not the README image or website Open Graph metadata. GitHub CLI and the documented REST/GraphQL repository APIs do not expose a supported social-preview upload field. Do not mistake a committed image or release asset for an applied setting.

An administrator must upload the PNG in **Settings → General → Social preview → Edit → Upload an image**. The card is also attached to the release for easy download. This last UI step is required unless GitHub adds a supported API.

## Private security reporting

Enable GitHub's private reporting separately from the policy file:

```sh
gh api --method PUT repos/alfianfahrurlukito-dev/tokenation-gate/private-vulnerability-reporting
gh api repos/alfianfahrurlukito-dev/tokenation-gate/private-vulnerability-reporting
```

Keep [SECURITY.md](../SECURITY.md) and [SUPPORT.md](../SUPPORT.md) accurate. Do not promise a dedicated security mailbox, response SLA, or bounty unless one has actually been established.
