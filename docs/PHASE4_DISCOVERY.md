# Fase 4 — Discovery, Matriz de Visibilidade e Prontidão

Data: 2026-12-04  
Status: Aprovado para execução  

## 1. Auditoria de Prontidão (Fases 2 e 3)
- **Monorepo e Build Isolado:** `apps/site`, `apps/labs`, `apps/console` e `packages/shared` operam de forma independente com `scripts/bundle-api.ts` e validação automática em `tests/integration/phase2-boundaries.test.ts`.
- **Internal OS (`internal_os`):** `companies` (fonte única de verdade para clientes), `contacts`, `projects`, `milestones`, `tasks`, `project_updates`, `meetings` e `receivables` estão persistidos em Postgres com auditoria (`audit_logs`) e RBAC (`owner`, `admin`, `member`, `viewer`).
- **Observabilidade:** `observatory_services` suporta registro de novos serviços via `SERVICE_SLUGS` e `collectHandler`.

## 2. Papéis Externos e Matriz de Permissões
Papéis internos (`owner`, `admin`, `member`, `viewer`) permanecem restritos ao Console.

| Ação no Portal | `client_owner` | `client_member` | `client_viewer` |
| --- | :---: | :---: | :---: |
| Visualizar projetos compartilhados, marcos e atualizações publicadas | Sim | Sim | Sim |
| Baixar versões publicadas de entregáveis | Sim | Sim | Sim |
| Comentar em entregáveis / solicitar revisão / aprovar versão | Sim | Sim | Não (403) |
| Abrir solicitação / enviar mensagem externa / pedir mudança de escopo | Sim | Sim | Não (403) |
| Visualizar reuniões e financeiro compartilhados | Sim | Sim | Sim |
| Administrar próprio perfil e preferências de notificação | Sim | Sim | Sim |
| Gerenciar membros da própria organização (quando habilitado) | Sim | Não (403) | Não (403) |

## 3. Matriz de Visibilidade (Console vs. Portal)
- **Visível após publicação explícita:** resumo público do projeto, status simplificado, marcos publicados, atualizações com `publish_status = 'published'`, versões de entregáveis com `publish_status = 'published'`, reuniões com `is_client_visible = TRUE`, recebíveis da própria empresa com `is_client_visible = TRUE`, solicitações da organização e mensagens `visibility = 'external'`.
- **Nunca visível:** notas internas, `internal_os.tasks`, bloqueios internos, CRM/pipeline, `internal_os.payables`, `financial_transactions` internas, custos, margem, dados de outros clientes e telemetria do Observatory.

## 4. Estimativa de Custo Incremental
- **Vercel (`yesode-portal`):** projeto adicional no mesmo workspace (~US$ 0 incremental no plano atual até limites de bandwidth/invocations).
- **Neon Postgres:** mesmo cluster com schema separado `client_portal` e queries indexadas por `company_id` (custo marginal próximo de zero na fase piloto).
- **Storage Privado (R2/S3):** bucket privado com limite de 25 MB/arquivo e URLs pré-assinadas de 5 minutos (egress zero no Cloudflare R2).
- **Resend:** notificações transacionais essenciais com outbox deduplicada para respeitar cota diária compartilhada.
