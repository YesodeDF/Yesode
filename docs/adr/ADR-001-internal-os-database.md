# ADR-001: Banco de Dados, Identidade e Fonte Única de Verdade do Internal OS

- **Status:** Aprovado (Entrega 0 — Fase 3)
- **Data:** 2026-12-04

## 1. Separação Banco de Negócio vs. Observatory (Postgres Neon)
- **Decisão:** Utilizar o mesmo cluster PostgreSQL Neon já provisionado, porém com **schema lógico dedicado `internal_os`** (`internal_os.*`), totalmente separado do schema `public` (`observatory_*`).
- **Justificativa:**
  - Custo zero adicional no plano atual do Neon, mantendo atomicidade transacional e backups/branches unificados.
  - Zero mistura de tabelas de telemetria (`observatory_events`, `observatory_health_checks`) com entidades de negócio (`companies`, `opportunities`, `projects`, `receivables`).
  - Permite extração futura para database/role dedicado alterando apenas o `search_path` / connection string.

## 2. Identidade Unificada (Sem Segundo Login)
- **Decisão:** Reutilizar `public.observatory_admin_users` como identidade de autenticação (login, scrypt, TOTP 2FA, `__Host-yesode_access`, `__Secure-yesode_refresh`), acoplando `internal_os.roles` e `internal_os.user_roles` por `admin_user_id`.
- **Fallback inicial seguro:** Caso nenhum registro exista em `internal_os.user_roles`, administradores ativos legados recebem papel `owner` automaticamente no bootstrap para evitar lockout.

## 3. Fonte Única de Verdade: `companies` vs. `clients`
- **Decisão:** `internal_os.companies` é a fonte única de verdade para organizações, com `lifecycle_stage` (`lead | prospect | client | archived`), `client_since` e `account_owner_id`.
- **Justificativa:** Evita duplicação de empresa e contatos quando uma oportunidade `won` é convertida em cliente.
