# Yesode Search Intelligence — Plano Validado de Hardening do MVP (P0–P2)

- **Repositório:** `YesodeDF/Yesode` (`main`)
- **Commit auditado e validado:** `25cabc2` (`25cabc23f94e54df70bfaae9e6b8cb82aa2128de`)
- **Data:** 2026-12-08
- **Escopo:** Correção dos bloqueadores de segurança, confiabilidade e completude do MVP (Fases 0–2) antes de habilitar crawls Playwright em domínios externos, declarar o MVP pronto ou iniciar as Fases 3–6.
- **Resultado da validação contra o código-fonte:** **12/12 achados confirmados** diretamente nos arquivos do repositório (zero falsos positivos).

> **Decisão obrigatória:** Congelar novas funcionalidades das Fases 3–6 até concluir todos os itens P0 e P1 abaixo e passar na matriz de regressão obrigatória (Seção 4).

---

## 1. Validação Técnica dos Achados contra o Código (`25cabc2`)

| # | Prioridade | Achado | Validação no Código | Arquivos Afetados |
| - | ---------- | ------ | ------------------- | ----------------- |
| 1 | **P0** | Playwright SSRF incompleto (`assertStaticUrlSafe` sem DNS pinning nem egress proxy obrigatório) | **Confirmado** (`PlaywrightRenderer.ts` não resolve DNS; proxy opcional; workflow não injeta `SEO_EGRESS_PROXY_URL`; `*.yesode.com` liberado sem proxy) | `apps/console/worker/seo/PlaywrightRenderer.ts`, `seoApiHandler.ts`, `.github/workflows/seo-crawler-worker.yml` |
| 2 | **P0** | Crawl permitido em domínio externo `pending` sem verificação de propriedade | **Confirmado** (`POST crawls` consulta apenas `id, base_url` sem validar `verification_status`) | `apps/console/src/seo/infrastructure/http/seoApiHandler.ts`, `SeoPropertyRepository.ts` |
| 3 | **P1** | Finalização prematura de run com retries futuros (`next_attempt_at > NOW()`) ou leases ativos | **Confirmado** (`CrawlWorker.ts` sai do `while` quando `acquireFrontierBatch()` retorna vazio e grava `completed`) | `apps/console/worker/seo/CrawlWorker.ts` |
| 4 | **P1** | Falta de heartbeat/renovação de lease, timeout cooperativo, retomada de `running` stale e contadores via DB | **Confirmado** (sem `renewFrontierLease()`, `cli.ts` só lê `status = 'queued'`, contadores locais, `is_orphan` sobrescreve páginas históricas) | `CrawlWorker.ts`, `SeoPropertyRepository.ts`, `apps/console/worker/seo/cli.ts` |
| 5 | **P1** | `runNow` executa `CrawlWorker.executeRun()` (até 30 páginas) dentro da função serverless Vercel + dispatch falho silencioso | **Confirmado** (`seoApiHandler.ts` roda `CrawlWorker` inline e retorna `201` mesmo se `workerDispatched = false`) | `apps/console/src/seo/infrastructure/http/seoApiHandler.ts`, `SeoRoutes.tsx` |
| 6 | **P1** | Fallback silencioso para `InMemorySnapshotStorageAdapter` em produção + `R2.deleteExpiredBefore()` retorna `0` | **Confirmado** (`SnapshotStorageAdapters.ts` não falha em `NODE_ENV=production` e não executa exclusão de retenção no R2) | `apps/console/src/seo/infrastructure/storage/SnapshotStorageAdapters.ts` |
| 7 | **P1** | Link graph, entradas de sitemap e snapshot de `robots.txt` não são persistidos para auditoria | **Confirmado** (apenas contagens de links são salvas; faltam tabelas `seo_page_links`, `seo_sitemap_entries` e `seo_robots_snapshots`) | `302_seo_mvp_hardening.sql`, `SeoSchemaBootstrap.ts`, `CrawlWorker.ts`, `SeoRuleEngine.ts`, `SeoAuditService.ts` |
| 8 | **P1** | Risco de XSS no relatório HTML exportado | **Confirmado** (`SeoAuditService.ts` interpola `propName`, `normalized_url`, `found_value`, `expected_value` sem `escapeHtml()`) | `apps/console/src/seo/audit/SeoAuditService.ts` |
| 9 | **P1** | Recomendações sem `crawl_run_id`, tarefas vazias passando em `Verified` e máquina de estados sem validação de transição | **Confirmado** (`seo_recommendations` sem `crawl_run_id`; `POST tasks` aceita `[]`; `PATCH tasks` não valida transições nem reabre reincidência) | `302_seo_mvp_hardening.sql`, `seoApiHandler.ts`, `SeoAuditService.ts` |
| 10 | **P1** | Shell injection via `${{ github.event.inputs.run_id }}` no workflow + falta de `permissions: contents: read` + sem chunking/Chromium | **Confirmado** (`.github/workflows/seo-crawler-worker.yml` interpola input direto no bash) | `.github/workflows/seo-crawler-worker.yml`, `apps/console/worker/seo/cli.ts` |
| 11 | **P2** | Ausência de workflow CI (`ci.yml`) rodando `typecheck`/`test`/`build` + falta de auditoria baseline real das 4 propriedades | **Confirmado** (`.github/workflows/` possui apenas `observatory-scheduler.yml` e `seo-crawler-worker.yml`) | `.github/workflows/ci.yml` |
| 12 | **P2** | `IntegrationSecretCipher` faz fallback para `DATABASE_URL` / `OBSERVATORY_SESSION_SECRET` e não versiona ciphertext | **Confirmado** (`IntegrationSecretCipher.ts` deriva chave de `DATABASE_URL` se env dedicada faltar) | `apps/console/src/seo/infrastructure/crypto/IntegrationSecretCipher.ts` |

---

## 2. Plano de Implementação Detalhado (Ordem Recomendada)

### Entrega 1 (P0) — Bloquear Playwright até Egress SSRF Seguro
- **Arquivos:** `apps/console/worker/seo/PlaywrightRenderer.ts`, `apps/console/src/seo/infrastructure/http/seoApiHandler.ts`, `.github/workflows/seo-crawler-worker.yml`.
- **Ações:**
  1. Falhar fechado (`fail-closed`): tanto na API (`seoApiHandler.ts`) quanto no worker (`PlaywrightRenderer.init()`), recusar `mode = 'http_plus_js'` em **qualquer domínio** (inclusive `*.yesode.com`) quando `SEO_EGRESS_PROXY_URL` não estiver configurado e validado (em produção, manter `http_plus_js` desabilitado até existir egress proxy/firewall dedicado).
  2. No `PlaywrightRenderer.ts`, além de exigir proxy de egress obrigatório, validar sub-recursos com `validateAndPinUrlTarget` (resolução DNS + `ipaddr.js`) bloqueando loopback, RFC1918, link-local, metadata, CGNAT, multicast, ULA e IPv4-mapped IPv6 em `iframe`, `fetch`, `XHR`, scripts, CSS, imagens, redirects e WebSockets.
  3. Propagar `SEO_EGRESS_PROXY_URL` explicitamente ao runtime do worker quando habilitado (nunca presumir variável apenas no Vercel).

### Entrega 2 (P0) — Exigir Autorização de Domínio antes de Crawls Externos
- **Arquivos:** `apps/console/src/seo/infrastructure/http/seoApiHandler.ts`, `apps/console/src/seo/infrastructure/db/SeoPropertyRepository.ts`, `apps/console/src/seo/presentation/SeoRoutes.tsx`.
- **Ações:**
  1. Em `POST /api/seo?action=crawls`, consultar `verification_status` da propriedade; recusar com `403`/`409` qualquer crawl de propriedade externa enquanto `verification_status === 'pending'`.
  2. Nunca aceitar `verification_status` arbitrário no payload de `POST/PATCH properties`.
  3. Criar endpoint dedicado `POST /api/seo?action=property-verify` (`owner` para aprovação explícita auditada, ou verificação server-side de `dns_txt` / `meta_tag` gerando token único por propriedade), registrando ator, método, data, domínio e resultado em `AuditLogService`.
  4. Na UI (`/seo`), exibir status de verificação e fluxo de aprovação/verificação antes de liberar o botão de crawl em sites externos.

### Entrega 3 (P1) — Corrigir XSS no Relatório HTML Exportado
- **Arquivos:** `apps/console/src/seo/audit/SeoAuditService.ts`, `apps/console/src/seo/infrastructure/http/seoApiHandler.ts`.
- **Ações:**
  1. Implementar helper `escapeHtml()` cobrindo `&`, `<`, `>`, `"`, `'` e sanitização de caracteres de controle, aplicando em **100%** dos valores interpolados no HTML (`propName`, `baseUrl`, `issue_code`, `classification`, `severity`, `normalized_url`, `found_value`, `expected_value`).
  2. Validar protocolo (`http:`/`https:`) antes de qualquer URL exibida, limitar tamanho de campos e nunca incluir `<script>` executável.
  3. Remover menção a geração nativa de PDF onde houver apenas HTML imprimível (declarar com precisão: `JSON`, `CSV` e `HTML imprimível`).

### Entrega 4 (P1) — Remover Crawl Multi-Página da Função Serverless (`runNow` Assíncrono)
- **Arquivos:** `apps/console/src/seo/infrastructure/http/seoApiHandler.ts`, `apps/console/src/seo/presentation/SeoRoutes.tsx`.
- **Ações:**
  1. Remover `CrawlWorker.executeRun()` multi-página de dentro da função serverless Vercel (`seoApiHandler.ts`).
  2. `POST /api/seo?action=crawls` passa a enfileirar o job, acionar o dispatch do worker e retornar **`202 Accepted`** com `{ ok: true, runId, status: 'queued', dispatchStatus: 'dispatched' | 'dispatch_failed' }`.
  3. Se `dispatchGithubWorkerWorkflow()` falhar, registrar `dispatch_status = 'failed'` + `dispatch_error` no run e retornar erro/estado observável com endpoint de retry (`POST /api/seo?action=crawl-dispatch`) na UI.
  4. Opcionalmente, oferecer um endpoint separado `POST /api/seo?action=url-probe` estritamente limitado a **1 única URL** (`maxPages = 1`, sem descoberta de links) para inspeção instantânea sem chamar de crawl completo.
  5. Adicionar polling leve de status (`GET /api/seo?action=overview`) e botão de cancelar run na UI.

### Entrega 5 (P1) — Retries Pendentes, Lease Heartbeat, Retomada e Contadores via DB
- **Arquivos:** `apps/console/database/search-intelligence/302_seo_mvp_hardening.sql`, `apps/console/src/seo/infrastructure/db/SeoPropertyRepository.ts`, `apps/console/worker/seo/CrawlWorker.ts`, `apps/console/worker/seo/cli.ts`.
- **Ações:**
  1. Adicionar em `seo_crawl_runs`: `worker_heartbeat_at TIMESTAMPTZ`, `dispatch_status TEXT`, `dispatch_error TEXT`, e expandir `status CHECK` incluindo `'paused'` e `'completed_with_errors'`.
  2. Adicionar `renewFrontierLease()` + heartbeat periódico durante o fetch/render de cada URL e atualização de `worker_heartbeat_at` no run.
  3. Checar cancelamento cooperativo **antes** de `robots.txt`, sitemaps e `Soft404Probe`, além de cada lote.
  4. Ao receber lote vazio de `acquireFrontierBatch()`: consultar contagens reais na `seo_crawl_frontier` (`pending`, `processing`, `completed`, `failed`, `skipped`):
     - Se houver `pending` com `next_attempt_at` futuro dentro do orçamento de tempo restante → aguardar até o próximo retry (ou pausar como `paused` liberando leases para novo dispatch).
     - Se houver `processing` com lease ativo de outro worker → não finalizar o run.
     - Só finalizar (`completed` ou `completed_with_errors`) quando `pending === 0 && processing === 0`.
  5. Implementar parada cooperativa antes do timeout da Action (`maxDurationMs`, ex.: 12 min), liberando leases e deixando o run retomável como `paused`.
  6. Atualizar `cli.ts` para selecionar `queued`, `paused` ou `running` com `worker_heartbeat_at` expirado.
  7. Calcular `pages_discovered`, `pages_crawled` e `pages_failed` a partir de agregação SQL real em `seo_crawl_frontier`, nunca de variáveis locais em memória.

### Entrega 6 (P1) — R2 Obrigatório em Produção + Retenção Real
- **Arquivos:** `apps/console/src/seo/infrastructure/storage/SnapshotStorageAdapters.ts`, `apps/console/src/seo/infrastructure/db/SeoPropertyRepository.ts`.
- **Ações:**
  1. Em `NODE_ENV === 'production'`, `resolveSnapshotStorageFromEnv()` deve lançar erro explícito (fail-closed) se `R2_ACCOUNT_ID`, `R2_SEO_BUCKET`, `R2_ACCESS_KEY_ID` ou `R2_SECRET_ACCESS_KEY` estiver ausente. Permitir `InMemorySnapshotStorageAdapter` somente em `test`/`development` (ou flag explícita `SEO_ALLOW_IN_MEMORY_STORAGE=true`).
  2. Implementar serviço real de retenção (`purgeExpiredSnapshots(sql, storage, propertyId, retentionDays)`): consultar `seo_page_snapshots` vencidos com `raw_snapshot_uri IS NOT NULL`, excluir cada objeto no R2 via `deleteObjectByUri()`, zerar `raw_snapshot_uri = NULL` somente após confirmação da exclusão e gravar trilha em `AuditLogService` (sem vazar URLs assinadas ou credenciais nos logs).

### Entrega 7 (P1) — Persistir Link Graph, Sitemap e Robots + Completar Regras
- **Arquivos:** `apps/console/database/search-intelligence/302_seo_mvp_hardening.sql`, `SeoSchemaBootstrap.ts`, `CrawlWorker.ts`, `packages/seo-core/src/rules/SeoRuleEngine.ts`, `SeoAuditService.ts`.
- **Ações:**
  1. Criar tabelas em `302_seo_mvp_hardening.sql`:
     - `seo_page_links` (`id`, `crawl_run_id`, `source_page_id`, `target_url`, `link_type` [`internal | external`], `rel`, `target_http_status`, `created_at`)
     - `seo_sitemap_entries` (`id`, `crawl_run_id`, `sitemap_url`, `loc_url`, `lastmod`, `http_status`, `is_blocked_by_robots`, `created_at`)
     - `seo_robots_snapshots` (`id`, `crawl_run_id`, `robots_url`, `http_status`, `raw_body`, `parsed_rules_json`, `sitemaps_json`, `collected_at`)
  2. Persistir arestas de links, entradas de sitemap e snapshot de `robots.txt` durante o `CrawlWorker`.
  3. Calcular `is_orphan` exclusivamente sobre o grafo persistido em `seo_page_links` após conclusão completa do run (nunca sobrescrevendo páginas históricas com estado parcial em memória).
  4. Alimentar o `SeoRuleEngine` com `pageLinks`, `sitemapEntries` e `robotsSnapshot` para emitir com evidência completa:
     - `BROKEN_INTERNAL_LINK` (origem + destino + status 4xx/5xx)
     - `SITEMAP_NON_200_URL` e `INDEXABLE_URL_MISSING_FROM_SITEMAP` (apenas com cobertura completa)
     - `ROBOTS_DISALLOW_CONFLICT` (evidência da regra no `robots.txt` vs. política da rota)

### Entrega 8 (P1) — Vincular Recomendações ao Run e Endurecer Máquina de Estados de Tarefas
- **Arquivos:** `302_seo_mvp_hardening.sql`, `SeoSchemaBootstrap.ts`, `seoApiHandler.ts`, `SeoAuditService.ts`.
- **Ações:**
  1. Adicionar `crawl_run_id BIGINT REFERENCES seo_intelligence.seo_crawl_runs(id) ON DELETE CASCADE` em `seo_recommendations` e filtrar `audit-summary` estritamente por `r.crawl_run_id = $1`.
  2. Adicionar `task_scope TEXT NOT NULL DEFAULT 'url_backed' CHECK (task_scope IN ('url_backed', 'global'))` e `status` incluindo `'reopened'` em `seo_tasks`.
  3. Exigir ao menos 1 URL e 1 fingerprint em `POST tasks` para tarefas `url_backed`; tarefas `global` **nunca** transitam automaticamente para `verified`.
  4. Impor matriz estrita de transição em `PATCH tasks` (`detected → triaged → planned → in_progress → fixed`; retornos explícitos `fixed → in_progress`, `reopened → in_progress`; bloqueio de saltos inválidos com `400`/`409`) e impedir alteração de `affected_urls_json`/`affected_fingerprints_json` após congelamento em `fixed`.
  5. Ao detectar reincidência em tarefa `verified`, mudar explicitamente `status = 'reopened'` além de registrar evidência em `verification_evidence_json`.

### Entrega 9 (P1) — Hardening do Workflow GitHub Actions e CLI
- **Arquivos:** `.github/workflows/seo-crawler-worker.yml`, `apps/console/worker/seo/cli.ts`.
- **Ações:**
  1. Definir `permissions: { contents: read }` no workflow.
  2. Passar `RUN_ID: ${{ github.event.inputs.run_id }}` via bloco `env:` (nunca interpolar `${{ ... }}` dentro de `run:`) e validar com regex estrita `^[0-9]+$` na CLI antes de executar.
  3. Proibir `http_plus_js` no runner enquanto `SEO_EGRESS_PROXY_URL` não estiver presente; quando habilitado futuramente, incluir etapa explícita de cache/instalação de Chromium compatível com o lockfile.
  4. Suportar chunking cooperativo parando com segurança antes dos 15 minutos da Action.

### Entrega 10 (P2) — Workflow de CI Obrigatório e Auditoria Baseline das 4 Propriedades
- **Arquivos:** `.github/workflows/ci.yml`.
- **Ações:**
  1. Criar `.github/workflows/ci.yml` acionado em `pull_request` e `push` para `main` (Node 22 + pnpm do `packageManager`, `pnpm install --frozen-lockfile`, `pnpm run check:i18n`, `pnpm run typecheck`, `pnpm run build:apps`, `pnpm run test`).
  2. Após concluir as entregas P0/P1 e configurar R2 + secrets em produção, executar auditoria real das 4 propriedades (`yesode.com`, `labs.yesode.com`, `console.yesode.com`, `portal.yesode.com`) e arquivar o relatório baseline registrando cobertura e limites do Portal autenticado.

### Entrega 11 (P2) — Gestão de Segredos Dedicada e Versionamento de Ciphertext
- **Arquivos:** `apps/console/src/seo/infrastructure/crypto/IntegrationSecretCipher.ts`.
- **Ações:**
  1. Exigir `SEO_INTEGRATION_SECRET` dedicado em produção (falhar fechado se ausente; remover fallback para `DATABASE_URL` e `OBSERVATORY_SESSION_SECRET`).
  2. Versionar o formato do ciphertext (`v1:<iv>.<tag>.<data>`) para permitir rotação de chaves documentada no futuro sem perder credenciais antigas.

---

## 3. Nota de Numeração de Migrações

Com a adição de `302_seo_mvp_hardening.sql` no MVP, as futuras migrações pós-gate passam a ser:
- `301_seo_intelligence_mvp.sql` (Fase 0 — existente)
- `302_seo_mvp_hardening.sql` (Hardening MVP P0–P1)
- `303_seo_performance_tables.sql` (Fase 3 — pós-gate)
- `304_seo_keywords_competitors.sql` (Fase 4 — pós-gate)
- `305_seo_content_ai_tables.sql` (Fase 5 — pós-gate)
- `306_seo_portal_grants.sql` (Fase 6 — pós-gate)

---

## 4. Matriz de Regressão Obrigatória (Testes Automatizados)

| # | Cenário | Resultado Esperado |
| - | ------- | ------------------ |
| 1 | Playwright abre página com `fetch` para loopback | Bloqueado no egress; sem acesso a serviço local |
| 2 | Sub-recurso resolve para metadata/IP privado | Bloqueado por proxy/validação DNS |
| 3 | `http_plus_js` solicitado sem `SEO_EGRESS_PROXY_URL` | Recusado fail-closed antes de iniciar navegador |
| 4 | Propriedade externa `pending` solicita crawl profundo | Recusada com `403`/`409`; `member` não consegue aprovar |
| 5 | URL falha e `next_attempt_at` está no futuro | Run aguarda/pausa; nunca marca `completed` prematuramente |
| 6 | Worker morre com lease ativo | Lease renovado enquanto vivo; após morte expira e run é retomado |
| 7 | Dois workers concorrem no mesmo run | Mesma URL nunca é processada simultaneamente por ambos |
| 8 | API recebe pedido de crawl | Retorna `202 Accepted` e enfileira; nunca executa `CrawlWorker` multi-página na função Vercel |
| 9 | Dispatch do worker falha | Estado `dispatch_failed` persistido e observável com retry |
| 10 | `R2` ausente em `NODE_ENV=production` | Falha explícita; nunca grava `memory://` |
| 11 | Job de retenção roda sobre snapshots vencidos | Exclui objeto R2, limpa referência no DB e registra audit log |
| 12 | Conteúdo malicioso (`<script>`, `<img onerror>`) em relatório HTML | 100% escapado; nenhum script executa |
| 13 | Tarefa sem URLs/fingerprints tenta `Fixed → Verified` | Verificação automática negada; saltos de estado bloqueados |
| 14 | Recomendação de run anterior consultada em run novo | Filtrada estritamente por `crawl_run_id` |
| 15 | Run parcial/falho comparado com run anterior | URLs sem cobertura nunca contam como resolvidas |
| 16 | Link interno 404, URL no sitemap 404 e conflito `robots.txt` | Regras emitem `BROKEN_INTERNAL_LINK`, `SITEMAP_NON_200_URL` e `ROBOTS_DISALLOW_CONFLICT` com evidência persistida |

---

## 5. Gate Final para Declarar o MVP (Fases 0–2) Concluído

- [ ] SSRF HTTP e Playwright protegidos por validação real de destino e política de egress fail-closed.
- [ ] Domínios externos bloqueados para crawl profundo sem autorização comprovada e auditada.
- [ ] Nenhum crawl de múltiplas páginas executa dentro de uma função serverless.
- [ ] Frontier tem heartbeat, retry correto, cancelamento cooperativo e retomada verificados por teste.
- [ ] Worker não marca run como concluído com URLs pendentes/em processamento.
- [ ] R2 obrigatório em produção; snapshots sobrevivem à troca de processo e têm retenção real.
- [ ] Regras para links (`seo_page_links`), sitemap (`seo_sitemap_entries`) e robots (`seo_robots_snapshots`) têm dados persistidos e testes.
- [ ] `Fixed → Verified` exige URLs/fingerprints reais e cobertura 100%; reincidência reabre a tarefa (`reopened`).
- [ ] Recomendações vinculadas ao `crawl_run_id` correto.
- [ ] HTML/CSV/JSON seguros contra XSS (coberto por teste); escopo de exportação declarado com precisão (sem prometer PDF inexistente).
- [ ] Workflow `.github/workflows/ci.yml` executa `check:i18n`, `typecheck`, `build:apps` e `test` em PR/push.
- [ ] Quatro propriedades da Yesode auditadas em produção com relatório baseline registrado.
