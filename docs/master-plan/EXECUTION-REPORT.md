# Growth & Consolidation — execution report

Date: 2026-12-13. Branch: feat/yesode-master-plan-v1. Scope: YesodeDF/Yesode only. Main, production DNS, external repositories and subscriptions are untouched by these commits.

## Status by phase (not a completion certificate)

| Phase | Status / evidence |
|---|---|
| 0 baseline | Partial repository inspection: Labs routes, build, metadata, hosting, SEO engine, portal auth and existing UI. No full baseline build available locally. |
| 1 stabilization | Portal token claim checks and malformed cookie parsing; tests added. Broader security and dependency audit pending. |
| 2 Labs organic growth | Platform-specific YouTube and Instagram/Reels pages, PT/EN/ES, English canonical route segments, internal crawlable links, sitemap/prerender and hosting alignment. Search competitor examples documented. No actual Google ranking or GSC baseline. |
| 3 Observatory | HEAD inspector with direct pinned IP, TLS identity, max 3 redirects, 8s budget, no query parameters/credentials, limited headers, distributed quota, separate live UI and synthetic demo. Disabled unless PUBLIC_WEBSITE_CHECK_ENABLED=1 and Redis is configured. Live transport and quota integration require tests and preview validation. |
| 4 Search Intelligence | Commercial product discovery only. Tenant workspace, identity, DB ownership, quota accounting and subscription release gates remain open. Existing Console API is admin-only; never expose it to clients. |
| 5 Fluxo | Localized product discovery, optional external demo link controlled by VITE_FLUXO_DEMO_ENABLED=1. External demo must be validated before enabling. No Fluxo repo changes. |
| 6 Site/Console/Portal | Crawlable links on the institutional site and portal mobile/session improvements. Full Console and Portal operational consolidation remains open. |
| 7 UX/UI | Responsive public forms, accessible labels/status, existing brand tokens retained. No visual regression or browser checks run. |
| 8 expansion | One client-side JSON formatter/validator/minifier with literal preservation, bounded input/output/depth, domain tests and localized routes. Qualitative evidence of market offerings (https://json.qycreate.com/pt, https://www.ixam.net/pt/tools/jsonformatter/); volume not measured. |
| 9 Payments | Preliminary architecture and regulatory research document only. Legal review still needed. |
| 10 validation | Static check: 36 distinct sitemap entries match explicit hosting rewrite route set; build generates sitemap before Vite copies public assets. CI build and GEO checks passed on 3333688; 105/106 tests passed. The one failure was the old exact API manifest assertion, updated in 6d819e9. Latest head requires CI confirmation; browser/deployment verification pending. |

## Release controls

- No merge or production deploy until review. Preview must not use customer credentials or production databases for destructive tests.
- Observatory stays disabled by default. Confirm Redis quota service permits commercial use, trusted platform IP headers, actual egress pinning and TLS hostname verification, concurrency, function timeout and hard cost caps before enabling. Current default quota: 5 per minute per fingerprint, 100 daily global reservations. No retention of target URL in the application response beyond origin; verify provider logs.
- Existing media provider extraction, third-party mirrors and download terms have not been legally or operationally validated; do not promote or release new downloader pages until the review is complete. No new extraction bypasses added.
- Fluxo demo flag stays off until the external demo, tenant isolation, expiration and data handling are verified.
- Search Intelligence launch is blocked until separate customer authorization, ownership and tenant isolation tests, safe worker execution, quotas and commercial infrastructure eligibility are verified. A company_id column in the internal SEO schema is not proof of tenant isolation. Current SEO company_id is UUID while Portal memberships use BIGINT internal_os.companies IDs; require an explicit verified tenant mapping and separate customer-safe report projection, with no access to raw internal snapshots, credentials or administrative APIs.
- No paid APIs or subscriptions were added. Actual usage and hosting terms are not verified; budget remains R$0 additional per month.
- Existing localized site URL migrations need redirect map, link and sitemap tests. Do not rename blindly. New public path segments are English; content remains localized.
- Identity is a separate next-stage design; no new gateway, auth provider or PQ algorithms deployed here.

## Validation commands (repository root)

pnpm install --frozen-lockfile
pnpm run check:i18n
pnpm run lint
pnpm run typecheck
pnpm run build:apps
pnpm run verify:geo
pnpm run test

Run the existing CI workflow on the draft PR, review each failed step and resolve regressions before requesting merge. Test desktop/mobile, keyboard, light/black themes, real HTTP status and canonical/hreflang for every new route, 404 responses, noindex on private surfaces, quota outage, SSRF redirect and DNS-rebinding protection in authorized test environments. Search Console and deployed ranking data are unavailable in this execution.

Local execution blocker: environment has Node 22, no pnpm installed, and GitHub DNS/network access unavailable to the shell. GitHub connector supports repository reads/writes but does not provide a full build shell. The remote GitHub CI run 49064496099 verified install, i18n, lint, typecheck, all application builds, GEO and SEO (63 site + 36 Labs rendered pages, unique metadata and content hashes). Integration tests: 105 passed, one exact manifest assertion failed because website-check was added. The assertion was updated to preserve exact manifest coverage. A full green run on the latest head has not yet been observed.

## Rollback

Revert individual phase commits on the review branch. Feature flags default off for new remote calls. Do not apply migrations or change DNS as part of these changes. If a preview fails, preserve existing production main and disable preview functionality; do not weaken security to make tests pass.

See IDENTITY-SECURITY-ARCHITECTURE.md, ORGANIC-GROWTH-RESEARCH.md and PAYMENTS-RESEARCH.md for design references and pending gates.
