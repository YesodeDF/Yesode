# Fase 2 — Technical SEO Audit, Action Center e GitHub Issue Básica (MVP Real)

- **Objetivo:** Entregar o **MVP utilizável em `console.yesode.com/seo`**, fechando o ciclo completo: **Rastrear → Auditar em 3 níveis (`Erro técnico`, `Aviso`, `Oportunidade`) → Comparar com execução anterior (Diff) → Agrupar por causa-raiz → Acompanhar no Action Center + abrir GitHub Issue → Comprovar correção (`Verified` com cobertura completa) → Exportar relatório**.
- **Critério de aceite da fase (Marco de Validação do MVP):** Reproduzir a auditoria completa das 4 propriedades da Yesode, gerar recomendações com explicação clara de impacto e baixa taxa de falsos positivos, abrir uma GitHub Issue a partir do Action Center e comprovar a resolução após novo crawl com cobertura completa das URLs afetadas.

---

## 1. SEO Rule Engine Determinístico (`packages/seo-core/src/rules/`)

Cada avaliador é uma função pura e determinística (reutilizável tanto no Console quanto no CI Quality Gate futuro) que retorna `{ issueCode, classification, severity, pageId, foundValue, expectedValue, whyItMatters, evidence, fingerprint }`, onde `fingerprint = sha256(property_id + ':' + normalized_url + ':' + issue_code)`.

As regras são classificadas em **três níveis explícitos** (nunca inflando heurísticas como erros críticos):
- **`error` (Erro técnico):** situação objetivamente incorreta (ex.: página pública `indexable` bloqueada com `noindex`, 5xx, soft 404, loop de redirect, JSON-LD inválido).
- **`warning` (Aviso):** potencialmente problemático dependendo do contexto (ex.: título duplicado, H1 ausente, múltiplos H1, sinal de conteúdo curto).
- **`opportunity` (Oportunidade):** melhoria recomendada sem afirmar defeito (ex.: meta description ausente, heurística de truncamento de título/description).

### Calibração das Regras Principais (alinhada à documentação do Google)

| Regra | Classificação | Observação técnica |
| ----- | ------------- | ------------------ |
| HTTP 5xx / 4xx em link interno ou sitemap | `error` | Defeito objetivo de disponibilidade ou link quebrado |
| Soft 404 em rota inexistente (`Soft404Probe`) | `error` | Catch-all HTTP 200 desperdiça crawl budget e polui índice |
| Conflito com `seo_property_route_policies` (`noindex` indevido ou ausente) | `error` | Avaliado contra `access_policy` × `expected_indexation` da rota |
| Canonical apontando para non-200, outro idioma ou URL inválida | `error` | Origem arquitetural de desindexação/duplicação |
| JSON-LD com sintaxe inválida | `error` | Impede leitura de dados estruturados |
| Loop de redirect ou cadeia `> 1` hop | `error` / `warning` | Loop = `error`; cadeia > 1 ou 302 em mudança permanente = `warning` |
| `title` ausente | `error` | Elemento essencial para busca |
| `title` duplicado | `warning` | Aviso relevante em páginas indexáveis distintas |
| `title` longo (`> 60` chars) | `opportunity` | **Heurística** (Google não define limite fixo; apenas risco de truncamento visual) |
| `meta description` ausente | `opportunity` | Oportunidade de melhoria de snippet/CTR |
| `meta description` longa (`> 155` chars) | `opportunity` | **Heurística** de truncamento, não erro |
| `H1` ausente ou múltiplos `H1` | `warning` | Aviso estrutural (nunca erro crítico) |
| Conteúdo principal curto (`< 250` palavras em `<main>` de página indexável) | `warning` | **Sinal para investigação** (Google não exige contagem mínima de palavras) |
| Duplicação exata de `<main>` (`main_content_hash`) | `warning` | Comparado apenas sobre conteúdo principal, evitando falsos positivos por header/footer |
| Ausência de `x-default` em `hreflang` | `opportunity` (condicional) | Aplicável apenas quando existe página de fallback/seletor de idioma |
| `FAQPage` ausente | **Não é regra** | Rich results de `FAQPage` são restritos pelo Google a sites governamentais/saúde autoritativos |

> **Regra de ouro do motor:** toda ocorrência explica *por que importa* (`why_it_matters`), mostra *valor encontrado vs. esperado* e aponta a origem provável.

---

## 2. Diff Engine & Agrupamento por Causa-Raiz

- **AuditDiffService (`apps/console/src/seo/audit/AuditDiffService.ts`):**
  - Compara `current_run` vs `previous_completed_run` via `fingerprint`, separando `new` (regressões), `persisting` e `resolved` — considerando apenas URLs com `status = 'completed'` na frontier de ambos os runs (URL que deu timeout nunca conta como "resolvida").
  - Detecta alterações estruturais: páginas novas/removidas, mudanças em `canonical`, `robots.txt`, `sitemap.xml` e quedas relevantes de palavras no HTML inicial.
- **RecommendationEngine (`apps/console/src/seo/audit/RecommendationEngine.ts`):**
  - Agrupa ocorrências repetitivas por padrão arquitetural (ex.: 35 rotas inválidas geradas por links relativos no Footer → 1 recomendação consolidada com 35 URLs afetadas).
  - Calcula prioridade determinística (sem IA inventando notas) e atualiza as 3 dimensões disponíveis no MVP (`Saúde Técnica`, `Qualidade de Indexação`, `Conteúdo e Relevância`).

---

## 3. Action Center (`seo_tasks`), GitHub Issue Básica e Verificação Rigorosa

- **Ciclo de vida:**
  `Detected → Triaged → Planned → In Progress → Fixed → Verified`
- **Abertura básica de GitHub Issue (antecipada para gerar valor imediato no MVP):**
  - Botão **"Abrir GitHub Issue"** no Action Center (`GithubIssuePort`, token com escopo mínimo `issues:write` criptografado em `seo_integrations`, permissão `member+`).
  - Preenche automaticamente: título, classificação, problema, causa-raiz provável, URLs afetadas, encontrado vs. esperado, link para o snapshot no Console e critério objetivo de verificação; grava `github_issue_url` em `seo_tasks` e evento em `AuditLogService`.
- **Regra rigorosa de transição `Fixed → Verified` (zero falsos verificados):**
  - Ao mover uma tarefa para `Fixed`, congelar a lista exata de `affected_urls_json` e `affected_fingerprints_json`.
  - Um item **nunca** passa para `Verified` apenas porque o fingerprint não apareceu no novo run. É obrigatório comprovar:
    1. **Cobertura completa:** 100% das `affected_urls` congeladas foram rastreadas com `status = 'completed'` na `seo_crawl_frontier` do `verified_run_id` (sem timeout, erro do worker ou corte por `max_pages`).
    2. **Execução bem-sucedida das regras** sobre todos esses snapshots.
    3. **Ausência confirmada** de todos os `affected_fingerprints` no novo run.
  - Se faltar cobertura em qualquer URL, manter em `Fixed` com indicador `verification_incomplete` listando as URLs pendentes. Se um item `Verified` reaparecer em um run futuro, marcar como **reincidente**.

---

## 4. API Consolidada (`apps/console/api/seo.js`) & Interface (`/seo/*`)

### Rotas sob o endpoint único `apps/console/api/seo.js` (protegidas por `AdminAuthGuard` + `AuthorizationGuard`)
- `GET / POST / PATCH /api/seo/properties` (`viewer` lê; `admin+` muta)
- `GET / POST /api/seo/crawls` e `POST /api/seo/crawls/:id/cancel` (`member+` dispara/cancela)
- `GET /api/seo/audits/:runId/summary`, `/issues`, `/pages`, `/diff` (`viewer+`)
- `GET /api/seo/snapshots/:snapshotId` — download autenticado + auditado do snapshot sanitizado no R2 (`viewer+`)
- `GET / POST / PATCH /api/seo/tasks` e `POST /api/seo/tasks/:id/github-issue` (`member+`)
- `POST / GET /api/seo/reports` — geração e exportação CSV, JSON e PDF/HTML imprimível (`member+` gera; `viewer+` baixa)

### Interface no Console (`AdminLayout.tsx` + `AdminRoutes.tsx` sob `/seo/*`)
Painel orientado a **decisão** (não a gráficos decorativos):
- **Overview (`/seo`):**
  - Cards objetivos: `Properties` (4), `Crawl coverage`, `Issues open` (quebrado por `Erro / Aviso / Oportunidade`), `Verified since last audit`.
  - Blocos de decisão imediatos:
    1. **O que está errado?** (erros técnicos agrupados por causa-raiz)
    2. **O que está piorando?** (novas regressões no diff)
    3. **O que precisa ser corrigido?** (fila priorizada do Action Center)
    4. **O que foi resolvido com evidência?** (itens `Verified`)
  - Lista das 4 propriedades com políticas de rota e botão **"Executar Auditoria"**.
- **Navegação:** `Overview` · `Site Audit` · `Pages & Diff` · `Actions` · `Reports`.
- **Inspetor de Página (`/seo/pages/:pageId`):** HTML inicial vs. DOM renderizado lado a lado, cadeia de redirects, cabeçalhos, metadados/canonical/hreflang, JSON-LD e ocorrências.

---

## 5. Verificação e Critérios de Aceite da Fase 2 (Gate do MVP)

- [ ] Todos os **11 itens obrigatórios do MVP** concluídos em [execucao.md](./execucao.md).
- [ ] Testes de integração validando:
  - Classificação em 3 níveis (`error | warning | opportunity`) sem inflar heurísticas.
  - Agrupamento por causa-raiz e diff entre 2 runs.
  - Regra rigorosa `Fixed → Verified`: timeout/omissão de 1 URL bloqueia `Verified`; cobertura 100% sem ocorrência aprova `Verified`; reaparecimento marca reincidência.
  - RBAC real (`viewer` recebe 403 em mutações; `member` pode operar crawls/tasks/issues mas recebe 403 ao alterar credenciais/propriedades).
  - Abertura de GitHub Issue (mock HTTP) gravando `github_issue_url` e audit log.
- [ ] Auditoria real das 4 propriedades da Yesode executada no Console, com revisão manual de precisão e falsos positivos.
- [ ] **Aplicar o Gate de 5 perguntas** de [execucao.md](./execucao.md) antes de aprovar o início da Fase 3.
