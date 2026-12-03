# Yesode Phase 2 — Entrega 0: Auditoria e Inventário Pré-Implementação

**Data:** 2026-12-03  
**Base de código:** `main` (`3791680`) após Stage 1 (PR #12) e doc inicial da Fase 2 (PR #13)  
**Escopo:** inventário completo de rotas, APIs, variáveis de ambiente, acoplamentos internos e baseline antes da separação em `apps/site`, `apps/labs` e `apps/console`.

---

## 1. Inventário de Rotas React (`src/`)

### 1.1 Rotas Públicas Institucionais → Dono: `apps/site` (`yesode.com`)
Todas sob `/:lang` (`pt`, `en`, `es`) em [MarketingRoutes.tsx](file:///d:/Repos/Yesod/src/modules/marketing/presentation/MarketingRoutes.tsx) e [SiteRoutes.ts](file:///d:/Repos/Yesod/src/modules/marketing/domain/SiteRoutes.ts) (**54 URLs canônicas**):

| Grupo | Rotas atuais (`/:lang/...`) | Qtd URLs (3 idiomas) |
|---|---|---:|
| Home | `/:lang` | 3 |
| Jornadas & Cases | `/:lang/enterprise`, `/:lang/business`, `/:lang/{cases,case-studies,casos-de-estudio}` | 9 |
| Serviços B2B (6) | `/:lang/{servicos,services,servicios}/{modernization,integration,automation,architecture,custom_software,devops}` | 18 |
| Insights Hub + 5 Guias | `/:lang/insights`, `/:lang/insights/<5-slugs>` | 18 |
| Legais | `/:lang/{politica-de-privacidade,privacy-policy,politica-de-privacidad}`, `/:lang/{termos-de-uso,terms-of-use,terminos-de-uso}` | 6 |
| Redirects internos | `/home`, `/home/*` → `/pt` (permanente em `vercel.json` + `<Navigate>` em `MarketingRoutes.tsx`) | — |

### 1.2 Rotas de Ferramentas (a extrair de `MarketingRoutes.tsx`) → Dono: `apps/labs` (`labs.yesode.com`)
Total atual indexado: **12 URLs canônicas + 1 alias legado** (`vercel.json` + `MarketingRoutes.tsx`):

| URL atual em `yesode.com` | Destino canônico em `labs.yesode.com` | Redirect `301` no Site |
|---|---|---|
| `/pt/ferramentas` | `https://labs.yesode.com/pt` | Sim |
| `/pt/ferramentas/gerador-qr-code-pix` | `https://labs.yesode.com/pt/pix` | Sim |
| `/pt/ferramentas/baixar-videos-youtube-redes-sociais` | `https://labs.yesode.com/pt/media` | Sim |
| `/pt/ferramentas/criar-figurinha-whatsapp` | `https://labs.yesode.com/pt/sticker` | Sim |
| `/en/tools` | `https://labs.yesode.com/en` | Sim |
| `/en/tools/qr-code-pix-generator` | `https://labs.yesode.com/en/pix` | Sim |
| `/en/tools/youtube-social-video-downloader` | `https://labs.yesode.com/en/media` | Sim |
| `/en/tools/whatsapp-sticker-maker` | `https://labs.yesode.com/en/sticker` | Sim |
| `/en/tools/media-downloader` *(alias legado)* | `https://labs.yesode.com/en/media` | Sim |
| `/es/herramientas` | `https://labs.yesode.com/es` | Sim |
| `/es/herramientas/generador-codigo-qr-pix` | `https://labs.yesode.com/es/pix` | Sim |
| `/es/herramientas/descargar-videos-youtube-redes-sociales` | `https://labs.yesode.com/es/media` | Sim |
| `/es/herramientas/crear-stickers-whatsapp` | `https://labs.yesode.com/es/sticker` | Sim |

*Nova rota pública planejada para o Labs (Fase 2):* `/:lang/observatory` (showcase/demo 100% client-side, sem acesso ao Console).

### 1.3 Rotas Privadas / Administrativas → Dono: `apps/console` (`console.yesode.com`)
Atualmente em [App.tsx](file:///d:/Repos/Yesod/src/app/App.tsx) e [AdminRoutes.tsx](file:///d:/Repos/Yesod/src/modules/observatory/presentation/AdminRoutes.tsx):

| Rota atual | Rota destino no Console | Observação |
|---|---|---|
| `/login` | `/login` | Autenticação; pós-login redireciona para `/monitoring` |
| `/admin` | `/monitoring` | Overview/Dashboard (ou `/` redirecionando para `/monitoring`) |
| `/admin/monitoring` | `/monitoring` | Observatory (overview, saúde, analytics, erros, incidentes, settings) |
| `/admin/meetings` | `/meetings` | Convites de reunião (`MeetingInvitePage`) |
| `/admin/invite` *(link quebrado em `Header.tsx:209`)* | `/meetings` | Corrigir removendo links admin do `Header.tsx` no Site |

---

## 2. Inventário de Endpoints API (`scripts/bundle-api.ts` + `vercel.json`)

| Endpoint público / rewrite | Handler TypeScript (`src/`) | Bundle atual (`api/`) | Dono na Fase 2 | Auth / Proteção |
|---|---|---|---|---|
| `GET /api/health` | `observatory/infrastructure/http/healthHandler.ts` | `api/health.js` | **Todos (1 por app)** | Público; reportar identidade própria do deployment |
| `POST /api/leads` | `leads/infrastructure/http/leadsHandler.ts` | `api/leads.js` | **`apps/site`** | Público com `BotTrapValidator`, `InMemoryRateLimiter` e `CorsPolicy` |
| `GET/POST /api/media-info` *(rewrite `/api/tools/media-info`)* | `free-tools/media-downloader/infrastructure/http/mediaInfoHandler.ts` | `api/media-info.js` | **`apps/labs`** | Público com `InMemoryRateLimiter` e `CorsPolicy` |
| `GET/POST /api/media-download` *(rewrite `/api/tools/media-download`)* | `free-tools/media-downloader/infrastructure/http/mediaDownloadHandler.ts` | `api/media-download.js` | **`apps/labs`** | Público com `InMemoryRateLimiter` e `CorsPolicy` |
| `GET/POST /api/observatory/collect` | `observatory/infrastructure/http/collectHandler.ts` | `api/observatory/collect.js` | **`apps/console`** | Ingestão pública controlada (`CollectTokenManager`, `SERVICE_ORIGINS`, dedup, rate limit, Zod) |
| `POST /api/observatory/events` | `observatory/infrastructure/http/eventsHandler.ts` | `api/observatory/events.js` | **`apps/console`** | Server-to-server HMAC (`HmacRequestVerifier`) |
| `/api/observatory/admin` *(rewrite → `ops?route=admin`)* | `observatory/infrastructure/http/opsHandler.ts` (`handleAdmin`) | `api/observatory/ops.js` | **`apps/console`** | `AdminCookieSessionManager` + `AdminHostGuard` (dividir em `adminHandler.ts` na Entrega 5) |
| `/api/observatory/cron` *(rewrite → `ops?route=cron`)* | `observatory/infrastructure/http/opsHandler.ts` (`handleCron`) | `api/observatory/ops.js` | **`apps/console`** | Bearer `OBSERVATORY_CRON_SECRET` + bloqueio em Preview (dividir em `cronHandler.ts` na Entrega 5) |
| `POST /api/send-invite` | `meetings/infrastructure/http/sendInviteHandler.ts` | `api/send-invite.js` | **`apps/console`** | `AdminAuthGuard` + `AdminHostGuard` + `verifyOriginForMutation` |

---

## 3. Inventário Completo de Variáveis de Ambiente

Todas as leituras de `process.env.*` e `import.meta.env.*` encontradas no repositório:

| Variável | Onde é lida | Dono(s) | Escopo Vercel |
|---|---|---|---|
| `RESEND_API_KEY` | `leadsHandler.ts`, `ResendEmailNotificationAdapter.ts`, `sendInviteHandler.ts` | **Site** (leads) e **Console** (alertas/convites) | Production (Preview: chave de teste ou mock) |
| `YTDLP_COOKIES_FILE` | `YtDlpExtractorService.ts` | **Labs** | Opcional (runtime local/mídia) |
| `DATABASE_URL`, `OBSERVATORY_DATABASE_URL`, `POSTGRES_URL`, `POSTGRES_PRISMA_URL`, `NEON_DATABASE_URL`, `STORAGE_DATABASE_URL`, `STORAGE_POSTGRES_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL_NON_POOLING` | `ObservatoryContainer.ts`, `healthHandler.ts` | **Console** (somente) | Production (Preview: banco isolado ou vazio) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `KV_REST_API_URL`, `KV_REST_API_TOKEN` | `ObservatoryContainer.ts` | **Console** (somente) | Production (Preview: Redis separado ou in-memory) |
| `OBSERVATORY_SESSION_SECRET` | `AdminCookieSessionManager.ts` | **Console** (somente) | Production (Preview: segredo de teste) |
| `OBSERVATORY_CRON_SECRET`, `CRON_SECRET` | `opsHandler.ts` | **Console** (somente) | Production |
| `OBSERVATORY_SETUP_TOKEN` | `opsHandler.ts` | **Console** (somente) | Production (bootstrap) |
| `OBSERVATORY_VISITOR_SECRET`, `OBSERVATORY_COLLECT_TOKEN_MODE` | `IngestBrowserTelemetryUseCase.ts`, `collectHandler.ts` | **Console** (somente) | Production / Preview |
| `OBSERVATORY_HMAC_KEYS_JSON` | `HmacRequestVerifier.ts` | **Console** (somente) | Production |
| `OBSERVATORY_ALERT_FROM`, `OBSERVATORY_ALERT_TO` | `AlertDispatcherService.ts` | **Console** (somente) | Production |
| `OBSERVATORY_ENFORCE_CONSOLE_HOST`, `ADMIN_ALLOWED_HOSTS`, `ALLOW_PREVIEW_ADMIN` | `AdminHostGuard.ts`, `sendInviteHandler.ts` | **Console** (somente) | Production (staged `false` até cutover) / Preview (`false`) |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | `sendInviteHandler.ts` (fallback SMTP) | **Console** | Opcional |
| `YESODE_BASE_URL`, `LABS_BASE_URL`, `MOVEN_BASE_URL`, `SEE_YOU_BASE_URL`, `WEDDING_BASE_URL` | `collectHandler.ts`, `CorsPolicy.ts`, `NeonHttpPostgresAdapter.ts`, `AlertDispatcherService.ts` | **Console** / **Site** (CORS) | Production / Preview |
| `VITE_OBSERVATORY_COLLECT_URL`, `VITE_OBSERVATORY_ENABLED` | `observatoryClient.ts` | **Site** e **Labs** (públicas de build) | Production / Preview (URL do Console, **sem segredos**) |
| `VITE_GSC_VERIFICATION` | `vite.config.ts` | **Site** (e opcional Labs) | Production |
| `PRERENDER_FORCE_FALLBACK` | `scripts/prerender.ts` | **Site** / **Labs** (build script) | CI / Teste |
| `VERCEL`, `VERCEL_ENV`, `VERCEL_GIT_COMMIT_SHA`, `GITHUB_SHA`, `NODE_ENV`, `PORT`, `NEW_ADMIN_PASSWORD` | Runtime Vercel/Node/CLI | Plataforma / Scripts | Automático Vercel |

---

## 4. Acoplamentos Identificados no Código Atual (a quebrar nas Entregas 1–5)

1. **Entry point único (`src/app/main.tsx` + `src/app/App.tsx`):** monta `AuthProvider` e `SecretLoginModal` globalmente, disparando `GET /api/observatory/admin?action=session` em toda visita pública.
2. **Cabeçalho institucional acoplado (`Header.tsx`):** importa `useAuth()` e renderiza links `/admin`, `/admin/monitoring`, `/admin/invite` (este último inexistente) e intercepta clique no logo para abrir `SecretLoginModal`.
3. **Domínio de rotas misto (`SiteRoutes.ts`):** agrupa rotas de Site (`STRATEGIC_SLUGS`, `SERVICE_SLUGS`, `INSIGHT_SLUGS`, `LEGAL_SLUGS`) e Labs (`TOOL_HUB_SEGMENTS`, `TOOL_SLUGS`) no mesmo arquivo.
4. **Locales monolíticos (`src/shared/i18n/locales/{pt,en,es}.json`):** concentram traduções de Site, Labs (`tools.*`) e Console (`admin.*`) em um único JSON por idioma.
5. **Handler dual (`opsHandler.ts`):** concentra `handleAdmin` e `handleCron` no mesmo endpoint físico `api/observatory/ops.js` via rewrite.

---

## 5. Baseline Reproduzível (`main` @ `3791680`)

- `node --experimental-strip-types --test tests/integration/*.test.ts`: **24/24 passaram** (`0` falhas).
- `pnpm run build` (`bundle-api`, `check:i18n`, `generate-sitemap`, `tsc -b`, `vite build`, `prerender`, `verify:seo`): **passou** (`1247` chaves i18n, `66` URLs no sitemap).
- `PRERENDER_FORCE_FALLBACK=1` + `verify:seo`: **passou** (`66/66` URLs).
- **Configuração atual Vercel:** projeto único `yesode` (`prj_fU8NHpQJ6xLMlZyxjftLZqVF9XoO`), Production Branch `main`, domínios existentes `yesode.com`, `yesode.com.br`, `admin.yesode.com` preservados.
