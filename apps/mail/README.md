# Yesode Mail deployment

## Vercel project

Create a separate Git project for YesodeDF/Yesode. Set Root Directory to `apps/mail`, Framework Preset to Vite, Build Command to `pnpm --filter @yesode/mail run build` and Output Directory to `dist`. Enable access to source outside the root directory so pnpm can resolve the shared package and the workspace lockfile. Keep the other projects connected to their existing directories. The application accepts API traffic on `mail.yesode.com`. Use an isolated configuration for testing other hosts.

The checked-in `vercel.json` rewrites `/api/auth/*` and `/api/mail/*` to the server-side Vercel bridge. The bridge calls the HTTPS BFF origin on Oracle Cloud. Set these variables for the Mail project only.

| Server variable | Value |
|---|---|
| `MAIL_BFF_ORIGIN` | Existing Oracle HTTPS reverse-proxy origin for this BFF. Use a dedicated host and keep the origin path at `/`. |
| `MAIL_BRIDGE_SECRET` | Independent random secret of at least 32 bytes, also mounted on Oracle. Use Vercel Sensitive Environment Variables. |

Avoid the `VITE_` prefix for both variables. The bridge supplies the origin credential, forwards host-only cookies, and preserves redirects without following them. Restrict Oracle ingress to TLS, forward the BFF to loopback port 8095 and limit ingress to the published paths. Reject requests without the bridge credential. Disable proxy response caching and redact request credentials and OIDC callback query strings from logs. Configure a timeout of at least 24 seconds for the Vercel function and the origin. Provide equivalent protection for the existing origin health route.

## Oracle components

Build the BFF at the monorepo root. It contains the Node server and uses a single replica with bounded in-memory sessions. A restart clears sessions and requires reauthentication.

```bash
docker build -f apps/mail/Dockerfile -t yesode-mail-bff:candidate .
docker compose -f apps/mail/compose.yaml --env-file "$MAIL_RELEASE_ENV" config --quiet
```

On Oracle configure `MAIL_PUBLIC_ORIGIN=https://mail.yesode.com`, `MAIL_IDENTITY_ISSUER` as the customer Identity HTTPS issuer, `MAIL_MESSAGING_API_URL` as the Gateway HTTPS origin and `MAIL_SHARED_MAILBOX_ID` as the approved pilot mailbox UUID. Provision the mounted `MAIL_OIDC_CLIENT_SECRET`, `MAIL_BRIDGE_SECRET` and internal CA. The BFF has no direct Messaging database or Resend credentials. Its OAuth client authenticates at the token and revocation endpoints. The Identity Gateway exchanges the opaque human token over mTLS with the scope required for each route.

Set `Identity__MailOrganizationId` on the customer Identity service. Register the confidential client with the Identity migrator using `--bootstrap-internal-clients=true` and `Clients__MailSecret` supplied by the existing secret mount. Use `https://mail.yesode.com/api/auth/callback` as the registered callback. Approve and sign the revised Gateway route manifest before switching the frontend. Run Messaging migrations and grants, provision the shared mailbox and specific grants for the Identity user subjects. Preserve the distinction between membership and mailbox access.

## Verification and publication

Run from the repository root.

```bash
pnpm install --frozen-lockfile
pnpm --filter @yesode/mail typecheck
node --test apps/mail/tests/oidc.test.mjs
pnpm --filter @yesode/mail run build
```

Use the production domain only after approval and a separate staging rehearsal with synthetic identities. Confirm origin authentication, callback, the `__Host-yesode_mail_session` cookie, `Cache-Control: private, no-store`, browser requests restricted to the same origin and absence of secrets in the build. Confirm authenticated read, send, Sent after provider acknowledgement, inbound reply, draft, archive, trash, logout and denial without mailbox grant. Validate fresh and renewed sessions independently. A provider sandbox is required until real sends are specifically authorized.

After approved DNS and production release authorization, link to the Mail project from the monorepo root and deploy the reviewed commit.

```bash
vercel link --project yesode-mail --scope <vercel-team-slug>
vercel --prod
```

Use Vercel's deployment history to restore the prior frontend if needed. Stop new producers and preserve queued mail, pending Sent copies and both encryption keys through Oracle rollback. Change the Vercel and BFF bridge secret together and verify the direct origin still rejects requests with the old secret.
