# Yesode Observatory — Guia de Provisionamento Zero Budget (R$ 0,00/mês)

## 1. Banco Central — Neon Postgres Free (Reuso do Banco Existente do Yesode)
1. O Observatory reutiliza automaticamente o mesmo banco Neon já conectado ao projeto `Yesod` na Vercel (`DATABASE_URL` / `POSTGRES_URL` / `NEON_DATABASE_URL`, ou `OBSERVATORY_DATABASE_URL` caso queira sobrescrever no futuro). Não é necessário criar outro projeto Neon.
2. Em **Settings → Compute**, manter tamanho mínimo e máximo em **`0.25 CU`** (impede autoscaling acima de `0.25 CU`).
3. As **13 tabelas** (`observatory_*`, incluindo `observatory_admin_users` e `observatory_security_config`) são criadas de forma automática e idempotente (`ensureObservatorySchema`) no boot ou via `pnpm migrate:observatory` (executado uma única vez localmente, se desejar).
4. **Usuários e Senhas no Neon (Zero Mock):** nenhuma senha fixa é usada em código ou `.env`. Ao acessar `https://yesode.com/admin` pela primeira vez (ou via `pnpm admin:password --email=filipe.nogueira@yesode.com` e `--email=davi.ribeiro@yesode.com`), as contas são salvas no Neon com hash `scrypt` + controle de `session_version` por usuário.

## 2. Buffer de Borda — Upstash Redis Free (Já Configurado)
1. Banco Upstash Redis já provisionado (`tight-oyster-224128.upstash.io`, plano Free até `500.000` comandos/mês).
2. Garantir `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` nas variáveis de ambiente do `Yesod` na Vercel (em local, já configuradas no `.env` ignorado pelo Git).
3. O cliente `@upstash/redis` mantém os `60.000` pageviews/mês e o monitor watchdog de 5 min em **`0,00 CU-hours`** do Neon.

## 3. E-mails — Resend (Domínio `yesode.com` Já Verificado)
- Manter registros MX atuais intactos (não criar nova caixa postal).
- Configurar na Vercel do `Yesod`:
  - `OBSERVATORY_ALERT_FROM="Yesode Monitor <alerts@yesode.com>"`
  - `OBSERVATORY_ALERT_TO="filipe.nogueira@yesode.com"`

## 4. Agendador GitHub Actions + Dead-Man's Switch (Healthchecks.io Free)
1. Criar 1 check gratuito no **Healthchecks.io** (`Period = 30m`, `Grace = 40m`, alerta para `filipe.nogueira@yesode.com`).
2. No repositório GitHub `YesodeDF/Yesode` → **Settings → Secrets and variables → Actions**:
   - `OBSERVATORY_CRON_SECRET`: mesmo segredo configurado na Vercel do `Yesod`.
   - `HEALTHCHECKS_PING_URL`: URL de ping gerada pelo Healthchecks.io.
3. O workflow `.github/workflows/observatory-scheduler.yml` roda em `7,37 * * * *` (sem Vercel Cron).

## 5. UptimeRobot Free (Gerenciado no Painel do Fornecedor — Sem API Key no Código)
Criar **6 monitores HTTP(s)** com intervalo de **5 min** e alerta para `filipe.nogueira@yesode.com`:
1. `Yesode Liveness (5m)` → `https://yesode.com/api/health`
2. `Yesode Scheduler Watchdog (5m via Redis)` → `https://yesode.com/api/health?probe=watchdog`
3. `Moven Liveness (5m)` → `https://moven-two.vercel.app/api/health`
4. `See You Liveness (5m)` → `https://see-you-woad.vercel.app/api/health`
5. `Wedding Web Liveness (5m)` → `https://wedding-kohl-omega.vercel.app/api/health`
6. `Wedding Photos Liveness (5m)` → `https://wedding-kohl-omega.vercel.app/photos/api/health`
