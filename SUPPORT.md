# Support

Tokenation is open-source gateway software, not a managed hosting or payment service. Choose the channel for the system or account involved.

| Request | Where to go |
| --- | --- |
| Reproducible bug in Tokenation source | Search this repository's [issues](https://github.com/alfianfahrurlukito-dev/tokenation-gate/issues), then use the bug report form with a minimal synthetic reproduction. |
| Gateway feature or documentation improvement | Use the feature request form; see [CONTRIBUTING.md](./CONTRIBUTING.md) for contributing changes. |
| Suspected vulnerability or exposed secret | Use the private routes in [SECURITY.md](./SECURITY.md), never a public issue. |
| APInex upstream account, key, model availability, upstream pricing, balance, or payment question | Use the support channels listed on [APInex's official site](https://apinex.bond), or its verified general contact, [info@apinex.bond](mailto:info@apinex.bond). |
| A self-hosted storefront's login, balance, invoice, payment, refund, subscription, pricing, uptime, or privacy request | Contact the operator of that storefront using the contact details it publishes. APInex upstream support and repository maintainers cannot administer an independently operated gateway. |

The official email above is published in APInex's [Terms](https://apinex.bond/legal/terms) and [Privacy Policy](https://apinex.bond/legal/privacy). Repository configuration examples such as `support@example.com` or `info@localhost` are placeholders, not official support addresses. A self-hosted gateway's configured contact belongs to its operator; for this deployment use `support@tokenation.biz.id`.

## Safe public reports

Public issues are for actionable software bugs and feature requests, not account support or private incidents. Include a version/commit, Node/npm versions, operating system, expected versus actual behavior, and short reproduction steps using synthetic data. Start with [README.md](./README.md) and check existing issues first.

Never post credentials, API keys (including prefixes or partial keys), authorization headers, session cookies, billing/payment payloads, database dumps, or customer prompts, responses, or other content. This applies to issue text, code snippets, logs, screenshots, attachments, and linked files. Do not upload production logs or request/response dumps; reconstruct only the relevant error using a disposable local setup and synthetic inputs. If you cannot demonstrate the problem safely in public, use the relevant private channel instead.

## Self-hosting responsibilities

Gateway operators manage their own hosting, access control, secrets, backups, upgrades, incident response, and customer support. They set retail prices and margins and are responsible for payment integrations, crediting, refunds, and disputes. An upstream price or plan is not a guarantee of a self-hosted storefront's price or entitlement.

Operators must establish their own customer terms, privacy notices, retention/deletion practices, and applicable legal, tax, and payment compliance. APInex's service terms and privacy policy describe APInex's service; they do not automatically serve as the policies for an independent storefront. The MIT license does not supply a payment processor, a compliance certification, or an operations/support contract.

## Expectations

Repository support is best-effort. There is no guaranteed response time, fix date, uptime, or service-level agreement under the [MIT License](./LICENSE). Issues may be redirected when they concern an upstream account or an operator's deployment rather than a reproducible gateway defect. Any separately agreed commercial service terms are outside this repository's support policy.
