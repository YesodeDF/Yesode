# Fase 3 — Entrega 0: Descoberta, Inventário e Modelo de Domínio

## 1. Auditoria Pós-Fase 2 (Estado Base)
- **Autenticação (`apps/console/src/auth`, `security`):** `__Host-yesode_access` (15m), `__Secure-yesode_refresh` (7d, rotação + detecção de reuso), TOTP 2FA (RFC 6238 + AES-256-GCM), `AdminHostGuard` (`console.yesode.com`), CSRF (`Origin` + `Sec-Fetch-Site`).
- **Observatory (`apps/console/src/observatory`):** Monitora `yesode`, `yesode-labs`, `yesode-console`, `moven`, `see-you`, `wedding-web`, `wedding-photos` via `public.observatory_*`.
- **Leads do Site (`apps/site/src/leads`):** `leadsHandler.ts` validava payload/honeypot e apenas enviava e-mail via Resend — sem persistência durável no banco.
- **Reuniões (`apps/console/src/meetings`):** `sendInviteHandler.ts` enviava convites HTML via Resend/Gmail — sem persistência de pauta, notas, decisões ou follow-ups.

## 2. Matriz de Papéis e Permissões (`AuthorizationGuard`)

| Papel | CRM & Clientes | Projetos & Reuniões | Financeiro | Configurações / Usuários / Audit |
| :--- | :---: | :---: | :---: | :---: |
| `owner` | CRUD + Excluir/Arquivar | CRUD + Escopo | CRUD + Baixa + Estorno + CSV | Total |
| `admin` | CRUD + Arquivar | CRUD + Escopo | CRUD + Baixa + Estorno + CSV | Gerenciar usuários/empresa (sem remover `owner`) |
| `member` | CRUD (atribuídos/time) | CRUD (atribuídos/time) | Leitura + Lançamento previsto | Leitura |
| `viewer` | Somente leitura | Somente leitura | Somente leitura | Sem acesso administrativo |

## 3. Política LGPD e Retenção
- Minimização: não armazenar dados bancários/cartão/Open Finance; `audit_logs` guarda apenas IDs, ator, ação e resumo de campos alterados (nunca senhas ou tokens).
- Retenção: leads desqualificados podem ser anonimizados/arquivados; registros financeiros e de auditoria nunca são apagados fisicamente após conciliação (usam cancelamento/estorno com histórico).
