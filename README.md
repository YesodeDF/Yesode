# Yesode — Engineering Business Forward

Monorepo da **Yesode** composto por 4 aplicações independentes e pacotes compartilhados:

- `apps/site` (`yesode.com`): site institucional SSR, guias técnicos e captação de leads (`/api/leads`).
- `apps/labs` (`labs.yesode.com`): ferramentas públicas client-side e serverless (Pix QR, Media Downloader, Sticker Maker, Observatory Demo).
- `apps/console` (`console.yesode.com`): operação interna (CRM, Financeiro, Projetos, Reuniões, Portal Management, Observatory e Search Intelligence).
- `apps/portal` (`portal.yesode.com`): portal autenticado de clientes (Magic Link, entregáveis e solicitações isoladas por empresa).
- `packages/shared`: tema, UI kit, i18n, telemetria, segurança HTTP e helpers de mídia R2 (`@yesode/shared/*`).
- `packages/seo-core`: núcleo puro de crawler, guarda SSRF, Rule Engine e políticas de SEO (`@yesode/seo-core`).

> **Nota histórica:** documentos antigos em `docs/` que citam `src/modules/*` referem-se à estrutura anterior à separação do monorepo. A arquitetura alvo vigente está documentada em [ADR-006](file:///d:/Repos/Yesod/docs/adr/ADR-006-monorepo-ddd-clean-architecture.md).

---

## Stack Principal

- **Frontend:** React 19, TypeScript, Vite (`rolldown-vite`), React Router v7, PrimeReact, Tailwind CSS v4, SCSS, `i18next`
- **Backend / Serverless:** Vercel Node ESM (`api/*.js` empacotados via `scripts/bundle-api.ts` com `esbuild`)
- **Dados & Storage:** Neon Postgres (`@neondatabase/serverless`), Upstash Redis (`@upstash/redis`), Cloudflare R2 (SigV4 + WebP via `sharp`), Resend, Playwright

---

## Scripts Principais

```bash
pnpm run check:i18n          # Valida paridade de chaves entre pt, en e es
pnpm run typecheck           # Executa tsc --noEmit em todos os pacotes e apps
pnpm run build:apps          # Gera bundles de API, sitemaps, builds Vite/SSR, prerender e verify:seo
pnpm run test                # Executa toda a suíte de testes de integração (tests/integration/*.test.ts)
pnpm run lint                # Executa ESLint com regras de fronteira arquitetural
pnpm run r2:test             # Valida PUT/GET/DELETE WebP no Cloudflare R2
pnpm run media:upload        # Comprime imagens para WebP e envia para o Cloudflare R2
pnpm run seo:worker          # Executa o worker do Yesode Search Intelligence
pnpm run migrate:observatory # Aplica migrações do Observatory no Neon Postgres
```
