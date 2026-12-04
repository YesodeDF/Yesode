# Fase 4 — Runbook Operacional do Portal do Cliente (`portal.yesode.com`)

## 1. Arquitetura e Variáveis de Ambiente (`yesode-portal` na Vercel)
- **Projeto Vercel:** `yesode-portal` (Root Directory: `apps/portal`, Build Command: `pnpm run build`, Output Directory: `dist`).
- **Variáveis obrigatórias em Production (isoladas de Preview):**
  - `PORTAL_DATABASE_URL` (ou `DATABASE_URL` com role restrita)
  - `PORTAL_SESSION_SECRET` (segredo exclusivo, distinto de `OBSERVATORY_SESSION_SECRET`)
  - `PORTAL_STORAGE_SIGNING_SECRET` (assinatura de URLs temporárias)
  - `RESEND_API_KEY` e `PORTAL_FROM_EMAIL` (`Yesode Portal <portal@yesode.com>`)
  - `PORTAL_PUBLIC_URL=https://portal.yesode.com`

## 2. Operação Diária (Convites, Publicações e Solicitações)
1. **Convidar cliente:** no Console (`/portal`), informe `companyId`, e-mail do contato e papel (`client_owner | client_member | client_viewer`). O link de convite tem validade de 72h e uso único.
2. **Publicar projeto/atualização:** habilite o projeto em `/portal` e publique somente resumos aprovados para visão externa. Notas internas e `internal_os.tasks` nunca são expostos.
3. **Atendimento:** solicitações abertas no Portal aparecem na fila `/portal` do Console e podem ser convertidas em tarefas internas sem duplicar registros.

## 3. Revogação Emergencial e Rollback
- **Suspender acesso:** alterar o status do membership para `suspended` ou `revoked` no Console (`/portal`). Isso incrementa `session_version` e invalida imediatamente os tokens ativos do usuário.
- **Retirar conteúdo:** alterar `publish_status` para `withdrawn` ou desativar `client_project_access.is_enabled = FALSE` (sem apagar dados internos do Console).
- **Rollback de deploy:** promover o deployment anterior saudável na Vercel (`yesode-portal`); não reverter migrations com `DROP` destrutivo.

## 4. Checklist de Go-Live (`portal.yesode.com`)
1. Validar Preview isolado com usuário e organização sintéticos.
2. Confirmar que `tests/integration/client-portal.test.ts` e `phase4-boundaries.test.ts` passam 100%.
3. Conectar domínio `portal.yesode.com` no projeto `yesode-portal` após aprovação explícita.
4. Habilitar `yesode-portal` no Observatory (`/monitoring`) para monitoramento de `/api/health`.
