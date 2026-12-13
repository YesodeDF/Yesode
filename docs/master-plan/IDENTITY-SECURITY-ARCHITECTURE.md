# Yesode Identity & Security Platform — research and proposed architecture

Status: design only, separate implementation after Growth & Consolidation acceptance.
Date: 2026-12-13. Scope: YesodeDF/Yesode. No identity migration, DNS change, gateway deployment or new paid service is approved by this document.

## Threat model and trust boundaries

Assets: account identities, tenant data, admin sessions, API credentials, signing keys, source code, backups, telemetry, DNS and CI/CD identities. Threats: credential stuffing, adversarial automation, phishing/deepfakes, token replay, tenant escape, supply-chain compromise, SSRF, DDoS, origin bypass, prompt injection and future quantum attacks on public-key cryptography. Classify public HTML, public compute, authenticated user, administrative, service-to-service, webhook, worker and third-party callbacks. Inventory all hostnames, functions, preview aliases, redirects and outbound calls. Never equate CORS or DNS with authentication.

## Architecture

- Control plane: consolidated OIDC identity provider, account lifecycle, product memberships, policy authoring and versioning, key metadata, security event taxonomy. Adopt maintained protocols and libraries, not a home-grown identity provider.
- Data plane: edge DDoS/WAF and gateway or equivalent in-process enforcement, with cached signed policy versions and local token validation. All managed API requests must be policy-covered; static assets and public documents may be edge-cached without an identity round trip. Avoid a synchronous central call on every request. Validate tenant and object ownership again in the service.
- Network: restrict origin access where supported; explicitly test deployment/preview aliases and direct function access. Separate outbound egress from ingress. Deny private networks, metadata endpoints, credentials and nonstandard schemes in user-driven fetches, pin DNS, revalidate redirects and constrain response budgets.
- Independent security planes: admin realm, customer realm, service principals. No shared wildcard cookies or shared master API key. Host-bound secure HttpOnly cookies, CSRF protection, exact origin policies, safe redirect allowlists.
- Authentication: OAuth 2.0 authorization code + PKCE, OIDC nonce/state, strict issuer/audience/algorithm/expiry validation, JWKS rotation, short-lived tokens, refresh rotation with reuse detection, revocation, audited recovery. Phishing-resistant WebAuthn/passkeys for admins, privileged step-up and emergency break-glass accounts with offline recovery.
- Workload identity: dedicated principal per service/environment, short-lived scoped credentials, mTLS or sender-constrained tokens when interoperable (RFC 8705/9449). Separate service and user grants; never forward a broad admin token.
- Authorization: deny-by-default route registry, RBAC plus resource/tenant context, explicit policy decisions with reason codes. Keep entitlements separate from authorization. Fail closed for private operations; public static content can remain available from cache when the control plane fails.
- Abuse: weighted quotas by route, tenant, identity, source network and global compute budget; atomic distributed reservations, bounded concurrency, deadlines, body sizes, circuit breakers. Detect abnormal traffic without relying on user-agent or one IP. Fail closed for costly anonymous compute if quota storage fails. Accessibility-friendly challenges only where needed. Preserve verified Googlebot/Bingbot on public HTML, never exempt a crawler from privileged API controls. Verify with published IP ranges or forward-confirmed reverse DNS; do not trust arbitrary user-agent claims.
- Telemetry: integrate Observatory with a restricted append-only event sink. Record correlation ID, policy version, decision, actor pseudonym, route class and reason; redact tokens, cookies, URL secrets, prompts and sensitive payloads. Retention, access and incident-response playbooks. No public dashboards of security internals.

## Current repository evidence and migration blockers

- PortalAuthGuard currently signs custom HS256 JWTs; replace through a reviewed migration to standard libraries/IdP, not by changing the signing format in place. Review claims, cookies, refresh reuse, preview hosts and CSRF separately.
- Console SEO handler uses AdminHostGuard, AdminCookieSessionManager and AuthorizationGuard. Preserve admin isolation; do not reuse those credentials for public SaaS.
- Labs media handlers use process-local rate limiting; it is not a distributed quota. Existing third-party media extraction and mirror fallbacks require a legal, egress and provider risk review before expanding traffic.
- Seo core provides a DNS-pinning guard; actual transport must enforce the pinned address. The public website-check candidate uses HEAD, bounded redirects, global quota and a disabled-by-default release flag; it still needs integration and deployment verification.
- Public HTML must remain crawlable. robots.txt is not access control; noindex is not authentication.

## Post-quantum readiness

NIST finalized FIPS 203 (ML-KEM for key establishment), 204 (ML-DSA signatures), 205 (SLH-DSA signatures) in 2024. IR 8547 final (October 2026) gives migration guidance for NIST standards. These are not a claim that practical cryptographically relevant quantum attacks are available today or a mandatory deadline for Yesode.

1. Create a cryptographic inventory (CBOM): algorithm, library/version, provider, purpose, certificate/key owner, key lifetime, data confidentiality lifetime, dependencies and replacement path. Include TLS, OIDC/JWKS, SSH, Git signing, backup encryption, database encryption, webhook HMAC, certificates and external vendors.
2. Prioritize long-lived confidential data susceptible to harvest-now/decrypt-later, especially backups, sensitive client records and interservice traffic. Classify signature lifetime and archival verification separately. Enforce current TLS and key hygiene immediately; symmetric cryptography and password hashing have different quantum risk profiles.
3. Prefer maintained provider/library implementations with standardized interoperable hybrid classical + PQ key establishment when supported. Test certificate chains, client compatibility, performance, packet sizes, handshake failure and observability. Do not invent a hybrid combiner or silently downgrade. Record negotiated algorithm where exposed.
4. Introduce algorithm/version identifiers, key IDs, key rotation overlap, dual-read/versioned ciphertext where appropriate, and migration runbooks. Explicit algorithm allowlists; no token-controlled negotiation or accepting unsigned JWTs. Do not publish private keys or use ad-hoc crypto. Keep encryption and signature responsibilities separate.
5. Evaluate ML-DSA/SLH-DSA signing only where token, browser, certificate, HSM/KMS and verifier ecosystems support it; classical signatures remain in use under existing standards until tested replacement. Avoid claiming quantum-proof or claiming PQ TLS covers stored data. Validate provider support and exact standards at implementation time.
6. Pilot with noncritical test data; shadow verification, limited rollout, rollback to approved non-vulnerable configuration, revoke obsolete keys, re-encrypt high-priority stored data and retest restore. Preserve historical signed evidence as required. Review quarterly and upon vendor advisory; no hard-coded dates for mandatory migration without evidence.

## AI-era security

- Assume convincing social engineering, synthetic voice/video, automated credential attacks and agent misuse. Never approve privileged access solely from a voice, screenshot or chatbot. Require phishing-resistant MFA, verified out-of-band change procedures and dual approval for key/role/payment changes.
- Treat crawled HTML, documents, user prompts, model outputs and retrieved content as untrusted data. Separate instructions from data, validate output schemas, sandbox execution, prevent prompt-to-tool privilege escalation. Do not put credentials into prompts.
- Agents receive explicit workload identities and short-lived capability grants, tenant-bound context, read-only default, allowlisted tools, request budgets and explicit approval for irreversible external actions. Validate authorization in the resource API independently of model decisions. Never delegate access decisions to an LLM.
- Avoid training or retaining customer data without a lawful basis and consent where needed. Use redaction and retention limits. Evaluate model/provider data flows, prompt injection, exfiltration, tool misuse and output handling before activation.
- Risk engine starts deterministic, explainable and testable. AI signals may assist human triage later, never become sole authorization. Measure false positives, accessibility impact, drift and abuse cost. No paid model calls under current budget.

## Migration gates

I0 inventory & threat model; I1 vendor and standards evaluation (commercial eligibility, hard quotas, portability, data residency, key management, outage behavior); I2 identity in isolated preview; I3 policies and gateway shadow mode; I4 migrate one low-risk API; I5 Portal and Console with MFA and rollback; I6 commercial Search tenant verification; I7 service credentials/webhooks; I8 bot protection and origin bypass tests; I9 PQ readiness pilot; I10 independent assessment and release approval. Fluxo and other repositories remain integration-only until separately authorized.

Acceptance: cross-tenant negative tests, token replay/expiry/issuer tests, CSRF and origin tests, recovery and revocation, gateway bypass attempts in authorized preview, failover and quota outage, verified crawler indexability, dependency and secret scanning, restore tests, accessibility, signed policy versioning and evidence. No claim of compliance or absolute security without independent verification. R$0 additional spend is a release gate, not a substitute for security.

## Primary references (checked 2026-12-13)

- NIST PQC project: https://csrc.nist.gov/projects/post-quantum-cryptography
- NIST FIPS 203/204/205 announcement: https://csrc.nist.gov/News/2024/postquantum-cryptography-fips-approved
- NIST IR 8547: https://csrc.nist.gov/pubs/ir/8547/final
- NIST crypto agility: https://csrc.nist.gov/pubs/cswp/39/upd1/considerations-for-achieving-crypto-agility/final
- OAuth Security BCP RFC 9700: https://datatracker.ietf.org/doc/html/rfc9700
- OAuth DPoP RFC 9449: https://datatracker.ietf.org/doc/html/rfc9449
- OWASP API Security: https://devguide.owasp.org/en/07-training-education/07-api-top-ten/
- OWASP LLM risks: https://genai.owasp.org/llm-top-10/
- OWASP agentic applications: https://genai.owasp.org/2025/12/09/owasp-genai-security-project-releases-top-10-risks-and-mitigations-for-agentic-ai-security/
- Google search technical requirements: https://developers.google.com/search/docs/essentials/technical
- Google spam policies: https://developers.google.com/search/docs/essentials/spam-policies

## Login & Service-to-Service Sequence (Reference)

```mermaid
sequenceDiagram
  participant U as User / Browser
  participant Edge as Edge / Data Plane
  participant IdP as OIDC Control Plane
  participant API as Portal / Console / Fluxo API

  U->>Edge: GET /protected (no valid session)
  Edge-->>U: 302 -> IdP /authorize (PKCE + state + nonce)
  U->>IdP: Authenticate + Passkey/WebAuthn MFA
  IdP-->>U: 302 -> callback?code=...&state=...
  U->>API: Exchange code + code_verifier
  API->>IdP: POST /token
  IdP-->>API: ID Token + short-lived Access Token + Refresh Token
  API-->>U: Set-Cookie (__Host-access, __Secure-refresh, HttpOnly, SameSite=Lax)
  U->>Edge: API call with session/DPoP
  Edge->>Edge: Validate cached JWKS + policy version locally
  Edge->>API: Forward verified tenant & actor claims
  API->>API: Enforce resource RBAC + tenant isolation (fail closed)
```

## Surface Rollout Strategy (Stage II)

| Surface | Target Auth & Policy | Rollback Path |
|---|---|---|
| `yesode.com` / `labs.yesode.com` | Public HTML cached at edge; verified crawler allowlist; anonymous compute behind atomic Redis quotas | Bypass edge policy cache to static SSR + disable compute flags |
| `portal.yesode.com` | OIDC + PKCE adapter replacing `PortalAuthGuard` HS256 JWT; tenant claim verified against DB | Feature-flagged dual-read session adapter back to HS256 |
| `console.yesode.com` | Phishing-resistant WebAuthn/passkeys + `AdminHostGuard` + `AuthorizationGuard` | Emergency offline break-glass admin + `AdminCookieSessionManager` |
| `fluxo.yesode.com` | OIDC adapter per `FLUXO-INTEGRATION-PLAN.md` F11; demo sessions isolated from prod tenants | Disable demo ingress/flag without touching prod |
