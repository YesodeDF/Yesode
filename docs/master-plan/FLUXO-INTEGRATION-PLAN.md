# Fluxo integration implementation plan
Approved decisions: separate sandbox deployment and database, same application code, anonymous seven-day demo, account recovery, external Fluxo repository unchanged by Yesode work. Budget ceiling BRL 100/month for Fluxo.

## Implementation in agenda-saas (separate owner review)
1. Audit FastAPI tenant/auth services, Next.js booking demo, Redis middleware, Alembic migrations and deployment manifests. Preserve scheduling invariants and existing stack unless evidence warrants change.
2. Deploy identical application artifacts with separate database, Redis namespace or instance, credentials and network permissions. Sandbox cannot reach production data or real email, messaging or payment providers. Verify commercial hosting terms and cost ceiling before deployment.
3. Introduce DemoSession aggregate with opaque random credential stored hashed, tenant identifier, created/expires timestamps, optional account binding and revoked state. Server controls expiry at seven days; cookie Secure HttpOnly SameSite, CSRF protection for mutations. Never accept tenant identity from an untrusted header.
4. POST /api/v1/demo/sessions provisions an isolated synthetic tenant transactionally with idempotency and quotas; GET /api/v1/demo/session returns authorized session metadata; POST /api/v1/demo/session/claim binds a verified account with proof of session possession. These are proposed contracts, not existing endpoints.
5. Seed fictional clinic, salon, consulting and general service scenarios. Reuse actual scheduling, customer, staff and service use cases. Enforce quotas and prevent external effects at application and infrastructure boundaries.
6. Implement /demo entry, scenario selection, workspace banner, expiration and recovery UX, PT/EN/ES. Account creation optional until recovery. No real personal data requested in demo records. Conversion creates a clean production organization.
7. Reject expired sessions on every request, purge expired tenants and dependent records with a bounded idempotent job; document backup retention and deletion behavior. Fail closed on quota storage outage.
8. Expose minimal health endpoint without credentials or internal topology. Integrate Observatory via authenticated monitoring contract separately. Prepare OIDC adapter interface for future Yesode Identity; no shared cookie or custom SSO protocol.
9. Test tenant isolation, session theft/claim, expiry, concurrency, scheduling conflicts, blocked outbound effects, purge, recovery, mobile and localization. Validate backup restore and cost under bounded load.
10. Release isolated preview, verify public demo and health contracts, then request owner approval. Yesode Labs links to https://fluxo.yesode.com/demo only after validation via VITE_FLUXO_DEMO_ENABLED=1. No production DNS or deployment changes in this plan.

## Acceptance
Anonymous user can use actual scheduling functionality for seven days; verified account can recover session; another tenant cannot access it; no real notifications or payments; expiry enforced even if cleanup fails; production credentials unreachable; measured infrastructure cost within approved ceiling. Rollback: disable Labs flag and sandbox ingress, preserve production deployment.
