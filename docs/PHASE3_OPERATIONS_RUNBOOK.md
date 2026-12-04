# Fase 3 — Runbook de Operação, Backup/Restore e Rollback (Internal OS)

## 1. Arquitetura de Dados & Separação
- O schema **`internal_os`** armazena CRM, Clientes, Contratos, Projetos, Tarefas, Reuniões, Financeiro Gerencial, Auditoria e Notificações.
- O schema **`public`** (`observatory_*`) permanece exclusivo para telemetria e saúde técnica.
- Migrations SQL versionadas: `apps/console/database/internal-os/101..108*.sql` e bootstrap idempotente em `InternalOsSchemaBootstrap.ts`.

---

## 2. Backup, Restauração (RPO / RTO) e Ensaio em Ambiente Não Produtivo
- **RPO alvo:** <= 24h (Neon automated backups / point-in-time branch).
- **RTO alvo:** <= 30 minutos.
- **Procedimento de ensaio de restauração (não destrutivo):**
  1. No painel do Neon, criar um **Branch** a partir do timestamp desejado (ou snapshot pré-release).
  2. Executar `SELECT COUNT(*) FROM internal_os.companies; SELECT COUNT(*) FROM internal_os.receivables; SELECT COUNT(*) FROM internal_os.financial_transactions;` no branch restaurado.
  3. Validar integridade referencial e saldos em Preview isolado antes de promover ou restaurar em produção.

---

## 3. Rollback Seguro (Expand/Contract)
- **Código/Frontend/API:** reverter para o deployment anterior conhecido na Vercel.
- **Migrations:** nunca executar `DROP SCHEMA` ou `DROP TABLE` destrutivo em incidente. Preservar dados gravados pós-deploy e aplicar migration compensatória.
- **Reprocessamento de e-mails de leads:** leads com `email_delivery_status = 'failed'` permanecem salvos em `internal_os.leads` e visíveis em `/crm`.
