# ADR-006 — Arquitetura Modular do Monorepo, Bounded Contexts e Guardrails

- **Status:** Aceito (em execução incremental — Fases 0 a 7)
- **Data:** 2026-12-08
- **Referência:** [yesode-architecture-review-and-implementation-plan.md](file:///d:/Repos/Yesod/docs/yesode-architecture-review-and-implementation-plan.md)

---

## 1. Decisão

Manter o monorepo com **4 aplicações independentes** (`apps/site`, `apps/labs`, `apps/console`, `apps/portal`) e pacotes compartilhados coesos (`packages/shared`, `packages/seo-core`), organizando internamente os módulos de negócio por **Bounded Contexts** com direção de dependência explícita:

```text
Presentation -> Application -> Domain
Infrastructure -> Application ports / Domain contracts
Bootstrap -> Presentation + Application + Infrastructure
Domain -X-> Application / Infrastructure / Frameworks
```

---

## 2. Mapa de Bounded Contexts e Ownership de Dados

| Contexto | App | Ownership de Dados (Schema / Tabelas) | Responsabilidade Principal |
| --- | --- | --- | --- |
| **Marketing & Lead Capture** | `apps/site` | Sem banco direto (envia via gateway HMAC para Console) | Páginas institucionais, SEO SSR e captação/validação de leads |
| **Labs Tools** | `apps/labs` | Stateless / client-side | Utilitários públicos (Pix QR, Media Downloader, Sticker, Observatory Demo) |
| **Identity & Access** | `apps/console` | `observatory.admin_users`, `admin_sessions`, `internal_os.user_roles` | Autenticação admin, 2FA TOTP, RBAC e proteção de sessão |
| **Customer Relationship (CRM)** | `apps/console` | `internal_os.leads`, `companies`, `contacts`, `opportunities`, `opportunity_stage_history` | Funil comercial, triagem de leads, estágios de oportunidade e conversão |
| **Finance** | `apps/console` | `internal_os.receivables`, `payables`, `financial_transactions` | Contas a receber/pagar, liquidação, estorno e integridade monetária |
| **Project Delivery** | `apps/console` | `internal_os.contracts`, `projects`, `project_tasks`, `project_updates` | Entrega de projetos, tarefas, milestones e updates |
| **Meetings** | `apps/console` | `internal_os.meetings` | Agendamento, participantes e follow-ups |
| **Client Portal Management & Portal** | `apps/console` + `apps/portal` | `internal_os.portal_invites`, `portal_users`, `portal_sessions`, `deliverables`, `client_requests` | Convites, autenticação externa, entregáveis e solicitações isoladas por `company_id` |
| **Observability** | `apps/console` | `observatory.*` + Upstash Redis | Telemetria, health checks, incidentes e alertas |
| **Search Intelligence** | `apps/console` + `packages/seo-core` | `seo_intelligence.*` + Cloudflare R2 | Crawler SSRF-safe, Rule Engine determinístico, Action Center e relatórios |

---

## 3. Regras Permanentes de Dependência (ESLint + CI)

1. **`domain/`** não importa `application/`, `infrastructure/`, `presentation/`, React, Vercel, Neon, Upstash, Resend ou Playwright.
2. **`application/`** depende apenas de `domain/` e interfaces (`ports`), nunca de drivers concretos (`@neondatabase/*`, `@upstash/*`, `resend`, React, `@vercel/node`).
3. **`apps/site`**, **`apps/labs`**, **`apps/console`** e **`apps/portal`** nunca importam código fonte uns dos outros; integrações cross-app usam contratos HTTP autenticados.
4. Operações multi-escrita usam obrigatoriamente **`UnitOfWork`** transacional.

---

## 4. Architecture Decision Log (Exceções Temporárias)

| Item | Localização Atual | Motivo da Exceção | Condição de Remoção |
| --- | --- | --- | --- |
| `ObservatoryContainer` em `application/` | `apps/console/src/observatory/application/ObservatoryContainer.ts` | Composition root legado antes da criação de `bootstrap/` | Mover para `apps/console/src/bootstrap/` na **Fase 5** |
| `InMemoryPortalStorageProvider` | `apps/portal/src/http/portalApiHandler.ts` | Placeholder anterior à integração R2 | Substituir por `R2PortalStorageProvider` fail-closed na **Fase 4** |
| `SiteRoutes.ts` com rotas Labs em `shared` | `packages/shared/src/i18n/SiteRoutes.ts` | Herança da separação Site/Labs | Separar para `apps/site` e `apps/labs` na **Fase 7** |
