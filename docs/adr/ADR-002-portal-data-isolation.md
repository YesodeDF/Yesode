# ADR-002 — Isolamento de Schema e Dados do Portal (`client_portal`)

- **Status:** Aceito
- **Contexto:** O Console opera sobre `internal_os` e `public.observatory_*`. Expor tabelas internas diretamente ao Portal criaria risco de vazamento de notas internas, tarefas, custos e dados de terceiros.
- **Decisão:**
  1. Criar o schema dedicado `client_portal` no Postgres referenciando por FK apenas `internal_os.companies(id)`, `internal_os.projects(id)`, `internal_os.meetings(id)` e `internal_os.receivables(id)`.
  2. Separar conteúdo publicável (`client_portal.project_updates`, `client_portal.deliverable_versions`, `client_portal.request_messages` com `visibility = 'external'`) de conteúdo interno.
  3. Toda API do Portal retorna apenas DTOs próprios do Portal, derivados no servidor com filtragem obrigatória por `company_id` da sessão autenticada.
- **Consequências:** Console permanece fonte única de verdade; nenhuma nota interna ou registro em `draft` chega ao cliente mesmo em caso de chamada direta à API.
