# Security policy

## Report vulnerabilities privately

**Do not report suspected vulnerabilities in public issues, discussions, pull requests, or social posts.** This includes authentication/authorization bypasses, exposed secrets, cross-account data access, and incorrect billing behavior that can be exploited.

### Preferred: GitHub private vulnerability reporting

When repository administrators have enabled GitHub private vulnerability reporting, open this repository's [Security page](https://github.com/Apinex-AI/APInexGate/security), select **Report a vulnerability**, and submit a private report. This option depends on the repository setting; adding this policy alone does not enable it. If the button is unavailable, use the fallback below rather than opening a public issue.

### Fallback: verified official contact

Email **[info@apinex.bond](mailto:info@apinex.bond)** with a brief, non-sensitive description and ask for a private channel to coordinate an APInexGate security report. This is APInex's general contact published in its [Terms](https://apinex.bond/legal/terms) and [Privacy Policy](https://apinex.bond/legal/privacy), not a dedicated security mailbox or an encrypted reporting service. Confirm the reporting channel before sending detailed exploit information; do not send secrets or customer data.

If you cannot reach either private route, retain the details privately and retry the official contact. Do not use a public issue as a fallback.

## What to include in a private report

- Affected version or commit, component/endpoint, and relevant environment details without sensitive values.
- Expected security boundary, observed behavior, prerequisites, and potential impact.
- Minimal steps or a proof of concept using synthetic accounts, dummy keys, and a disposable local database.
- Any suggested mitigation, if known.

Do not send real credentials, API keys, authorization headers, session cookies, billing/payment payloads, database dumps, or customer prompts, responses, or other content—even in a private report. Describe the data types involved and demonstrate with synthetic fixtures instead.

Only test systems you own or have explicit permission to assess. Do not access another customer's data, disrupt services, run load attacks, or perform live payment/credit manipulation. Stop if you encounter sensitive data and report the issue privately without copying that data.

## Scope and coordination

This policy covers the APInexGate source in this repository. Report the affected commit and, if safe, whether the issue reproduces on the latest `main`. There is no published security-maintenance schedule for historical releases and no guaranteed response time, fix date, or bounty.

Maintainers and reporters should coordinate investigation, mitigation, and disclosure privately before publishing vulnerability details or a revealing patch. Operators remain responsible for updating and securing their own deployments and for incident response. An incident limited to a self-hosted gateway should also be reported privately to that operator; upstream APInex service concerns should go through APInex's official contact channels. See [SUPPORT.md](./SUPPORT.md) for these boundaries.

## If a secret was exposed

Revoke or rotate it immediately with the issuing service, invalidate affected sessions where appropriate, and notify the responsible operator privately. Removing a public post or Git commit does not make an exposed secret safe again. Do not paste the secret into a follow-up report.
