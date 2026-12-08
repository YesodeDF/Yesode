# Yesode Search Intelligence — Plano Mestre de Execução (PRD + Arquitetura + Roadmap Revisado)

- **Produto (nome de trabalho):** Yesode Search Intelligence
- **Posicionamento:** Plataforma de **SEO Intelligence & Website Observatory** que conecta **diagnóstico técnico, arquitetura do site, correção e comprovação da correção** para ecossistemas digitais complexos (múltiplos domínios/subdomínios, SSR/SPA em React/Next/Vue/Angular, multilíngue, SaaS e documentação técnica).
- **Superfície inicial:** `console.yesode.com/seo` (módulo interno do Console, API consolidada em `apps/console/api/seo.js`, núcleo puro em `packages/seo-core`).
- **ADR principal:** [ADR-005-search-intelligence-architecture.md](../adr/ADR-005-search-intelligence-architecture.md)

> **Diretriz de execução imediata:** Implementar e endurecer primeiro **somente até a Fase 2 (MVP Real)** seguindo o [plano-hardening-mvp-p0-p2.md](./plano-hardening-mvp-p0-p2.md), validando integralmente nas 4 propriedades da própria Yesode (`yesode.com`, `labs.yesode.com`, `console.yesode.com`, `portal.yesode.com`). Nenhuma fase posterior (3–6) deve ser iniciada sem concluir todos os gates P0/P1 e obter aprovação explícita no **Gate de Valor** da Seção 8.

---

## 1. Visão Estratégica e Evolução de Negócio

1. **Etapa 1 — Ferramenta interna da Yesode (começar aqui):** auditar e monitorar continuamente `yesode.com`, `labs.yesode.com`, `console.yesode.com` e `portal.yesode.com`, reproduzindo problemas reais e comprovando correções pós-deploy.
2. **Etapa 2 — Serviço de SEO Técnico da Yesode:** usar a plataforma validada internamente para oferecer auditoria técnica, correção e monitoramento contínuo a clientes B2B.
3. **Etapa 3 — SaaS Yesode Search Intelligence (futuro condicional):** avaliar comercialização independente apenas após provar precisão, economia operacional, demanda real de clientes e custo sustentável por auditoria.

---

## 2. Mapa dos 10 Módulos do Produto

| # | Módulo | Prioridade | Fase | Responsabilidade Principal |
| - | ------ | ---------- | ---- | -------------------------- |
| 1 | **Site Crawler** | Obrigatório (MVP) | Fase 1 | Rastreamento HTTP + Playwright isolado (HTML inicial vs. DOM renderizado), frontier persistente, sitemap, robots.txt, redirects, órfãs e histórico. |
| 2 | **Technical SEO Audit** | Obrigatório (MVP) | Fase 2 | Auditoria determinística em 3 níveis (`Erro técnico`, `Aviso`, `Oportunidade`) nas 10 categorias com evidência + explicação de impacto + causa-raiz. |
| 3 | **SEO Action Center** | Obrigatório (MVP) | Fases 2 e 6 | Ciclo `Detected → Triaged → Planned → In Progress → Fixed → Verified` (com cobertura completa para verificação) + abertura básica de GitHub Issue já na Fase 2. |
| 4 | **Monitoring & Reporting** | Obrigatório (MVP) | Fases 2 e 6 | Diff entre auditorias, histórico de regressões, relatórios executivo/técnico (CSV/JSON/PDF) e alertas recorrentes na Fase 6. |
| 5 | **Search Performance** | Pós-MVP | Fase 3 | Google Search Console (Analytics + URL Inspection com janela de atraso 2–3d, UPSERT idempotente e cobertura parcial) + Bing Webmaster REST API. |
| 6 | **Performance Intelligence** | Pós-MVP | Fase 3 | Experiência de carregamento separando estritamente **Lighthouse Lab (`tbt_ms`, mediana de 3 execuções)** de **CrUX Field (`inp_p75_ms`)**. |
| 7 | **Keyword Intelligence** | Sob demanda | Fase 4 | Pesquisa de palavras-chave, intenção, clusters por SERP overlap e canibalização via `SearchDataProviderPort` (DataForSEO) com cache/budget. |
| 8 | **Competitor Intelligence** | Sob demanda | Fase 4 | Concorrentes comerciais vs. orgânicos, keyword/content gaps e perfil estimado de links externos com origem explícita. |
| 9 | **Content Intelligence** | Posterior | Fase 5 | Auditoria semântica assistida por IA (recomenda e explica; **nunca** publica automaticamente), lacunas de intenção e links internos. |
| 10 | **AI Search Intelligence** | Posterior | Fase 5 | **Observações amostrais** periódicas de menções, citações e fontes externas em mecanismos generativos + importação estruturada do Bing AI Performance. |

---

## 3. Arquitetura Lógica e Separação de Responsabilidades

```mermaid
flowchart LR
  Console["Console (/seo): solicitar auditoria"] --> API["SEO API consolidada (/api/seo.js)"]
  API --> Frontier["PostgreSQL: seo_crawl_runs + seo_crawl_frontier (SKIP LOCKED)"]
  Frontier --> Worker["Crawler Worker Isolado (lease + heartbeat + rate limit)"]
  Worker --> Fetch["HttpFetcher (DNS pinning + anti-SSRF)"]
  Fetch --> Render["Playwright Isolado (egress proxy + subresource SSRF)"]
  Render --> Storage["Cloudflare R2 Privado (gzip + sanitizado)"]
  Render --> Rules["packages/seo-core: Rule Engine (Erro / Aviso / Oportunidade)"]
  Rules --> DB["PostgreSQL (seo_intelligence.*)"]
  DB --> Diff["Audit Diff & Root-Cause Engine"]
  Diff --> Action["Action Center + GitHub Issue"]
  Action --> Fix["Correção + Deploy"]
  Fix --> Recrawl["Re-crawl com cobertura completa"]
  Recrawl --> Verify["Verified com evidência"]
```

### Quatro Camadas Separadas (Obrigatório)
1. **Crawler Engine:** coleta e interpreta o estado real (HTTP, HTML bruto, DOM renderizado, redirects, links) com frontier persistente e runtime desacoplado do host.
2. **Intelligence Engine (`packages/seo-core`):** aplica regras determinísticas (`Erro técnico | Aviso | Oportunidade`), compara HTML vs. DOM e gera diffs entre execuções.
3. **Recommendation Engine:** agrupa ocorrências por causa-raiz arquitetural e prioriza por severidade, impacto e esforço.
4. **Action Engine:** acompanha `Detected → Triaged → Planned → In Progress → Fixed → Verified`, abre GitHub Issue (Fase 2) / Draft PR (Fase 6) e comprova a resolução exigindo cobertura completa das URLs afetadas.

---

## 4. Integração com as 4 Superfícies da Yesode

| Superfície | Papel no Search Intelligence | Regra de Permissão |
| ---------- | ---------------------------- | ------------------ |
| `console.yesode.com/seo` | **Operação principal (MVP e fases seguintes):** propriedades, políticas por rota, auditorias, Action Center e relatórios. | Operadores internos via `AdminAuthGuard` + `AuthorizationGuard` (`owner`, `admin`, `member`, `viewer`). |
| `portal.yesode.com` | **Visão cliente controlada (Fase 6):** relatórios e tarefas autorizadas por `seo_portal_grants` (`company_id + property_id + resource`). | Isolamento server-side em `portalApiHandler.ts` (testado contra BOLA/IDOR), zero acesso administrativo. |
| `labs.yesode.com` | **Expansão pública (Fase 6):** utilitários leves importando apenas `packages/seo-core` (Meta Checker, Sitemap Inspector, Robots Validator, Redirect Checker, Structured Data Validator, Quick Audit). | Público com SSRF guard + rate-limit por IP; zero import de módulos do Console ou DB interno. |
| `yesode.com` | **Aquisição comercial (Fase 6):** página de serviço/produto e documentação técnica quando validado comercialmente. | Público institucional. |

---

## 5. Modelo de Dados Incremental (`seo_intelligence.*`)

Migrações em `apps/console/database/search-intelligence/` (`301..305`), criadas **por fase**:

- **MVP (`301_seo_intelligence_mvp.sql` — Fase 0):**
  1. `seo_properties` — propriedades, grupo, `company_id` (UUID lógico sem FK física), limites padrão de crawl.
  2. `seo_property_route_policies` — políticas por caminho/padrão de rota (`access_policy` × `expected_indexation`).
  3. `seo_integrations` — credenciais criptografadas (AES-256-GCM) e orçamentos.
  4. `seo_crawl_runs` — execuções, modo, status, contadores, `diff_base_run_id`, custo + índice único parcial impedindo 2 runs ativos na mesma propriedade.
  5. `seo_crawl_frontier` — fila persistente por URL (`SKIP LOCKED`, `lease_owner`, `lease_expires_at`, tentativas, erro).
  6. `seo_pages` — inventário canônico de URLs por propriedade.
  7. `seo_page_snapshots` — estado técnico completo por URL/run (`<main>` content hash + word count) + ponteiro `raw_snapshot_uri` (R2 gzip).
  8. `seo_issues` — catálogo versionado de regras (`classification: error | warning | opportunity`).
  9. `seo_issue_occurrences` — ocorrências por URL/run (`found_value`, `expected_value`, `fingerprint`, cobertura).
  10. `seo_recommendations` — recomendações agrupadas por causa-raiz arquitetural.
  11. `seo_tasks` — Action Center (`Detected → Verified`, responsável, `affected_urls_json`/`affected_fingerprints_json` congelados em `Fixed`, `github_issue_url`, evidência de verificação).
  12. `seo_reports` — relatórios executivo/técnico/diff e exportações.
- **Fase 3 (`302_seo_performance_tables.sql`):** `seo_search_analytics_daily` (UPSERT idempotente), `seo_url_inspections`, `seo_speed_lab_snapshots` (`tbt_ms`), `seo_speed_crux_snapshots` (`inp_p75_ms`).
- **Fase 4 (`303_seo_keywords_competitors.sql`):** `seo_keywords`, `seo_serp_snapshots`, `seo_competitors` (`commercial | organic`), `seo_backlink_snapshots`, `seo_api_usage_ledger`.
- **Fase 5 (`304_seo_content_ai_tables.sql`):** `seo_ai_prompts`, `seo_ai_observations` (com metadados de coleta, `prompt_hash`, custo, modelo, região, busca on/off e `is_sample = true`), `seo_content_audits`.
- **Fase 6 (`305_seo_portal_grants.sql`):** `seo_portal_grants` (autorização granular por `company_id + property_id + resource_type + resource_id`).

---

## 6. Sete Dimensões Independentes (Sem Nota Global Única)

Cada dimensão só é exibida quando há dados suficientes para sustentá-la:
1. **Saúde Técnica** *(MVP)*
2. **Qualidade de Indexação** *(MVP)*
3. **Conteúdo e Relevância** *(MVP básico + aprofundamento Fase 5)*
4. **Desempenho Orgânico** *(Fase 3 — GSC/Bing)*
5. **Perfil de Links e Sinais Externos** *(Fase 4 — estimativa de provedor externo, nunca "autoridade absoluta")*
6. **Visibilidade em IA** *(Fase 5 — observações amostrais periódicas)*
7. **Conversão Comercial** *(futura — dependente de instrumentação analytics/CRM)*

---

## 7. Escopo Obrigatório do MVP (Fases 0 + 1 + 2)

**Meta do MVP:** reproduzir automaticamente a auditoria das 4 propriedades da Yesode, explicar **o que está errado, por que está errado, onde corrigir** e **provar com cobertura completa que a correção chegou à produção**.

- [ ] 1. Cadastro e agrupamento das 4 propriedades da Yesode com políticas por rota (`access_policy` × `expected_indexation`) + autorização comprovada antes de crawl em sites externos *(hardening P0 em andamento)*.
- [ ] 2. Crawler HTTP com `seo_crawl_frontier` persistente (`SKIP LOCKED`), heartbeat/retomada de leases, retries corretos, descoberta controlável e proteção anti-SSRF com DNS pinning *(hardening P1 em andamento)*.
- [ ] 3. Verificação opcional de JavaScript com Playwright em worker isolado + egress proxy/firewall fail-closed obrigatório *(hardening P0 em andamento)*.
- [x] 4. Comparação estruturada entre HTML original e DOM renderizado.
- [x] 5. Verificação de status HTTP, cadeias/loops de redirect, canonical e hreflang.
- [ ] 6. Análise de `robots.txt`, sitemap XML, `noindex` (HTML + header) e metadados com evidência persistida (`seo_robots_snapshots`, `seo_sitemap_entries`) *(hardening P1 em andamento)*.
- [ ] 7. Detecção de conteúdo vazio/sinal de conteúdo curto, duplicação do `<main>` e links internos quebrados/órfãos via grafo persistido (`seo_page_links`) *(hardening P1 em andamento)*.
- [x] 8. Histórico de auditorias e comparação (diff) entre execuções.
- [ ] 9. Agrupamento por causa-raiz vinculado ao `crawl_run_id` correto e priorização com evidências *(hardening P1 em andamento)*.
- [ ] 10. Action Center (`Detected → Triaged → Planned → In Progress → Fixed → Verified` + `reopened`, exigindo URLs/fingerprints reais e cobertura 100%) + abertura básica de **GitHub Issue** *(hardening P1 em andamento)*.
- [ ] 11. Relatório exportável seguro contra XSS (CSV, JSON e HTML imprimível) + R2 obrigatório com retenção real em produção *(hardening P1 em andamento)*.

---

## 8. Gate Obrigatório Entre Fases (Controle de Custo de Oportunidade)

A pergunta que orienta cada avanço não é *"conseguimos construir isso?"*, mas **"isso gera uma vantagem que a Yesode consegue usar e vender?"**.

Antes de iniciar qualquer fase após o MVP (Fases 3, 4, 5 ou 6), validar as 5 perguntas:
1. A plataforma resolveu um problema real da própria Yesode?
2. Reduziu objetivamente o tempo de auditoria e verificação?
3. Detectou problemas que ferramentas existentes não identificaram ou não explicaram com contexto arquitetural?
4. Comprovou correções após deploy com evidência verificável?
5. Um cliente pagaria pelo serviço que essa nova capacidade permite entregar?

Se as respostas forem negativas, **não avançar** para a próxima fase apenas por constar no roadmap.

---

## 9. O Que NÃO Construir Agora

| Não construir agora | Motivo |
| ------------------- | ------ |
| Banco próprio de bilhões de backlinks | Custo e manutenção desproporcionais. |
| Banco mundial próprio de palavras-chave | Consumir via `SearchDataProviderPort` apenas quando houver demanda (Fase 4). |
| Motor de busca próprio | Fora do negócio central. |
| Geração automática em massa de artigos | Risco de conteúdo raso/genérico contrário às diretrizes do Google. |
| Correções automáticas direto em produção | Risco operacional inaceitável; sempre via revisão humana/PR. |
| Scraping frágil de interfaces privadas de IAs | Instável e fora de termos; usar métodos oficiais/validados e importação do Bing AI Performance. |
| Multi-tenancy ultra-complexo no MVP | Prematuro antes da validação interna e de clientes piloto. |
| IA inventando pontuações de SEO | Não representa evidência verificável. |
| Painéis cheios de gráficos sem decisão | Overview deve responder: o que está errado, o que piora, oportunidades, o que corrigir e o que foi resolvido. |

---

## 10. Métricas de Sucesso do Produto

| Indicador | O que mede |
| --------- | ---------- |
| Cobertura de rastreamento | % de URLs válidas descobertas vs. inventário conhecido |
| Precisão das detecções | % de alertas que correspondem a problemas reais |
| Taxa de falsos positivos | % de recomendações incorretas (prioridade máxima: manter baixa) |
| Tempo até a detecção (MTTD) | Velocidade para detectar regressões pós-deploy |
| Tempo até a resolução (MTTR) | Eficiência do ciclo `Detected → Verified` |
| Taxa de reincidência | Problemas que voltam após marcados como `Verified` |
| Custo por auditoria | Custo de compute + storage + APIs externas por run |
| Oportunidades identificadas | Ações de crescimento orgânico geradas com evidência |

---

## 11. Planos Detalhados por Fase

| Fase | Status / Obrigação | Documento | Marco / Critério de Aceite |
| ---- | ------------------ | --------- | -------------------------- |
| **Fase 0** | Obrigatória | [fase-0-fundacao-e-arquitetura.md](./fase-0-fundacao-e-arquitetura.md) | `packages/seo-core`, migração `301`, `seo_crawl_frontier`, políticas por rota, SSRF completo (HTTP + Playwright), R2 privado, API única `api/seo.js` e RBAC real (`owner/admin/member/viewer`). |
| **Fase 1** | Obrigatória | [fase-1-crawler-engine.md](./fase-1-crawler-engine.md) | Crawler HTTP + Playwright isolado (com runtime definido e fronteira persistente) rastreia as 4 propriedades da Yesode com segurança. |
| **Fase 2** | **Marco de Validação (MVP)** | [fase-2-audit-e-action-center.md](./fase-2-audit-e-action-center.md) | Auditoria determinística em 3 níveis, diff, causa-raiz, Action Center (`Verified` com cobertura completa), abertura básica de GitHub Issue e relatórios. |
| **Hardening MVP** | **Obrigatório (P0–P2)** | [plano-hardening-mvp-p0-p2.md](./plano-hardening-mvp-p0-p2.md) | Correção de SSRF no Playwright, verificação de domínio externo, XSS no HTML, fila 100% assíncrona, heartbeat/retries, R2 obrigatório + retenção, persistência de links/sitemap/robots, `crawl_run_id` em recomendações e CI obrigatório. |
| **Fase 3** | Pós-gate | [fase-3-search-performance.md](./fase-3-search-performance.md) | GSC (janela 2–3d, UPSERT idempotente, cobertura parcial) + Lighthouse (`tbt_ms`, mediana de 3 runs) + CrUX (`inp_p75_ms`), seguido por Bing REST. |
| **Fase 4** | Sob demanda (pós-gate) | [fase-4-keyword-e-competitor-intelligence.md](./fase-4-keyword-e-competitor-intelligence.md) | DataForSEO sob `SearchDataProviderPort`, clusters, canibalização, concorrentes comerciais vs. orgânicos e perfil estimado de links. |
| **Fase 5** | Posterior (pós-gate) | [fase-5-content-e-ai-search-intelligence.md](./fase-5-content-e-ai-search-intelligence.md) | Recomendações editoriais assistidas (sem autopublicação) + observações amostrais documentadas em mecanismos generativos + Bing AI Performance. |
| **Fase 6** | Escala / Produto (pós-gate) | [fase-6-automacao-e-produto-comercial.md](./fase-6-automacao-e-produto-comercial.md) | Draft PRs assistidos, CI Quality Gate objetivo unificado a `verify-seo.ts`, webhooks pós-deploy, Portal com `seo_portal_grants` (BOLA/IDOR), Labs público via `packages/seo-core` e eventual SaaS. |
