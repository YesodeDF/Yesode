# Fase 3 — Search Performance & Performance Intelligence (GSC, Lighthouse, CrUX e Bing REST)

- **Pré-requisito:** Aprovação do **Gate de 5 perguntas** após validação real do MVP (Fase 2) nas 4 propriedades da Yesode.
- **Sequência interna recomendada:** Começar com **Google Search Console + Lighthouse + CrUX**. Acrescentar **Bing Webmaster REST** somente após validar o fluxo principal.
- **Critério de aceite da fase:** Visão histórica em `console.yesode.com/seo/performance` cruzando dados do crawler com GSC (Analytics + URL Inspection), Lighthouse Lab (`tbt_ms`, mediana de 3 execuções), CrUX Field (`inp_p75_ms`) e Bing REST, respeitando atrasos, cotas, idempotência e cobertura parcial na arquitetura de sincronização.

---

## 1. Conectores de Dados (`apps/console/src/seo/connectors/`)

### 1.1 Google Search Console (`GoogleSearchConsoleConnector.ts`)
- **Autenticação:** OAuth 2.0 (ou Service Account) com tokens criptografados em `seo_integrations` (AES-256-GCM) e renovação automática.
- **Arquitetura de Sincronização (tratando limitações oficiais no backend, não só na UI):**
  - **Atraso de disponibilidade (2 a 3 dias):** o agendador diário sincroniza uma janela deslizante retroativa (`D-5` até `D-2`, reconciliando dias ainda provisórios) em vez de assumir dados finais em `D-1`.
  - **Idempotência via UPSERT:** `ON CONFLICT (property_id, source, date, page_url, query, country, device) DO UPDATE` garantindo que re-sincronizações da janela `D-5..D-2` atualizem valores provisórios sem jamais duplicar impressões ou cliques.
  - **Paginação e cotas:** paginação controlada (`startRow` / `rowLimit = 25000`), rate limiting por propriedade e gravação explícita de `is_partial_coverage` + `row_limit_reached` quando a resposta atingir o teto ou sofrer agregação/anonimização do Google.
  - Classificação configurável de consultas **brand vs. non-brand**.
  - Detecção de oportunidades: páginas em posições **5–20** com alto volume de impressões e páginas com muitas impressões e CTR baixo.
- **URL Inspection API:**
  - Execução controlada por cota diária para URLs prioritárias ou com ocorrências abertas.
  - Confronto **Crawler Yesode vs. Google:** `canonical` declarada vs. `googleSelectedCanonical`, `verdict`, `coverageState`, `robotsTxtState` e `lastCrawlTime`.
  - Dispara ocorrência `GSC_CANONICAL_DIVERGENCE` ou `GSC_NOT_INDEXED_PRIORITY_PAGE` no Action Center quando houver divergência real.

### 1.2 Performance Intelligence — Lab vs. Field Estritamente Separados
- **Regra rígida:** Nunca misturar métricas de laboratório (Lighthouse) com métricas reais de campo (CrUX) na mesma coluna ou gráfico.
- **Lighthouse Lab (`LighthouseRunner.ts`):**
  - Executado no worker isolado em condições controladas (`mobile` e `desktop`).
  - **Mediana de 3 execuções:** executar 3 medições por URL/dispositivo e persistir a **mediana** (evitando ruído de infraestrutura de uma única execução).
  - **Sem bloqueio indiscriminado de recursos:** não bloquear fontes ou recursos de terceiros indiscriminadamente durante o teste de velocidade, para não distorcer a experiência real medida.
  - Métricas coletadas: `lcp_ms`, **`tbt_ms`** (Total Blocking Time — métrica de laboratório), `cls`, `ttfb_ms`, peso de recursos (`js_bytes`, `css_bytes`, `img_bytes`, `font_bytes`) e oportunidades vinculadas às rotas/assets responsáveis.
- **Chrome UX Report (`CruxApiConnector.ts`):**
  - Consulta direta à **CrUX API** oficial do Google por origem e por URL (sem depender indefinidamente de campos de campo do PSI API).
  - Métricas coletadas por `form_factor` (`PHONE | DESKTOP`): `lcp_p75_ms`, **`inp_p75_ms`** (Interaction to Next Paint — métrica de campo), `cls_p75`, `ttfb_p75_ms`.
  - Quando não houver amostra suficiente (`404 / no data`), gravar `has_data = false` e exibir estado explícito `"Sem amostra CrUX suficiente"` sem substituir pelo Lighthouse.

### 1.3 Bing Webmaster Tools (`BingWebmasterRestConnector.ts` — após validar GSC + Speed)
- **Restrição obrigatória:** Usar exclusivamente as **APIs REST atuais** do Bing Webmaster (APIs SOAP e POX foram aposentadas em 31/08/2026).
- Coleta desempenho orgânico, palavras-chave, links de entrada e estatísticas de crawl com `source = 'bing_webmaster_rest'` e `collected_at`.

---

## 2. Extensão de Banco de Dados (`apps/console/database/search-intelligence/302_seo_performance_tables.sql`)

Criada **somente** quando a Fase 3 for aprovada:
- `seo_search_analytics_daily` (`property_id`, `source` [`gsc | bing_rest`], `date`, `page_url`, `query`, `is_brand`, `country`, `device`, `impressions`, `clicks`, `ctr`, `avg_position`, `is_partial_coverage`, `is_provisional`, `collected_at`) — **UNIQUE `(property_id, source, date, page_url, query, country, device)`**.
- `seo_url_inspections` (`property_id`, `page_id`, `source`, `verdict`, `coverage_state`, `user_canonical`, `google_canonical`, `robots_state`, `last_crawl_time`, `raw_json`, `collected_at`).
- `seo_speed_lab_snapshots` (`property_id`, `page_id`, `device`, `runs_count`, `lcp_ms`, **`tbt_ms`**, `cls`, `ttfb_ms`, `js_bytes`, `css_bytes`, `img_bytes`, `font_bytes`, `opportunities_json`, `report_uri`, `collected_at`).
- `seo_speed_crux_snapshots` (`property_id`, `scope` [`origin | url`], `target_url`, `form_factor`, `lcp_p75_ms`, **`inp_p75_ms`**, `cls_p75`, `ttfb_p75_ms`, `has_data`, `collected_at`).

---

## 3. Interface no Console (`/seo/performance`)

- **Aba Busca Orgânica:** seletor de fonte (`GSC`, `Bing REST`), aviso claro de atraso 2–3 dias e cobertura parcial, tabela de oportunidades (posições 5–20 e alto volume/baixo CTR) e painel **Crawler vs. URL Inspection**.
- **Aba Velocidade:** blocos separados **Dados Reais de Usuários (CrUX p75 — LCP, INP, CLS)** vs. **Laboratório Controlado (Lighthouse mediana de 3 runs — LCP, TBT, CLS, peso de assets)**.
- Atualização da dimensão **`Desempenho Orgânico`** no Overview (`/seo`).

---

## 4. Verificação e Critérios de Aceite da Fase 3

- [ ] Migração `302_seo_performance_tables.sql` validada em `@electric-sql/pglite` e Neon Postgres.
- [ ] Sincronização GSC trata janela retroativa `D-5..D-2`, UPSERT idempotente sem duplicação, paginação, cotas e flag `is_partial_coverage`.
- [ ] `tbt_ms` (Lab) e `inp_p75_ms` (CrUX Field) armazenados em tabelas/colunas separadas; Lighthouse calcula mediana de 3 runs sem bloquear recursos legítimos.
- [ ] Zero uso de endpoints SOAP/POX do Bing.
- [ ] Divergências de canonical (Crawler vs. Google) e quedas de tráfego geram tarefas acionáveis no Action Center.
- [ ] **Aplicar o Gate de 5 perguntas** antes de avançar para a Fase 4.
