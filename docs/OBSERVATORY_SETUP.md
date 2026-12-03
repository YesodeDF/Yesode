# Yesode Observatory — Guia de Provisionamento

> **Nota de segurança:** Este documento público descreve o provisionamento usando placeholders genéricos. Não há credenciais no repositório; detalhes operacionais específicos (hostnames internos, URLs privadas e contatos de operadores) devem ser mantidos exclusivamente no runbook privado da equipe.

## 1. Banco Central — Neon Postgres Free
1. O Observatory reutiliza o banco Neon configurado via `DATABASE_URL` / `POSTGRES_URL` / `NEON_DATABASE_URL` (ou `OBSERVATORY_DATABASE_URL` para sobrescrever).
2. Em **Settings → Compute**, manter tamanho mínimo e máximo em **`0.25 CU`**.
3. As tabelas `observatory_*` são criadas de forma idempotente (`ensureObservatorySchema`) no boot ou via `pnpm migrate:observatory`.
4. Contas administrativas são provisionadas no Neon com hash `scrypt` + controle de `session_version` por usuário via `pnpm admin:password`.

## 2. Buffer de Borda — Upstash Redis Free
1. Configurar `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` nas variáveis de ambiente do projeto na Vercel (e no `.env` local ignorado pelo Git).
2. O cliente `@upstash/redis` absorve a fila de telemetria e o probe de watchdog sem acordar o compute do Neon em cada pageview.

## 3. E-mails — Resend
- Configurar nas variáveis de ambiente:
  - `OBSERVATORY_ALERT_FROM="Yesode Monitor <alerts@yesode.com>"`
  - `OBSERVATORY_ALERT_TO="<operator-email>"`

## 4. Agendador GitHub Actions + Dead-Man's Switch
1. Configurar 1 check gratuito no **Healthchecks.io** (`Period = 30m`, `Grace = 40m`).
2. No repositório → **Settings → Secrets and variables → Actions**, definir:
   - `OBSERVATORY_CRON_SECRET`: mesmo segredo configurado na Vercel.
   - `HEALTHCHECKS_PING_URL`: URL de ping do Healthchecks.io.
3. O workflow `.github/workflows/observatory-scheduler.yml` executa em `7,37 * * * *`.

## 5. Separação entre Production, Preview e Development (Vercel)
- **Production:** recebe `DATABASE_URL`, `UPSTASH_REDIS_REST_*`, `OBSERVATORY_SESSION_SECRET`, `OBSERVATORY_CRON_SECRET`, `OBSERVATORY_SETUP_TOKEN` e `RESEND_API_KEY`.
- **Preview:** **não** deve ter credenciais de produção nem segredos administrativos associados no painel da Vercel.
- Por padrão, quando `VERCEL_ENV=preview`, as rotas administrativas (`opsHandler`, `sendInviteHandler`) e o cron retornam **HTTP 403** (`AdminHostGuard.isPreviewBlocked()`), impedindo que previews interajam com o painel ou banco administrativo — salvo se `ALLOW_PREVIEW_ADMIN=true` for definido explicitamente com um banco isolado de staging.

## 6. Monitores Externos (Uptime)
Provisionar monitores HTTP(s) no painel do provedor de uptime apontando para os endpoints `/api/health` e `/api/health?probe=watchdog` dos serviços ativos.
