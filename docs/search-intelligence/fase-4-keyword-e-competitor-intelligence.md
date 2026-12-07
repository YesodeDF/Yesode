# Fase 4 — Keyword & Competitor Intelligence (Sob Demanda)

- **Pré-requisito:** Aprovação do **Gate de 5 perguntas** + **demanda comprovada** (necessidade real de pesquisa de mercado interna ou clientes pagando por inteligência competitiva/palavras-chave). **Não antecipar** para evitar transformar o produto em um Semrush limitado antes da hora.
- **Critério de aceite da fase:** Gerar oportunidades de busca ligadas a páginas existentes ou novas intenções comerciais, distinguindo **concorrentes comerciais vs. concorrentes orgânicos** e separando explicitamente **dados observados** de **estimativas de terceiros**.

---

## 1. Camada Agnóstica de Fornecedor (`SearchDataProviderPort`)

- Toda consulta de SERP, volume, dificuldade e backlinks passa por `SearchDataProviderPort`, desacoplando o produto de qualquer fornecedor específico:
  - `fetchKeywordMetrics(keywords[], lang, location)`
  - `fetchKeywordSuggestions(seed, lang, location)`
  - `fetchSerpSnapshot(keyword, engine, location, device)`
  - `fetchDomainCompetitors(domain, lang, location)`
  - `fetchBacklinkSummary(domain)`
- **Primeiro adaptador:** `DataForSeoProvider.ts`, com cache por TTL (7d para volumes, 24h–7d para SERPs, 7–14d para backlinks), prévia obrigatória de custo estimado na UI antes de disparar lotes, registro de custo por chamada em `seo_api_usage_ledger` e circuit breaker no `monthly_budget_usd` da propriedade.

---

## 2. Keyword Intelligence (`apps/console/src/seo/keywords/`)

- **Inventário e Mapeamento (`seo_keywords`):** palavras-chave por propriedade, idioma (`pt`, `en`, `es`), país, intenção (`informational | commercial | transactional | navigational`) e mapeamento `keyword → target_page_id`.
- **Clusterização Semântica por SERP Overlap:** agrupamento determinístico baseado na sobreposição real de URLs no Top 10 da SERP, destacando clusters comerciais sem página correspondente.
- **Detector de Canibalização:** cruza `seo_search_analytics_daily` (GSC) + `seo_serp_snapshots` para identificar múltiplas URLs próprias competindo pela mesma intenção e sugerir consolidação no Action Center.

---

## 3. Competitor Intelligence (`apps/console/src/seo/competitors/`)

- **Distinção obrigatória no modelo de concorrentes (`competitor_type`):**
  - **`commercial`** (concorrente comercial): empresa que disputa o mesmo cliente B2B (ex.: consultorias/software houses enterprise).
  - **`organic`** (concorrente orgânico): domínio que aparece nas mesmas consultas da SERP e disputa atenção/visibilidade (ex.: portais técnicos, documentação, blogs de nicho), mesmo não vendendo o mesmo serviço.
- **Análises comparativas:**
  - Palavras-chave compartilhadas vs. exclusivas (Keyword Gap).
  - Páginas concorrentes com maior visibilidade estimada e temas editoriais.
  - **Perfil de Links e Sinais Externos:** domínios de referência e backlinks estimados (jamais apresentados como "autoridade absoluta" nem equiparados a medições diretas do crawler/GSC).
  - Lacunas de conteúdo (Content Gaps) onde 2+ concorrentes rankeiam no Top 10 e a propriedade monitorada está ausente ou fora do Top 20.
- **Proveniência obrigatória:** todo valor estimado exibe origem (`DataForSEO`) e data de coleta (`collected_at`).

---

## 4. Extensão de Banco de Dados (`apps/console/database/search-intelligence/303_seo_keywords_competitors.sql`)

Criada **somente** quando a Fase 4 for aprovada:
- `seo_keywords` (`id`, `property_id`, `keyword`, `lang`, `country`, `intent`, `cluster_key`, `target_page_id`, `source`, `collected_at`)
- `seo_serp_snapshots` (`id`, `keyword_id`, `engine`, `device`, `position`, `ranking_url`, `serp_features_json`, `search_volume_est`, `difficulty_est`, `source`, `collected_at`)
- `seo_competitors` (`id`, `property_id`, `competitor_domain`, **`competitor_type` [`commercial | organic`]**, `segment`, `active`, `created_at`)
- `seo_backlink_snapshots` (`id`, `property_id`, `target_domain`, `referring_domains_est`, `backlinks_est`, `top_anchors_json`, `source`, `collected_at`)
- `seo_api_usage_ledger` (`id`, `property_id`, `provider`, `endpoint`, `cost_usd`, `cache_hit`, `created_at`)

---

## 5. Interface no Console (`/seo/keywords` e `/seo/competitors`)

- **`/seo/keywords`**: pesquisa com confirmação de custo estimado antes da execução, clusters, mapa keyword → página, alertas de canibalização e envio para o Action Center.
- **`/seo/competitors`**: filtro por concorrente **Comercial vs. Orgânico**, Keyword Gap, Content Gaps e **Perfil de Links e Sinais Externos** claramente rotulados como estimativas.
- Atualização da dimensão **`Perfil de Links e Sinais Externos`** no Overview (`/seo`).

---

## 6. Verificação e Critérios de Aceite da Fase 4

- [ ] Migração `303_seo_keywords_competitors.sql` validada em `@electric-sql/pglite` e Neon Postgres.
- [ ] `SearchDataProviderPort` validado com provedor mock + adaptador `DataForSeoProvider` isolado.
- [ ] Cache TTL e `SeoBudgetGuard` bloqueiam estouro de orçamento (testes unitários).
- [ ] Concorrentes classificados corretamente em `commercial` vs. `organic`.
- [ ] 100% dos indicadores de terceiros exibem selo de estimativa + `source` + `collected_at`.
- [ ] **Aplicar o Gate de 5 perguntas** antes de avançar para a Fase 5.
