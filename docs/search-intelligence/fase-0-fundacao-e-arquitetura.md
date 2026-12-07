# Fase 0 — Fundação Enxuta (Contratos, Schema MVP `301`, Fila, Storage e SSRF Completo)

- **Objetivo:** Estabelecer o núcleo puro `packages/seo-core`, o schema mínimo do MVP (`apps/console/database/search-intelligence/301_seo_intelligence_mvp.sql`), a fila persistente (`seo_crawl_frontier` com `SKIP LOCKED`), políticas por rota, armazenamento privado de snapshots (Cloudflare R2 alinhado ao ADR-004), API consolidada (`apps/console/api/seo.js`) e proteção anti-SSRF completa **antes** do primeiro crawl.
- **Critério de aceite da fase:** ADR-005 aprovado; migração `301` idempotente validada em `@electric-sql/pglite` e Neon Postgres; `SsrfUrlGuard` (DNS pinning + `ipaddr.js` + bloqueio em redirects e política de sub-recursos) testado; contrato de worker (lease/heartbeat/retry/cancelamento) e `SnapshotStoragePort` (R2 + sanitização + gzip + retenção) cobertos por testes; `bundle-api.ts` + `phase2-boundaries.test.ts` verdes.

---

## 1. Estrutura de Código Alinhada ao Monorepo

### 1.1 Núcleo Puro Compartilhável (`packages/seo-core/`)
Zero dependência de banco de dados, autenticação, React ou Playwright — pode ser consumido pelo Console, pelo Worker, por `scripts/verify-seo.ts` e futuramente pelo Labs sem quebrar isolamento:

```text
packages/seo-core/
├── package.json                      # @yesode/seo-core (workspace package em packages/*)
├── tsconfig.json
└── src/
    ├── index.ts
    ├── security/
    │   ├── SsrfUrlGuard.ts           # ipaddr.js + DNS pinning + validação por hop
    │   └── SnapshotSanitizer.ts      # Remove cookies, tokens, auth headers e query params sensíveis
    ├── policy/
    │   ├── RoutePolicyResolver.ts    # Resolve access_policy × expected_indexation por path_pattern
    │   └── UrlDiscoveryPolicy.ts     # Allowlist/denylist, query params, deduplicação semântica
    ├── catalog/
    │   ├── SeoIssueCatalog.ts        # Catálogo em 3 níveis: error | warning | opportunity
    │   └── SeoDimensions.ts          # 7 dimensões independentes
    └── extract/                      # Preenchido na Fase 1/2 (HtmlExtractor, RobotsTxt, Sitemap, JsonLd)
```

### 1.2 Módulo no Console (`apps/console/`)

```text
apps/console/
├── database/search-intelligence/
│   └── 301_seo_intelligence_mvp.sql  # Convenção 3xx (0xx Observatory, 1xx Internal OS, 2xx Portal)
├── api/
│   └── seo.js                        # Gerado por scripts/bundle-api.ts (função única consolidada)
└── src/seo/
    ├── domain/
    │   ├── entities/
    │   │   ├── SeoProperty.ts
    │   │   ├── SeoCrawlRun.ts
    │   │   ├── SeoCrawlFrontier.ts
    │   │   └── SeoTask.ts
    │   └── ports/
    │       ├── SeoRepositoryPort.ts
    │       ├── SnapshotStoragePort.ts
    │       └── GithubIssuePort.ts
    ├── application/
    │   ├── ManagePropertyUseCase.ts
    │   ├── EnqueueCrawlRunUseCase.ts
    │   └── SeoBudgetGuard.ts
    ├── infrastructure/
    │   ├── db/
    │   │   ├── SeoDb.ts
    │   │   └── SeoSchemaBootstrap.ts # Mesmo padrão de InternalOsSchemaBootstrap.ts
    │   ├── storage/
    │   │   ├── R2SnapshotStorageAdapter.ts      # Alinhado ao ADR-004 / PortalStorageProvider.ts
    │   │   └── InMemorySnapshotStorageAdapter.ts # Para testes unitários/integração
    │   ├── crypto/
    │   │   └── IntegrationSecretCipher.ts       # AES-256-GCM (mesmo padrão de TotpService.ts)
    │   └── http/
    │       └── seoApiHandler.ts                 # Router único para /api/seo/*
    └── presentation/
        └── SeoRoutes.tsx                        # Rota protegida em /seo/*
```

---

## 2. Schema Mínimo do MVP — `301_seo_intelligence_mvp.sql`

Criar **somente** as tabelas necessárias para Fases 0–2 (tabelas de GSC/CrUX, Keywords/SERPs, AI Search e Portal Grants entram apenas nas migrações `302`–`305` após aprovação nos gates):

| Tabela | Colunas-chave | Finalidade |
| ------ | ------------- | ---------- |
| `seo_properties` | `id`, `company_id` (**UUID lógico, sem FK física**), `group_key`, `name`, `base_url`, `default_access_policy` (`public \| authenticated \| restricted`), `default_expected_indexation` (`indexable \| noindex \| not_applicable`), `verification_status`, `crawl_config_json` | Cadastro e configuração das propriedades |
| `seo_property_route_policies` | `id`, `property_id`, `path_pattern`, `priority`, `access_policy`, `expected_indexation` | Sobrescrita fina por rota (ex.: `/login → public + noindex`, `/projects/* → authenticated + not_applicable`) |
| `seo_integrations` | `id`, `property_id`, `provider` (`github` no MVP), `encrypted_credentials`, `config_json`, `monthly_budget_usd`, `status` | Credenciais criptografadas em repouso |
| `seo_crawl_runs` | `id`, `property_id`, `trigger_type` (`manual \| scheduled \| ci_gate`), `mode` (`http_only \| http_plus_js`), `status` (`queued \| running \| completed \| failed \| cancelled`), `max_pages`, `pages_discovered`, `pages_crawled`, `pages_failed`, `diff_base_run_id`, `estimated_cost_usd`, `started_at`, `finished_at` — **UNIQUE parcial `(property_id) WHERE status IN ('queued', 'running')`** | Histórico versionado + proteção contra 2 crawls simultâneos na mesma propriedade |
| `seo_crawl_frontier` | `id`, `crawl_run_id`, `normalized_url`, `depth`, `status` (`pending \| processing \| completed \| failed \| skipped`), `attempt_count`, `next_attempt_at`, `lease_owner`, `lease_expires_at`, `discovered_by` (`seed \| sitemap \| link`), `last_error`, `created_at`, `updated_at` — **UNIQUE `(crawl_run_id, normalized_url)`** | Fila persistente por URL para `FOR UPDATE SKIP LOCKED`, retomada e recuperação de leases expirados |
| `seo_pages` | `id`, `property_id`, `normalized_url`, `first_seen_at`, `last_seen_at`, `is_orphan` | Inventário canônico de URLs |
| `seo_page_snapshots` | `id`, `crawl_run_id`, `page_id`, `http_status`, `final_url`, `redirect_chain_json`, `x_robots_tag`, `meta_robots`, `canonical_url`, `title`, `meta_description`, `h1_list_json`, `hreflang_json`, `jsonld_json`, `html_word_count`, `dom_word_count`, `html_dom_diff_score`, `internal_links_count`, `external_links_count`, `main_content_hash`, `raw_snapshot_uri`, `source`, `collected_at` | Estado técnico completo de cada página por run |
| `seo_issues` | `code` (PK), `category`, `dimension`, `classification` (`error \| warning \| opportunity`), `default_severity` (`critical \| high \| medium \| low`), `title`, `why_it_matters`, `remediation_guide` | Catálogo determinístico com explicação de impacto |
| `seo_issue_occurrences` | `id`, `crawl_run_id`, `property_id`, `page_id`, `issue_code`, `classification`, `severity`, `found_value`, `expected_value`, `evidence_json`, `fingerprint`, `first_detected_run_id`, `status` | Ocorrências por URL com `fingerprint = sha256(property_id:normalized_url:issue_code)` |
| `seo_recommendations` | `id`, `property_id`, `issue_code`, `title`, `architectural_root_cause`, `proposed_fix`, `priority_score`, `impact`, `effort`, `affected_urls_count`, `source`, `created_at` | Agrupamento por causa-raiz arquitetural |
| `seo_tasks` | `id`, `property_id`, `recommendation_id`, `title`, `status` (`detected \| triaged \| planned \| in_progress \| fixed \| verified`), `affected_fingerprints_json`, `affected_urls_json`, `assignee_user_id`, `github_issue_url`, `verified_run_id`, `verification_evidence_json` | Action Center e evidência de resolução |
| `seo_reports` | `id`, `property_id`, `crawl_run_id`, `diff_base_run_id`, `report_type` (`executive \| technical \| diff`), `summary_json`, `export_uri`, `created_at` | Relatórios versionados e exportáveis |

---

## 3. RBAC Real no Console (Alinhado a `AuthorizationGuard.ts`)

Reutilizar diretamente `AuthorizationGuard.requireRole(sql, adminUserId, required)` com os 4 papéis reais de `internal_os.roles`:
- **`owner` / `admin`:** criar/editar/excluir propriedades, políticas por rota, integrações/credenciais, budgets, política de retenção, além de todas as operações de `member`.
- **`member`:** disparar/cancelar crawls, triar ocorrências, criar/atualizar tarefas no Action Center, abrir GitHub Issues e gerar/exportar relatórios.
- **`viewer`:** somente leitura de propriedades, crawls, snapshots sanitizados, ocorrências e relatórios.

---

## 4. Contrato do Worker Assíncrono (`SKIP LOCKED`)

- **Aquisição de lote:** `SELECT ... FROM seo_intelligence.seo_crawl_frontier WHERE crawl_run_id = $1 AND status = 'pending' AND next_attempt_at <= NOW() ORDER BY depth ASC, id ASC LIMIT $2 FOR UPDATE SKIP LOCKED`, atualizando `status = 'processing'`, `lease_owner`, `lease_expires_at = NOW() + interval '90 seconds'`.
- **Heartbeat e recuperação:** worker renova `lease_expires_at` periodicamente; sweeper devolve para `pending` (incrementando `attempt_count`) itens com `status = 'processing'` e `lease_expires_at < NOW()`.
- **Estado terminal:** ao atingir `max_attempts` (padrão: 3), grava `status = 'failed'` com `last_error` estruturado.
- **Timeouts e concorrência:** timeout por URL (12s HTTP / 20s Playwright), timeout global por run (20 min), concorrência global e por host configuráveis (padrão: 3 reqs/host, delay mínimo 250ms).
- **Cancelamento cooperativo:** verificar `seo_crawl_runs.status = 'cancelled'` antes de cada lote.

---

## 5. Segurança Anti-SSRF (HTTP + Playwright) e Higienização de Snapshots

1. **Classificação de IPs (`ipaddr.js`):** permitir exclusivamente IPs `unicast` globais (bloqueando loopback, RFC1918, link-local, CGNAT, metadata `169.254.169.254`, multicast, IPv4-mapped IPv6 privado, ULA `fc00::/7`, etc.).
2. **DNS Pinning (OWASP):** resolver DNS → validar todos os IPs com `ipaddr.js` → conectar diretamente ao IP validado preservando `Host`, SNI e verificação TLS; repetir em cada hop (`redirect: 'manual'`, máx. 10 hops).
3. **Playwright & Separação de Ambiente:**
   - Em propriedades próprias (`*.yesode.com`, MVP): `page.route` bloqueia esquemas não-HTTP(S), WebSockets internos, IPs não globais e metadados de cloud.
   - Em qualquer domínio externo de cliente: **obrigatório** container isolado sem acesso à rede interna, sem segredos administrativos do Console e com **egress proxy/firewall** filtrando todos os sub-recursos.
4. **Limites de resposta:** máx. 5 MB para HTML, 10 MB para sitemap XML; parse apenas em `text/html`, `application/xhtml+xml` e sitemaps XML.
5. **Snapshots no Cloudflare R2 privado (`SnapshotStoragePort`):**
   - Chaves não previsíveis `seo/prop_<propertyId>/run_<runId>/<uuid>.json.gz` (alinhado ao [ADR-004](../adr/ADR-004-portal-private-storage.md)).
   - `SnapshotSanitizer` remove cookies, tokens, cabeçalhos `Authorization`/`Set-Cookie` e query params sensíveis (`token`, `code`, `key`, `auth`, `session`, `email`).
   - Truncamento seguro (máx. 1 MB descomprimido), compressão `gzip` obrigatória, download autenticado com trilha de auditoria e retenção configurável (30 dias padrão) com exclusão efetiva no R2.

---

## 6. Seed Inicial das 4 Propriedades da Yesode (com Políticas por Rota)

1. `yesode.com`: padrão `public + indexable`; `/` → redirect esperado para `/pt`.
2. `labs.yesode.com`: padrão `public + indexable`; `/api/*` → `restricted + noindex`.
3. `console.yesode.com`: padrão `restricted + noindex`; `/login` → `public + noindex`.
4. `portal.yesode.com`: padrão `authenticated + not_applicable`; `/login` → `public + noindex`; `/projects/*` → `authenticated + not_applicable`.

---

## 7. Verificação e Critérios de Aceite da Fase 0

- [ ] [ADR-005](../adr/ADR-005-search-intelligence-architecture.md) aprovado.
- [ ] `301_seo_intelligence_mvp.sql` validada de forma idempotente em `@electric-sql/pglite` e Neon Postgres (sem FK física entre schemas + unique partial index de run ativo).
- [ ] `scripts/bundle-api.ts` gera `apps/console/api/seo.js` sem imports runtime de `@yesode/shared`, com rewrite `/api/seo/:path* → /api/seo` em `apps/console/vercel.json` e `tests/integration/phase2-boundaries.test.ts` atualizado.
- [ ] Testes unitários de `SsrfUrlGuard` (`ipaddr.js`, IPv4/IPv6 especiais, IPv4-mapped IPv6, DNS pinning, bloqueio em redirects), `RoutePolicyResolver`, `SnapshotSanitizer` e `IntegrationSecretCipher`.
- [ ] Testes de `seo_crawl_frontier` (`SKIP LOCKED`, deduplicação, recuperação de lease expirado e estado terminal).
- [ ] `pnpm run typecheck`, `pnpm run build:console` e `pnpm run test` verdes.
