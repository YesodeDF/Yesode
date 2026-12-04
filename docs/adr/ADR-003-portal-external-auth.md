# ADR-003 — Autenticação Externa do Portal (Invite-Only Magic Link + Sessão Host-Only)

- **Status:** Aceito
- **Contexto:** Clientes externos não devem compartilhar sessão, cookies ou mecanismo de 2FA administrativo do Console.
- **Decisão:**
  1. Acesso estritamente **invite-only**: convites gerados no Console (`owner`/`admin`), vinculados a `company_id` e `role` (`client_owner | client_member | client_viewer`), com token aleatório 256-bit armazenado como hash `SHA-256`, expiração de 72h, uso único e revogação imediata.
  2. Login subsequente via **Magic Link de uso único** (expiração de 15 minutos, hash `SHA-256`) enviado por e-mail via Resend.
  3. Sessão do Portal assinada com `PORTAL_SESSION_SECRET` próprio, utilizando cookies host-only (`__Host-yesode_portal_access` em `Path=/` e `__Secure-yesode_portal_refresh` em `Path=/api/portal/auth`), `HttpOnly`, `Secure`, `SameSite=Lax`, **sem `Domain=.yesode.com`**.
  4. Revogação imediata via `session_version` e status de membership (`active | suspended | revoked`).
- **Consequências:** Zero risco de reutilização de senha pelo cliente, zero acoplamento com `OBSERVATORY_SESSION_SECRET` e isolamento total entre `console.yesode.com` e `portal.yesode.com`.
