# Yesode — Plano de Implementação: Credibilidade dos Casos, Evolução do Labs e Narrativa do Ecossistema

- **Data:** 2026-12-08
- **Escopo:** `apps/site`, `apps/labs`, `apps/portal`, `packages/shared/src/i18n/locales/*`, `tests/integration/seo-truthfulness.test.ts`
- **Objetivo:** alinhar a comunicação institucional e técnica do ecossistema para que cada aplicação cumpra seu papel exato (Aquisição/Autoridade, Demonstração Técnica, Governança Interna e Retenção), eliminando inconsistências nos estudos de caso.

---

## 1. Diagnóstico Confirmado no Código

Uma varredura direta nos arquivos de tradução (`pt.json`, `en.json`, `es.json`) e `llms-full.txt` confirmou a divergência apontada:

1. **Inconsistência nos estudos de caso (Prioridade Alta):**
   - **Home (`pt.json` L94–118, `en.json` L100–118, `es.json` L94–118):** rotula os 3 exemplos como *"Cenário Ilustrativo"* / *"Illustrative Scenario"* / *"Escenario Ilustrativo"*.
   - **Página `/cases` e CTAs (`pt.json` L489, L511, L686–749; `en.json` L489, L706–749; `es.json` L489, L511, L686–749):** afirma *"Projetos reais anonimizados"*, *"Estudos de Caso Auditados"*, *"Como comprovamos 62% menos lead time"* e *"Auditado pelos relatórios financeiros"* para as métricas `-62%` e `-93%`.
   - **`apps/site/public/llms-full.txt` (L26–27):** descreve `/pt/cases` como *"illustrative reference architectural scenarios"*.
2. **Posicionamento do Yesode Labs (`apps/labs`):**
   - Hoje entrega 3 utilitários públicos (`Pix QR`, `Media Downloader`, `Sticker Studio`) e 1 simulação de engenharia (`ObservatoryDemoPage`, que já identifica corretamente o uso de dados sintéticos no navegador).
   - Falta evidência interativa de problemas corporativos reais (idempotência, retries, filas/outbox, consistência transacional e arquitetura de domínios).
3. **Papel do Portal (`apps/portal`):**
   - Já implementa acompanhamento de projetos, marcos, entregáveis, aprovações, solicitações e visão financeira; precisa ser apresentado no Site como prova de **governança e transparência pós-contratação**, sem linguagem de aquisição dentro do Portal.

---

## 2. Plano de Implementação por Fases

### Fase 0 — Decisão de Verdade Institucional (Pré-requisito de Conteúdo)
**Objetivo:** definir com os sócios a classificação exata de cada métrica publicada (`-62% lead time`, `-93% cancelamentos`, etc.).

- **Entregas:**
  1. Classificar formalmente cada caso em uma das duas categorias:
     - **Caso Comprovado:** possui projeto real identificável internamente e métrica verificável.
     - **Cenário de Referência Arquitetural:** simulação ou padrão de referência sem auditoria externa publicada.
  2. Regra de ouro: **nunca** rotular um cenário ilustrativo como *"projeto real anonimizado"* ou *"métrica auditada"*.

---

### Fase 1 — Unificação dos Estudos de Caso e Blindagem em Testes (Prioridade Alta)
**Arquivos:** `packages/shared/src/i18n/locales/{pt,en,es}.json`, `apps/site/src/marketing/**`, `apps/site/public/llms.txt`, `apps/site/public/llms-full.txt`, `tests/integration/seo-truthfulness.test.ts`.

- **Entregas:**
  1. **Alinhar 100% das chaves `pt`, `en` e `es`** em Home, `/enterprise`, `/business` e `/cases`:
     - Remover contradições como *"Projetos reais anonimizados"*, *"Estudos de Caso Auditados"*, *"Como comprovamos 62%..."* e *"Auditado pelos relatórios..."* onde o conteúdo for cenário ilustrativo.
     - Adotar classificação uniforme (*"Cenário de Referência Arquitetural"* + explicação técnica do antes/depois arquitetural e KPI alvo de referência), mantendo em seção separada apenas resultados reais comprovados (se houver).
  2. **Sincronizar `llms.txt` e `llms-full.txt`:** garantir que os arquivos lidos por LLMs usem exatamente a mesma nomenclatura da Home e de `/cases`.
  3. **Expandir `tests/integration/seo-truthfulness.test.ts`:** adicionar asserções automatizadas que falhem caso chaves de `cases` misturem rótulo ilustrativo com afirmações de auditoria/comprovação sem evidência.

- **Critério de aceite:** Home, `/cases`, `pt/en/es`, `llms.txt` e `llms-full.txt` contam exatamente a mesma história; `seo-truthfulness.test.ts` protege contra regressão.

---

### Fase 2 — Evolução do Yesode Labs para Laboratório Público de Engenharia
**Arquivos:** `apps/labs/src/catalog/LabsRoutes.tsx`, novos módulos em `apps/labs/src/engineering-labs/`, `scripts/generate-sitemap.ts`, `scripts/prerender.ts`, `apps/site/public/llms*.txt`.

- **Entregas:**
  1. **Reorganizar o catálogo do Labs** em duas categorias explícitas:
     - **Laboratório de Engenharia (Enterprise/Business):** demonstrações interativas de arquitetura corporativa.
     - **Utilitários Públicos:** Pix QR, Media Downloader e Sticker Studio.
  2. **Implementar 2 novas demos interativas client-side (explicitamente rotuladas como simulações didáticas):**
     - **Idempotency & Resilient Webhook Lab (`/idempotency`):** usuário dispara requisições/webhooks concorrentes ou duplicados com e sem `Idempotency-Key`, visualizando retry com exponential backoff, jitter e prevenção de cobrança dupla.
     - **Unit of Work & Transactional Outbox Lab (`/outbox`):** simulação visual passo a passo de falha na 2ª escrita (estado inconsistente sem transação vs. rollback integral + entrega via Outbox).
  3. **Preservar transparência no `ObservatoryDemoPage`:** manter o aviso claro de que os dados são sintéticos gerados no navegador.
  4. **Atualizar SEO do Labs:** adicionar rotas multilíngues (`pt`, `en`, `es`) em `generate-sitemap.ts`, `prerender.ts` e `verify-seo.ts`.

- **Critério de aceite:** um CTO/diretor que visita `labs.yesode.com` encontra provas práticas de engenharia resiliente (além de utilitários), com zero promessas falsas de dados reais de produção.

---

### Fase 3 — Narrativa Unificada do Ecossistema (Site + Portal)
**Arquivos:** `packages/shared/src/i18n/locales/{pt,en,es}.json`, páginas institucionais em `apps/site/src/marketing/`, `apps/portal/src/`.

- **Entregas:**
  1. **Seção "Como operamos na prática" no Site (`/enterprise` e `/business`):** conectar os 4 papéis do ecossistema:
     - **Site + Guias** (descoberta e clareza técnica antes da contratação)
     - **Yesode Labs** (demonstração prática de engenharia)
     - **Console Interno** (governança de CRM, financeiro e auditoria)
     - **Portal do Cliente** (acompanhamento pós-contratação de marcos, entregáveis, aprovações e financeiro).
  2. **Reforço de governança no Portal (`apps/portal`):** manter a experiência focada em retenção e transparência (histórico de versões de entregáveis, trilha de aprovações, status de marcos e solicitações), sem CTAs de venda/aquisição.

- **Critério de aceite:** o discurso comercial do Site aponta para o Labs como prova técnica pré-contratação e para o Portal como garantia de transparência pós-contratação.

---

### Fase 4 — Validação Final
- Executar e aprovar:
  - `pnpm run check:i18n`
  - `pnpm run lint`
  - `pnpm run typecheck`
  - `pnpm run build:apps` (inclui `prerender` e `verify:seo`)
  - `pnpm run test` (incluindo `seo-truthfulness.test.ts` ampliado)

---

## 3. Ordem Recomendada de Execução

1. **Fase 0 + Fase 1** (prioridade máxima — corrige a inconsistência de credibilidade nos estudos de caso).
2. **Fase 2** (evolução do Yesode Labs com `/idempotency` e `/outbox`).
3. **Fase 3** (conexão narrativa Site ↔ Labs ↔ Console ↔ Portal).
4. **Fase 4** (validação automatizada completa).
