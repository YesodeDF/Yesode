# ADR-005: Arquitetura da Plataforma Yesode Search Intelligence

- **Status:** Aprovado para Implementação (Fase 0 — Fundação)
- **Data:** 2026-12-07
- **Relacionado:** [ADR-001](./ADR-001-internal-os-database.md), [ADR-002](./ADR-002-portal-data-isolation.md), [ADR-004](./ADR-004-portal-private-storage.md), [execucao.md](../search-intelligence/execucao.md)

---

## 1. Superfície Inicial e Empacotamento de API (`console.yesode.com/seo`)
- **Decisão:** Implementar o Yesode Search Intelligence como módulo dentro de `apps/console` (`/seo/*`), sem criar uma 5ª aplicação ou novo domínio inicialmente.
- **API consolidada (respeito ao limite de funções Vercel):** Toda a API do módulo no Console será exposta por **uma única função serverless consolidada** `apps/console/api/seo.js` (empacotada via `scripts/bundle-api.ts` a partir de `apps/console/src/seo/infrastructure/http/seoApiHandler.ts`), com rewrite `{ "source": "/api/seo/:path*", "destination": "/api/seo" }` em `apps/console/vercel.json`. Isso mantém o Console em 9 funções (abaixo do teto de 12 do plano Hobby), seguindo o mesmo padrão de `apps/console/api/internal/os.js` e `apps/portal/api/portal/index.js`.
- **Núcleo puro compartilhável (`packages/seo-core`):** Extratores HTML/robots/sitemap/JSON-LD, `SsrfUrlGuard`, `UrlDiscoveryPolicy`, `SnapshotSanitizer`, `SeoIssueCatalog` e avaliadores puros de regras ficam em `packages/seo-core` (zero dependência de DB, Auth, React ou Playwright). Isso permite reuso limpo no Console, no Crawler Worker, no CI Quality Gate (`scripts/verify-seo.ts`) e futuramente nos utilitários públicos do Labs sem violar as fronteiras verificadas por `tests/integration/phase2-boundaries.test.ts`.
- **Identidade e RBAC existentes:** Reutilizar `AdminAuthGuard` (cookies `__Host-yesode_access` / `__Secure-yesode_refresh`, scrypt, TOTP 2FA), `AuthorizationGuard` com os papéis reais de `internal_os.roles` (**`owner`**, **`admin`**, **`member`**, **`viewer`**) e `AuditLogService`.

## 2. Banco de Dados: Schema `seo_intelligence`, Numeração `301..3xx` e Evolução Incremental
- **Decisão:** Criar o schema PostgreSQL `seo_intelligence` no cluster Neon existente, isolando o domínio de SEO dos schemas `public` (Observatory), `internal_os` (CRM/Finance/Projects) e `client_portal` (Portal).
- **Convenção de migrações do monorepo:** Alinhar à numeração já adotada (`001..006` Observatory, `101..108` Internal OS, `201..208` Portal), posicionando as migrações em `apps/console/database/search-intelligence/`:
  - `301_seo_intelligence_mvp.sql` (Fase 0 — apenas tabelas do MVP)
  - `302_seo_performance_tables.sql` (Fase 3 — somente após gate)
  - `303_seo_keywords_competitors.sql` (Fase 4 — somente após gate)
  - `304_seo_content_ai_tables.sql` (Fase 5 — somente após gate)
  - `305_seo_portal_grants.sql` (Fase 6 — somente após gate)
- **Bootstrap e testes rápidos:** Fornecer `SeoSchemaBootstrap.ts` idempotente e validar migrações tanto em `@electric-sql/pglite` (CI rápido) quanto em Neon Postgres.
- **Desacoplamento entre domínios:** `seo_properties.company_id` é armazenado como **UUID lógico sem chave estrangeira física** para `internal_os.companies`. A integridade referencial é validada na aplicação e em testes.
- **Extração futura realista:** Migrar `seo_intelligence` para outro banco exigirá migração de dados, papéis/permissões, segredos, backups e configuração de conexão — não apenas trocar a connection string.
- **Proveniência obrigatória:** Todo registro de métrica/evidência armazena `source` (`yesode_crawler`, `gsc`, `bing_rest`, `crux`, `lighthouse`, `dataforseo`, `ai_sample`, etc.) e `collected_at`.

## 3. Processamento Assíncrono, Fila `SKIP LOCKED` e Runtime do Worker
- **Decisão de fila para o MVP:** Utilizar **PostgreSQL (`FOR UPDATE SKIP LOCKED`)** no Neon já existente, sem introduzir Redis/BullMQ ou infraestrutura extra no MVP.
- **Frontier persistente por URL:** Tabela `seo_crawl_frontier` com `UNIQUE (crawl_run_id, normalized_url)`, `depth`, `status` (`pending | processing | completed | failed | skipped`), `attempt_count`, `next_attempt_at`, `lease_owner`, `lease_expires_at`, `discovered_by` e `last_error`.
- **Proteção contra auto-DoS:** Índice parcial único em `seo_crawl_runs (property_id) WHERE status IN ('queued', 'running')` impedindo dois crawls simultâneos na mesma propriedade.
- **Por que não rodar o crawler inteiro em função serverless Vercel:** Embora funções Node.js/Python na Vercel (Pro/Enterprise, desde 15/06/2026) suportem até 30 minutos, um crawler confiável exige **persistência de frontier, retomada pós-falha, controle de concorrência por host, isolamento de navegador (Playwright) e governança de processamento**.
- **Topologia concreta de execução do Worker (`apps/console/worker/seo/`):**
  - **Desenvolvimento/CI:** execução direta via `pnpm run seo:worker -- --once` contra Neon ou PGlite.
  - **MVP em Produção (apenas propriedades próprias `*.yesode.com`):** disparo via GitHub Actions `workflow_dispatch` / schedule (`.github/workflows/seo-crawler-worker.yml`, mesmo padrão de `observatory-scheduler.yml`) com allowlist estrita de domínios próprios e credenciais mínimas (`DATABASE_URL` + `R2_*` apenas do schema/bucket de SEO).
  - **Domínios externos de clientes (pré-requisito obrigatório antes de ativar Playwright externo):** container dedicado (ex.: Fly.io Machines / Cloud Run Jobs) em rede isolada sem acesso à rede interna, sem segredos administrativos do Console e com **egress proxy / firewall** obrigatório.
- **Contrato do Worker:** heartbeat + renovação de lease (`lease_expires_at`), recuperação automática de leases expirados, timeout por URL e por run, retry com backoff exponencial até estado terminal `failed`, concorrência global e por host, e cancelamento cooperativo.

## 4. Segurança Anti-SSRF Completa (HTTP + Playwright) desde a Fase 0
- **HTTP Fetcher:**
  - Aceitar apenas `http:`/`https:` em portas padrão (`80`/`443`), sem credenciais embutidas na URL.
  - Usar biblioteca confiável de classificação de IPs (`ipaddr.js`) permitindo **exclusivamente** IPs `unicast` globais (bloqueando loopback, RFC1918, link-local, CGNAT, metadata `169.254.169.254`, multicast, IPv4-mapped IPv6 apontando para faixas privadas, ULA `fc00::/7`, etc.).
  - **DNS Pinning (OWASP):** resolver DNS, validar os IPs retornados e conectar diretamente ao IP validado preservando `Host`, SNI e validação de certificado TLS (eliminando DNS rebinding / TOCTOU).
  - Revalidar em **cada hop** de redirect (`redirect: 'manual'`, máx. 10 hops) e impor limites rígidos de bytes, content-types e timeouts de conexão/leitura.
- **Playwright (Sub-recursos):**
  - Em domínios próprios (MVP): interceptação `page.route` bloqueando esquemas não-HTTP(S), WebSockets internos, IPs não globais e metadados de cloud.
  - Em qualquer domínio externo de cliente: **obrigatório** container isolado sem acesso à rede interna + egress proxy/firewall aplicando a política anti-SSRF em todos os sub-recursos (`iframe`, `fetch`, `XHR`, scripts, CSS, imagens, WebSockets e redirects de sub-recursos).
- **Autorização e Segredos:**
  - Domínios externos exigem autorização registrada (`dns_txt`, `meta_tag` ou aprovação auditada por `owner`).
  - Credenciais OAuth/API/GitHub criptografadas em repouso com AES-256-GCM (reutilizando o padrão criptográfico de `TotpService.ts`), nunca expostas em logs ou respostas HTTP.

## 5. Política de Acesso e Indexação por Rota (Duas Dimensões)
- **Decisão:** Duas dimensões ortogonais como padrão da propriedade, sobrescrevíveis por caminho em `seo_property_route_policies`:
  - **Acesso (`access_policy`):** `public | authenticated | restricted`
  - **Indexação esperada (`expected_indexation`):** `indexable | noindex | not_applicable`
- **Exemplos:** `yesode.com/pt/*` → `public + indexable`; `portal.yesode.com/login` → `public + noindex`; `portal.yesode.com/projects/*` → `authenticated + not_applicable`; `console.yesode.com/*` → `restricted + noindex`.

## 6. Armazenamento de Snapshots (Cloudflare R2 Privado — Alinhado ao ADR-004)
- **Decisão concreta inicial:** Utilizar **Cloudflare R2 (bucket privado S3-compatible)** atrás da interface `SnapshotStoragePort` + adaptador em memória/local para testes (mesmo padrão validado em [ADR-004](./ADR-004-portal-private-storage.md) / `PortalStorageProvider.ts`).
- **Chaves não previsíveis:** `seo/prop_<propertyId>/run_<runId>/<uuid>.json.gz`.
- **Higienização e retenção:**
  - `SnapshotSanitizer` remove cookies, tokens, cabeçalhos `Authorization`/`Set-Cookie` e query params sensíveis antes de gravar.
  - Limite máximo de HTML/DOM armazenado por página (ex.: 1 MB descomprimido) com compressão `gzip` obrigatória.
  - Download exclusivamente via endpoint autenticado do Console com validação RBAC (`viewer+`) e trilha em `AuditLogService` (URL assinada TTL 5 min ou stream autenticado).
  - Retenção configurável (padrão: 30 dias) com job de exclusão efetiva no R2.

## 7. Dimensões Independentes de Saúde (Sem Nota Global Única)
Expor **7 dimensões independentes** (exibidas apenas quando houver dados suficientes para calculá-las):
1. `Saúde Técnica`
2. `Qualidade de Indexação`
3. `Conteúdo e Relevância`
4. `Desempenho Orgânico`
5. `Perfil de Links e Sinais Externos` *(estimado por provedor externo)*
6. `Visibilidade em IA` *(observações amostrais periódicas)*
7. `Conversão Comercial` *(dimensão futura, dependente de instrumentação analytics/CRM)*
