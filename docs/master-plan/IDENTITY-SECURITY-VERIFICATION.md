# Identity security verification and operations

Date: 2026-12-13. Proposed next-stage process, not a compliance attestation. No Identity implementation is included in Growth & Consolidation.

## Standards and control ownership

- OWASP ASVS 5.0.0: map applicable requirements to implementation owner, test, evidence, severity, exception and expiration. Target level 2 for authenticated applications; evaluate level 3 controls for privileged and financial surfaces. Verify scope before claiming any conformance.
- NIST SP 800-207 and 800-207A: resource-centric Zero Trust, separate policy decision and enforcement, workload identity, ingress/egress controls. Do not grant trust based only on network position.
- NIST SSDF SP 800-218: prepare the organization, protect software, produce well-secured software, respond to vulnerabilities. Integrate into the existing branch and PR flow.
- NIST AI RMF and GenAI profile NIST AI 600-1: govern, map, measure and manage AI risks. Treat AI integrations as explicit assets with data-flow and privilege boundaries.
- NIST IR 8547 and FIPS 203/204/205: plan migration based on cryptographic inventory and data lifetime, not speculation about a quantum-computer arrival date.

## Security development lifecycle

1. Define asset, actor, trust boundary, misuse case and acceptance test for every new feature. Maintain a route registry and security ADRs. Classify data and retention. Document explicit authorization invariants in English.
2. Design using STRIDE-style threat modeling and attack trees; review BOLA, SSRF, credential theft, business logic abuse, confused deputy, token substitution, origin bypass and tenant isolation. Verify the high-risk flows with adversarial negative tests.
3. Develop with dependency pinning, lockfile review, secret scanning, SAST, SCA, IaC linting, and minimal CI token permissions. Never expose production secrets to fork PRs or untrusted code. Prefer immutable action pins and signed provenance, with controlled updates. Review generated and AI-authored code like human code.
4. Maintain SBOM and CBOM per release, dependency ownership, key expiry and vulnerability remediation policy. No auto-merge for auth, permissions, gateway or crypto changes. Test from reproducible builds, not just generated binaries.
5. Verify with unit/integration contract tests, property tests for policies, end-to-end auth/session and tenant isolation, DAST only against authorized isolated environments, accessibility and legitimate crawler tests. Independently assess critical releases. Test backup restore and rollback.
6. Deploy gradually: observe-only policy evaluation, compare decisions, canary enforcement, explicit rollback, circuit breaker and emergency account recovery. Alert on policy drift and direct-origin bypass. Privileged paths fail closed; public cached HTML remains available.
7. Operate with severity-based alerts, on-call ownership, incident runbooks, evidence preservation, customer notification assessment under applicable law, key rotation and postmortems. Do not log raw tokens, password material or sensitive prompts. Conduct tabletop exercises before launch.

## Suggested security acceptance matrix

| Control | Evidence | Failure action |
|---|---|---|
| Authentication | PKCE/state/nonce, issuer/audience, refresh replay and MFA tests | Block release |
| Authorization | Resource and tenant negative tests, default deny, policy version trace | Block release |
| Gateway | Direct origin/preview bypass tests, per-route classification | Block release |
| Anonymous compute | Atomic quotas, outage fail-closed, latency and abuse cost | Disable compute |
| Crawler safety | Verified search crawler public HTML, private endpoints denied | Roll back bot rule |
| Workload identity | Audience-scoped grants, replay/revocation tests | Revoke service grant |
| Crypto agility | Key/version inventory, interoperability, rotation and recovery | Keep approved old configuration until safe migration |
| AI agents | Prompt injection, tool scope, untrusted output and human approval tests | Disable tool capability |
| Supply chain | SBOM, lockfile, dependency/secret review, provenance | Block affected artifact |
| Resilience | Restore drill, emergency access and outage simulation | Block production rollout |

## Provider decision record

Compare actual current free/commercial terms, authentication quotas, custom-domain support, key ownership and rotation, token interoperability, export/migration, data processing terms, WAF and rate-limit features, origin protection, service SLA, support and hard-spend controls. Record deployment-specific evidence. Never assume free means commercial or unlimited. Do not add new recurring charges without approval. Evaluate native edge protection plus local policy enforcement before introducing an additional mandatory hop.

## References checked

- https://owasp.org/projects/ASVS
- https://csrc.nist.gov/pubs/sp/800/207/final
- https://csrc.nist.gov/pubs/sp/800/207/a/final
- https://csrc.nist.gov/pubs/sp/800/218/final
- https://www.nist.gov/itl/ai-risk-management-framework
- https://doi.org/10.6028/NIST.AI.600-1
- https://csrc.nist.gov/projects/post-quantum-cryptography
- https://csrc.nist.gov/pubs/ir/8547/final
- https://datatracker.ietf.org/doc/html/rfc9700
