# Phase 2 — Vercel Preview Validation & Production Cutover Runbook

This runbook covers **Entregas 7, 8, and 9** of the Phase 2 architecture split (`apps/site`, `apps/labs`, `apps/console`).

> **Non-Negotiable Safety Rules**
> - Do **NOT** remove or alter `admin.yesode.com` until Console is live and validated.
> - Do **NOT** modify MX, SPF, DKIM, or DMARC DNS records during cutover.
> - Keep `OBSERVATORY_ENFORCE_CONSOLE_HOST` unset/`false` in Production until `console.yesode.com` is validated end-to-end.
> - Keep `ALLOW_PREVIEW_ADMIN` unset/`false` in all Preview environments.

---

## 1. Vercel Project Setup (Entregas 7 & 8)

Create three independent Vercel projects connected to `YesodeDF/Yesode` (Production Branch: `main`):

| Project | Root Directory | Target Domain | Required Env Vars (Production) |
| :--- | :--- | :--- | :--- |
| `yesode-site` | `apps/site` | `yesode.com`, `www.yesode.com`, `yesode.com.br` | `YESODE_APP_SURFACE=yesode`, `RESEND_API_KEY`, `CONTACT_RECIPIENT_EMAIL`, `VITE_LABS_BASE_URL=https://labs.yesode.com`, `VITE_OBSERVATORY_COLLECT_URL=https://console.yesode.com/api/observatory/collect` |
| `yesode-labs` | `apps/labs` | `labs.yesode.com` | `YESODE_APP_SURFACE=yesode-labs`, `VITE_OBSERVATORY_COLLECT_URL=https://console.yesode.com/api/observatory/collect` |
| `yesode-console` | `apps/console` | `console.yesode.com` | `YESODE_APP_SURFACE=yesode-console`, `DATABASE_URL` (Neon), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `OBSERVATORY_JWT_SECRET`, `OBSERVATORY_HMAC_SECRET`, `OBSERVATORY_CRON_SECRET`, `RESEND_API_KEY`, `OBSERVATORY_ENFORCE_CONSOLE_HOST=false` (initially) |

### Preview Isolation Checklist
- Preview deployments on `yesode-site` and `yesode-labs` MUST NOT receive Neon, Upstash, Resend admin credentials, or `OBSERVATORY_*` secrets.
- Preview deployments on `yesode-console` MUST NOT receive production `DATABASE_URL` or production `OBSERVATORY_JWT_SECRET`; `ALLOW_PREVIEW_ADMIN` must remain unset (`false`), keeping `/api/observatory/admin`, `/api/observatory/cron`, and `/api/send-invite` blocked in Preview (`403`).

### Preview Acceptance Gates
1. **`yesode-site` Preview**
   - `GET /api/health` returns `{ status: "ok", service: "yesode" }`.
   - `sitemap.xml` contains 54 institutional URLs (`https://yesode.com/...`) and zero `/ferramentas`, `/tools`, `/herramientas`, `/admin`, or `/login` entries.
   - All 13 legacy tool URLs return `301` (`permanent: true`) to `https://labs.yesode.com/...`.
   - `/login` and `/admin/*` return temporary redirects (`307`/`302`, `permanent: false`) to `https://console.yesode.com/...`.
2. **`yesode-labs` Preview**
   - `GET /api/health` returns `{ status: "ok", service: "yesode-labs" }`.
   - `sitemap.xml` contains 15 Labs URLs (`https://labs.yesode.com/...`).
   - `/pt/pix`, `/pt/media`, `/pt/sticker`, and `/pt/observatory` render cleanly without `AuthProvider` or `SecretLoginModal`.
   - `/pt/observatory` operates 100% client-side with synthetic data and issues zero requests to `/api/observatory/admin` or `/api/send-invite`.
3. **`yesode-console` Preview**
   - `robots.txt` serves `User-agent: *` + `Allow: /` (no `Disallow: /`, no `Sitemap:`).
   - Responses carry `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`.
   - `/login` renders the admin login flow and redirects to `/monitoring` on authentication.

---

## 2. Production Cutover Sequence (Entrega 9)

1. **Snapshot & DB Readiness**
   - Create a Neon branch/restore point before cutover.
   - Confirm `database/migrations/005_observatory_yesode_console.sql` (or `ObservatorySchemaBootstrap` `schema_v6_ready`) runs idempotently.
2. **Deploy & Validate `yesode-console` (`console.yesode.com`)**
   - Point `console.yesode.com` CNAME to Vercel.
   - Verify `https://console.yesode.com/api/health`, `/login`, `/monitoring`, and `/meetings` using an admin account.
   - Verify `/api/observatory/collect` accepts telemetry from `https://yesode.com` and `https://labs.yesode.com`.
3. **Deploy & Cut Over `yesode-labs` (`labs.yesode.com`)**
   - Point `labs.yesode.com` CNAME to Vercel.
   - Verify `https://labs.yesode.com/api/health`, `/pt`, `/pt/pix`, `/pt/media`, `/pt/sticker`, `/pt/observatory`, and `sitemap.xml`.
4. **Cut Over `yesode-site` (`yesode.com`, `www.yesode.com`, `yesode.com.br`)**
   - Reassign `yesode.com` domains from the legacy monolithic Vercel project to `yesode-site` (preserving all email DNS records: MX, SPF, DKIM, DMARC).
   - Verify `https://yesode.com/pt`, `https://yesode.com/api/health`, and `301` redirects from `/pt/ferramentas/*` to `https://labs.yesode.com/*`.
5. **Harden Console Host Guard**
   - Set `OBSERVATORY_ENFORCE_CONSOLE_HOST=true` on `yesode-console` and redeploy.
   - Confirm `adminHandler` and `sendInviteHandler` accept `console.yesode.com` and reject other hosts with `403`.
   - Enable `yesode-labs` and `yesode-console` (`is_enabled = TRUE`) in Observatory settings.
6. **Decommission Legacy Routes (Post-Soak)**
   - Only after 7+ days of clean production metrics, schedule removal of legacy monolithic root routes and `admin.yesode.com` if no longer needed.

---

## 3. Rollback Procedure

If any regression occurs during cutover:
1. Set `OBSERVATORY_ENFORCE_CONSOLE_HOST=false` (if already enabled) on `yesode-console`.
2. Reassign `yesode.com` / `yesode.com.br` back to the legacy monolithic Vercel project (which remains intact on `main`).
3. Leave `labs.yesode.com` and `console.yesode.com` DNS untouched or pause redirects while investigating logs in Neon/Vercel.
