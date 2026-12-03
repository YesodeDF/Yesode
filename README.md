# Yesode — Engineering Business Forward

Plataforma digital da **Yesode**, combinando aquisição B2B (Enterprise e Business), utilitários públicos do **Yesode Labs**, telemetria operacional (**Observatory**) e gestão de reuniões e leads.

---

## Arquitetura do Monorepo

| Módulo (`src/modules/`) | Responsabilidade |
|---|---|
| `marketing` | Páginas institucionais, jornadas comerciais (`Enterprise`, `Business`, `Cases`), serviços dedicados, guias técnicos (`Insights`), rotas i18n (`pt`, `en`, `es`) e páginas legais |
| `free-tools` | Utilitários client-side e serverless do Yesode Labs: Gerador/Decodificador QR Code Pix EMV®, Downloader de Mídia e Criador de Figurinhas WhatsApp (WebP 512×512) |
| `leads` | Validação de e-mail corporativo, proteção anti-bot e gateway de envio de oportunidades |
| `meetings` | Convites e agendamento administrativo com sanitização HTML |
| `observatory` | Telemetria em borda (Upstash Redis), persistência (Neon Postgres), health checks programados, incidentes, alertas via Resend e autenticação dual-token (`JWT HS256` + refresh rotation) |
| `security` | Guards de autenticação, proteção de hostname administrativo, CORS, rate limiting, resolução de IP e sanitização |

---

## Stack Principal

- **Frontend:** React 19, TypeScript, Vite (`rolldown-vite`), React Router v7, PrimeReact, Tailwind CSS v4, SCSS, `i18next`
- **Backend / Serverless:** Vercel Node ESM (`api/*.js` empacotados via `esbuild`), Express (`server.ts` para desenvolvimento local)
- **Dados & Infra:** Neon Postgres (`@neondatabase/serverless`), Upstash Redis (`@upstash/redis`), Resend, Playwright

---

## Scripts Principais

```bash
pnpm run dev          # Vite + servidor Express local (tsx watch server.ts)
pnpm run check:i18n   # Valida paridade de chaves entre pt, en e es
pnpm run build        # Bundle API, i18n, sitemap, tsc, vite build, prerender e verify:seo
pnpm run verify:seo   # Auditoria automatizada de headings, canonicals, hreflang e duplicatas
pnpm run lint         # ESLint no projeto
```

### Testes

```bash
node --experimental-strip-types --test tests/integration/*.test.ts
npx playwright test
```

---

## Governança e Segurança

- Documentação pública descreve arquitetura e variáveis de ambiente sem expor segredos ou inventário operacional interno.
- Variáveis sensíveis (`DATABASE_URL`, `UPSTASH_REDIS_REST_*`, `OBSERVATORY_SESSION_SECRET`, `OBSERVATORY_CRON_SECRET`, `RESEND_API_KEY`) são gerenciadas exclusivamente fora do repositório.
