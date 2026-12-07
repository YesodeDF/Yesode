# Fase 5 — Content Intelligence & AI Search Intelligence (Observações Amostrais)

- **Pré-requisito:** Aprovação do **Gate de 5 perguntas** após validação das fases anteriores.
- **Critério de aceite da fase:** Gerar recomendações editoriais assistidas com evidência (sem autopublicação) e registrar **observações amostrais** auditáveis de menções, citações e fontes externas em mecanismos generativos + Bing AI Performance, com método de coleta validado, controle de custo e transparência metodológica completa.

---

## 1. Content Intelligence (`apps/console/src/seo/content/`)

### Regra Editorial Inviolável
- A IA generativa **recomenda e explica** com base em evidências comparativas; **nunca** publica conteúdo automaticamente nem gera artigos em massa.
- Provedor plugável via `AiProviderPort` (ex.: OpenRouter ou equivalente) com controle de custo em `seo_api_usage_ledger` e sanitização prévia de dados sensíveis.

### Capacidades
1. **Análise de Intenção e Cobertura de Subtópicos:** compara snapshots do conteúdo principal (`<main>`) de páginas próprias com páginas concorrentes top-ranking (Fase 4), apontando subtópicos e perguntas sem resposta.
2. **Duplicação Semântica e Conteúdo Desatualizado:** detecta sobreposição de tema entre páginas internas e páginas com queda sustentada no GSC (60–90 dias).
3. **Sugestões Editoriais e Links Internos:** recomenda melhorias de títulos, headings e oportunidades de linkagem interna a partir de páginas mais fortes para páginas estratégicas com poucos inlinks.
4. **Aprovação Humana no Action Center:** toda sugestão editorial vira tarefa revisável em `seo_tasks`.

---

## 2. AI Search Intelligence — Observações Amostrais (`apps/console/src/seo/ai-search/`)

### Premissas Técnicas Obrigatórias
- **Distinção Plataforma vs. API de Modelo:** uma chamada direta à API de um LLM **não** equivale automaticamente ao que um usuário vê na interface web do ChatGPT, Gemini ou Copilot com busca habilitada. O sistema registra explicitamente o método de coleta e se a busca web estava ativa.
- **Zero scraping frágil:** não construir automações frágeis raspando interfaces privadas de produtos de IA. Cada mecanismo integrado precisa ter método de coleta oficial ou validado (APIs oficiais com web search/grounding, SERP AI Overview via provedor autorizado, ou importação estruturada de relatórios oficiais).
- **Nomenclatura honesta:** chamar sempre de **Observações Amostrais de IA**, nunca de "ranking de IA" ou cobertura total de tráfego.

### Metadados Obrigatórios por Observação (`seo_ai_observations`)
Cada execução de prompt da biblioteca padronizada (`seo_ai_prompts`) grava obrigatoriamente:
- `collection_method` (`official_search_api | serp_ai_overview_provider | bing_ai_import`)
- `engine` (`chatgpt | google_aio | google_ai_mode | gemini | copilot | perplexity | claude | bing_ai`)
- `model_version` (modelo e versão exatos utilizados)
- `region` e `lang`
- `web_search_enabled` (boolean)
- `prompt_id`, `prompt_hash` e `prompt_text_snapshot` (garantindo reprodutibilidade mesmo se o prompt for editado depois)
- `sample_size` (número de execuções/amostras na rodada)
- `estimated_cost_usd` (vinculado a `seo_api_usage_ledger` com teto mensal em `SeoBudgetGuard`)
- `collected_at` (data e hora exatas)
- `brand_mentioned`, `domain_cited`, `cited_urls_json`, `competitors_json`, `sources_json` (fontes externas efetivamente citadas)
- `is_sample = true` (sempre marcado como amostra)

### Bing AI Performance
- Integrar dados oficialmente disponibilizados via API quando suportados **e** oferecer importador estruturado (CSV/JSON) para os relatórios exportados do Bing Webmaster Tools (citações, páginas referenciadas e consultas de grounding), preservando `collection_method = 'bing_ai_import'` e `is_sample = true`.

---

## 3. Extensão de Banco de Dados (`apps/console/database/search-intelligence/304_seo_content_ai_tables.sql`)

Criada **somente** quando a Fase 5 for aprovada:
- `seo_ai_prompts` (`id`, `property_id`, `topic`, `lang`, `region`, `prompt_text`, `schedule_cron`, `sample_size`, `active`, `created_at`)
- `seo_ai_observations` (todos os metadados obrigatórios listados acima)
- `seo_content_audits` (`id`, `property_id`, `page_id`, `intent_analysis_json`, `missing_subtopics_json`, `internal_link_suggestions_json`, `provider`, `model_version`, `estimated_cost_usd`, `collected_at`)

---

## 4. Interface no Console (`/seo/content` e `/seo/ai-visibility`)

- **`/seo/content`**: lacunas de intenção/subtópicos, páginas desatualizadas, sugestões de headings e oportunidades de links internos enviáveis ao Action Center.
- **`/seo/ai-visibility`**: biblioteca de prompts, matriz de **observações amostrais** (exibindo método, modelo, região, busca on/off, amostras e data), páginas citadas, concorrentes mencionados, **fontes externas citadas** (para direcionar autoridade/PR) e importador do Bing AI Performance.
- Atualização das dimensões **`Conteúdo e Relevância`** e **`Visibilidade em IA (amostragem)`** no Overview (`/seo`).

---

## 5. Verificação e Critérios de Aceite da Fase 5

- [ ] Migração `304_seo_content_ai_tables.sql` validada em `@electric-sql/pglite` e Neon Postgres.
- [ ] `AiProviderPort` validado com fixtures determinísticas (zero autopublicação).
- [ ] Toda `seo_ai_observations` grava método de coleta, modelo/versão, região/idioma, `web_search_enabled`, `prompt_hash`, `sample_size`, `estimated_cost_usd`, `collected_at` e `is_sample = true`.
- [ ] Importador do Bing AI Performance valida esquema e mantém aviso amostral na UI e nos relatórios.
- [ ] Nenhuma dependência de scraping frágil em interfaces privadas de IAs; `SeoBudgetGuard` bloqueia estouro de custo.
- [ ] **Aplicar o Gate de 5 perguntas** antes de avançar para a Fase 6.
