# Threat Model — Portal do Cliente (`portal.yesode.com`)

| Ameaça | Vetor | Mitigação Implementada | Verificação Automatizada |
| --- | --- | --- | --- |
| **IDOR / BOLA** | Usuário da Org A altera `projectId`, `deliverableId`, `requestId` ou envia `companyId` no body/query | `companyId` e `userId` sempre extraídos do JWT/sessão; todas as queries filtram por `company_id = $sessionCompanyId` e `client_project_access.is_enabled = TRUE` | `tests/integration/client-portal.test.ts` (Org A vs Org B) |
| **Sequestro / Reuso de Convite** | Interceptação, replay ou tentativa de aceitar convite expirado/revogado | Token armazenado como `SHA-256`, uso único atômico (`UPDATE ... WHERE used_at IS NULL`), expiração e revogação explícita | `tests/integration/client-portal.test.ts` |
| **Vazamento Cross-Surface** | Cookie do Console usado no Portal ou handler admin empacotado no Portal | Secrets separados (`PORTAL_SESSION_SECRET`), cookies host-only sem `Domain`, manifests separados em `bundle-api.ts` | `tests/integration/phase4-boundaries.test.ts` |
| **XSS / Path Traversal em Upload** | Upload de `.html`/`.svg` ou nome `../../etc/passwd` | Allowlist de extensões + magic bytes + chave UUID server-side + `Content-Disposition: attachment` + CSP estrita | `PortalStorageProvider` + testes de upload |
| **Alteração Contratual Indevida** | Aprovação ou pedido de mudança alterar preço/prazo automaticamente | Pedido de mudança apenas cria `client_requests` (`category = 'scope_change'`); `receivables`/`contracts` inalterados | `tests/integration/client-portal.test.ts` |
| **Enumeração de E-mail / Brute Force** | Endpoint de login revelar se e-mail existe | `requestMagicLink` retorna resposta genérica `200` com rate limit por IP/e-mail e log redigido | `PortalAuthService` + rate limiter |
