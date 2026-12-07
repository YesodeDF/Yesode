# Fase 6 — Automação Engenharia-SEO, Portal Autorizado, Labs Público e Escala Comercial

- **Pré-requisito:** Aprovação do **Gate de 5 perguntas** + validação prática do serviço de SEO técnico em projetos reais (internos e/ou clientes piloto).
- **Nota de escopo:** A abertura básica de **GitHub Issue** já foi entregue na Fase 2 (MVP). A Fase 6 foca em automação avançada de CI/PRs, relatórios recorrentes, exposição segura no Portal, ferramentas públicas de aquisição no Labs e preparação comercial SaaS.
- **Critério de aceite da fase:** CI Quality Gate unificado a `packages/seo-core` bloqueia apenas regressões críticas objetivas pré-deploy, webhooks disparam re-crawl de verificação pós-deploy, clientes autorizados acessam somente seus recursos no Portal (com testes BOLA/IDOR) e ferramentas públicas do Labs operam isoladas sem importar módulos do Console.

---

## 1. Automação Engenharia-SEO (Draft PRs, CI Quality Gate e Re-crawl Pós-Deploy)

1. **Draft Pull Requests Assistidos (nunca auto-merge em produção):**
   - Para correções estruturadas e determinísticas (ex.: `robots.txt`, redirects em `vercel.json`, `canonical`/`hreflang`, metadados), gerar **Draft PR** com diff limpo para revisão humana obrigatória.
2. **CI Quality Gate Pré-Deploy (Unificando `scripts/verify-seo.ts` com `packages/seo-core`):**
   - Executar o Rule Engine de `packages/seo-core` via CLI / GitHub Action contra o build estático prerenderizado ou URL de Preview verificável.
   - **Regra de bloqueio responsável:** bloquear merge/deploy **exclusivamente** por **erros técnicos críticos e objetivos (`classification = 'error'`)** — ex.: HTML inicial vazio em rota pública, `noindex` acidental em rota `public + indexable`, loop de redirect, soft 404 em rota inexistente, JSON-LD sintaticamente quebrado.
   - **Nunca** bloquear deploy por avisos/oportunidades heurísticas (`title > 60`, `description > 155`, contagem de palavras) nem por testes instáveis de rede externa.
3. **Webhooks e Re-crawl Pós-Deploy:**
   - Ao concluir deploy de produção, disparar re-crawl focalizado nas `affected_urls` congeladas das tarefas em `Fixed`, aplicando a regra rigorosa de cobertura completa para promover a `Verified`.

---

## 2. Relatórios Recorrentes & Alertas de Regressão

- Rastreamentos agendados por propriedade (diário/semanal) com geração automática de relatório diff.
- Alertas por e-mail (via Resend com cooldown e orçamento, reutilizando o padrão de `AlertDispatcherService.ts`) apenas para regressões críticas: perda de indexabilidade, mudança inesperada de `canonical`/`robots.txt`/`sitemap.xml`, picos de HTTP 4xx/5xx ou soft 404 e quedas relevantes de tráfego orgânico.

---

## 3. Exposição Controlada no Portal (`portal.yesode.com`)

Seguindo [ADR-002](../adr/ADR-002-portal-data-isolation.md), **um boolean simples (`shared_with_portal`) sozinho não é política de autorização**.
- **Modelo de autorização granular (`apps/console/database/search-intelligence/305_seo_portal_grants.sql`):**
  - Tabela `seo_portal_grants` (`id`, `company_id`, `property_id`, `resource_type` [`property_summary | report | task`], `resource_id`, `granted_by_admin_id`, `revoked_at`, `created_at`).
  - Toda consulta em `apps/portal/src/http/portalApiHandler.ts` valida server-side o conjunto explícito:
    `(company_id do usuário autenticado via PortalAuthGuard) + (property_id pertencente à company_id) + (grant ativo em seo_portal_grants para o resource_id)`.
  - Operador `admin+` no Console concede ou revoga visibilidade explicitamente por relatório/tarefa.
- **Escopo no `apps/portal`:**
  - Visão somente leitura das dimensões disponíveis, diff entre auditorias, andamento das tarefas (`Planned → In Progress → Fixed → Verified`) e download dos relatórios autorizados (via URL assinada temporária de 5 min no R2, padrão [ADR-004](../adr/ADR-004-portal-private-storage.md)).
- **Testes obrigatórios de BOLA/IDOR:** provar em `tests/integration/phase4-portal-e2e.test.ts` (ou suíte dedicada) que a Organização A jamais acessa propriedades, snapshots, tarefas ou relatórios da Organização B, nem manipula IDs diretos na API.

---

## 4. Utilitários Públicos no Labs (`labs.yesode.com`)

Somente após estabilidade interna e limites rígidos de custo/segurança:
- Publicar utilitários leves importando **exclusivamente `packages/seo-core`** (zero import de `apps/console`, zero acesso ao banco interno — verificado por `tests/integration/phase2-boundaries.test.ts`), sempre protegidos por `SsrfUrlGuard` (DNS pinning + `ipaddr.js`) e rate-limit por IP (`InMemoryRateLimiter` / Upstash):
  1. `SEO Meta Checker`
  2. `Sitemap Inspector`
  3. `Robots.txt Validator`
  4. `Redirect Checker`
  5. `Structured Data Validator`
  6. `Website SEO Quick Audit` (1 URL, com CTA natural para diagnóstico técnico da Yesode)

---

## 5. Gate Comercial para Eventual SaaS (Não Construir Antes de Validar)

Antes de investir em multi-tenancy completo e billing SaaS, comprovar objetivamente:
- Precisão de detecção validada (baixa taxa de falsos positivos) na Yesode e em clientes piloto do serviço de SEO técnico.
- Custo por auditoria previsível e margem saudável (worker isolado + R2 + APIs externas).
- Verificação automatizada de propriedade de domínio (`DNS TXT` / `meta tag`) + container isolado com egress proxy auditados contra abuso/SSRF.

Quando aprovado:
- Enforcement estrito de `organization_id` em todas as queries/repositórios (ou RLS).
- Planos e cotas por organização (propriedades, páginas/mês, crawls JS, prompts de IA, créditos de keywords).
- Integração futura de **Conversão Comercial** (analytics + eventos de conversão + CRM) como 7ª dimensão completa.
- Página comercial e documentação pública em `yesode.com`.

---

## 6. Verificação e Critérios de Aceite da Fase 6

- [ ] Migração `305_seo_portal_grants.sql` validada em `@electric-sql/pglite` e Neon Postgres.
- [ ] CI Quality Gate falha em regressões críticas objetivas (`classification = 'error'`) e **não** falha em heurísticas/oportunidades.
- [ ] Draft PR criado via GitHub sem nunca alterar produção automaticamente; webhook pós-deploy valida transição `Fixed → Verified`.
- [ ] Testes BOLA/IDOR no Portal comprovam isolamento completo por `company_id + property_id + resource_type + resource_id`.
- [ ] Utilitários públicos do Labs passam por testes de SSRF (DNS pinning), rate-limiting e `phase2-boundaries.test.ts`.
- [ ] Relatórios recorrentes e alertas operam com cooldown e controle de custo.
