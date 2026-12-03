# Yesode Phase 2 — Application Separation

Status: implementation plan  
Branch: `feat/phase2-app-separation`  
Base: `main` after Stage 1 PR #12  
Date: 2026-12-03

## Objective

Separate the current single Vite/React application into three independently deployable applications while preserving the existing public website, administrative access, APIs, SEO URLs, and data.

This phase does **not** change production DNS or attach production domains. All three applications must be validated on Vercel Preview URLs first.

## Current repository facts

- The repository is currently a single Vite/React 19 application with one root `package.json`, one root `vite.config.ts`, one `index.html`, and a single `src/app/main.tsx` entry point.
- `src/app/App.tsx` currently owns `/login`, `/admin/*`, and sends all other paths to `MarketingRoutes`.
- `MarketingRoutes` currently contains both institutional/marketing pages and `FreeToolsPage`; the Labs experience is not yet an independent application.
- `AdminRoutes` currently exposes the dashboard, Observatory monitoring, and meeting invitations under `/admin/*`.
- `scripts/bundle-api.ts` currently bundles eight serverless endpoints into one root `api/` directory: health, leads, send-invite, media-info, media-download, Observatory collect, events, and ops.
- Root `vercel.json` currently contains the shared headers, redirects, and rewrites for the single deployment.
- The Stage 1 merge added session hardening, staged host enforcement, CORS policy, Observatory telemetry changes, and migration 004. Do not undo or duplicate those changes.

## Target application boundaries

### 1. Yesode Site — `yesode.com`

Owns:
- Institutional homepage and commercial journeys (Enterprise, Business, Cases)
- Services, Insights, legal pages, SEO metadata, sitemap, robots, and llms resources
- Lead capture and `POST /api/leads`

Must not expose:
- Admin login or protected admin routes
- Observatory admin/cron operations
- Labs media-processing endpoints

### 2. Yesode Labs — `labs.yesode.com`

Owns:
- Public Labs landing page and tool catalog
- Pix QR generator, media downloader, and WhatsApp sticker creator
- Media API endpoints (`/api/media-info`, `/api/media-download`)
- Public Observatory collection/event ingestion for the Labs service

Must not expose:
- Admin login, admin operations, or cron operations
- Site lead-management endpoints
- Production administrative credentials in Preview

### 3. Yesode Console — `console.yesode.com`

Owns:
- Login and protected internal dashboard
- Observatory monitoring and operational controls
- Meetings initially; CRM, clients, projects, finance, and settings only in later phases
- Observatory admin and cron API operations

Must not expose:
- Public marketing pages
- Public Labs tools or media-processing endpoints
- Public lead submission as a Console-owned feature

## Route migration and compatibility

- Move the current `/login` and `/admin/*` experience to the Console application. The Console's canonical protected route should become `/monitoring`; meetings should become `/meetings`.
- Keep old administrative paths unavailable on the public Site and Labs deployments. Do not redirect unauthenticated users across hosts in a way that leaks session state.
- Move the FreeTools routes out of `MarketingRoutes` into Labs-owned routing.
- Preserve existing indexed institutional URLs on `yesode.com`.
- Before moving any currently indexed tool URL, add explicit permanent redirects from the old institutional path to the equivalent Labs URL. Preserve language and query parameters where applicable. Generate and verify a complete old-to-new URL map; do not use a broad wildcard redirect.
- Update the institutional Products Showcase CTAs to link to the Labs hostname, not to local tool routes.
- Update canonical, hreflang, Open Graph, sitemap, robots, and llms URLs per application. Labs pages must use the Labs host as canonical; Console pages must be noindex and excluded from public sitemaps.

## API ownership matrix

| Endpoint | Owner | Notes |
|---|---|---|
| `/api/leads` | Site | Public lead intake only |
| `/api/media-info` | Labs | Public media metadata |
| `/api/media-download` | Labs | Public media processing |
| `/api/observatory/collect` | Console | Central public telemetry ingestion; accepts events from Site, Labs, and monitored clients with service slug + origin validation |
| `/api/observatory/events` | Console | Central server-to-server event ingestion; HMAC-verified by allowed service slugs |
| `/api/observatory/admin` | Console | Authenticated admin operations only |
| `/api/observatory/cron` | Console | Secret-authenticated scheduled operations only |
| `/api/send-invite` | Console | Authenticated meeting invitation delivery (`AdminAuthGuard` + `AdminHostGuard`) |
| `/api/health` | Per deployment | Each app must report its own deployment/service identity |

The existing bundled `api/observatory/ops.js` may currently serve both admin and cron rewrite paths. Split or route it deliberately so only the Console deployment contains privileged operations. Do not rely solely on UI route hiding as a security boundary.

## Environment and security rules

- Keep Production and Preview environments strictly separated.
- Preview deployments must never receive production admin secrets, production setup tokens, or production database credentials.
- Site gets only the secrets needed for lead delivery and its own public runtime.
- Labs gets only the secrets needed for media processing and its telemetry ingestion path.
- Console gets the administrative session secrets, Observatory database access, cron secret, and mail/alert credentials it actually requires.
- Prefer distinct database roles/credentials per application and least privilege. If the existing schema requires shared access during transition, document each required operation and restrict the credentials; do not copy the same unrestricted secret into all three projects by default.
- Keep refresh cookies host-only and scoped to the Console API path. Do not set a parent-domain cookie.
- Enable the Console host guard only after the Console Preview is validated and the Console Production domain is attached.
- Preserve the existing mail/DNS records. No DNS changes in this phase until Preview acceptance.

## Vercel deployment design — required investigation

The repository currently has one root package, lockfile, Vite configuration, and one root `vercel.json`. Do not create three Vercel projects that all build the same root configuration and assume that this separates the apps.

Before creating the projects, implement and prove three independent build targets with:
1. distinct HTML/React entry points and route trees;
2. distinct build outputs;
3. distinct serverless function sets (no Site/Labs deployment containing Console admin or cron functions);
4. app-specific redirects, headers, rewrites, and SPA fallback behavior;
5. a repeatable clean install and build for each target from the monorepo.

Choose a Vercel Root Directory/workspace strategy only after a proof-of-concept demonstrates that shared source imports, lockfile resolution, API function discovery, and build outputs work in Vercel Preview. Record the exact Root Directory, Install Command, Build Command, Output Directory, and environment variables for each project before connecting production domains.

Expected Vercel projects:
- `yesode-site`
- `yesode-labs`
- `yesode-console`

## Implementation sequence

1. **Baseline and inventory**
   - Record current main SHA and confirm the Stage 1 production smoke tests.
   - Inventory all marketing, tool, admin, and API routes, including legacy aliases.
   - Inventory all environment variables by endpoint and mark Production vs Preview.
   - Record current Vercel project/domain bindings and preserve them.

2. **Create app boundaries**
   - Add independent app entry points and route trees.
   - Extract shared UI, auth/session, i18n, analytics, and API clients only where genuinely shared.
   - Avoid premature package extraction or a broad rewrite of the domain modules.
   - Add tests proving each target excludes routes owned by the other apps.

3. **Separate serverless functions**
   - Build an explicit per-target function manifest.
   - Ensure privileged Observatory admin/cron handlers exist only in Console output.
   - Ensure media handlers exist only in Labs output and leads only in Site output.
   - Verify API rewrites and CORS allowlists against the final host topology.

4. **SEO and navigation migration**
   - Move tool pages and update CTAs.
   - Add one-to-one redirects for legacy tool URLs.
   - Verify canonical/hreflang, sitemap, robots, llms, structured data, and noindex behavior.

5. **Preview deployment**
   - Create the three Vercel projects only after steps 2–4 pass locally/CI.
   - Deploy each project to Preview with isolated non-production credentials.
   - Verify the three apps independently and test cross-host auth/CORS behavior.
   - Do not attach production domains or change Cloudflare DNS yet.

6. **Acceptance and production cutover plan**
   - Run the acceptance checklist below.
   - Prepare a reversible cutover plan with DNS TTL, rollback target, and domain mapping.
   - Request explicit approval before production domain assignment or DNS changes.

## Preview acceptance checklist

### Site
- [ ] Institutional homepage and all supported languages load.
- [ ] Commercial, service, insight, and legal routes work directly on refresh.
- [ ] Lead submission succeeds using Preview-only email credentials.
- [ ] Existing canonical URLs remain on `https://yesode.com`.
- [ ] No `/login`, `/admin`, admin API, or cron function is shipped.

### Labs
- [ ] Labs landing page and all three tools load directly and on refresh.
- [ ] Pix generation, media info/download, and sticker generation work.
- [ ] Public telemetry ingestion records the correct Labs service identity.
- [ ] No lead endpoint, admin login, admin API, or cron function is shipped.
- [ ] Tool canonical URLs point to `https://labs.yesode.com` once production domain is approved.

### Console
- [ ] Login, refresh rotation, logout, and session expiry work on the Console Preview host.
- [ ] Protected routes reject unauthenticated requests server-side.
- [ ] Observatory overview, analytics, incidents, settings, and manual checks work.
- [ ] Cron endpoint rejects requests without the correct secret.
- [ ] Console pages are noindex and absent from public sitemaps.
- [ ] Site and Labs deployments cannot access Console admin operations.

### Platform
- [ ] All three Preview builds are Ready and independently reproducible.
- [ ] No Production secrets are present in Preview.
- [ ] No cross-project leakage of privileged serverless functions.
- [ ] No production DNS or mail records changed.
- [ ] Rollback path documented and tested.

## Out of scope for Phase 2

- CRM, clients, projects, finance, and full internal OS implementation.
- New public product development beyond extracting the existing Labs tools.
- Visual redesign of the institutional site.
- Production DNS/domain cutover before all Preview acceptance checks pass.

## Definition of done

Phase 2 is complete only when the three independently built and deployed Preview applications pass their respective acceptance checks, their APIs and secrets are isolated, legacy URLs have a tested migration path, and the production cutover plan is ready for explicit approval.
