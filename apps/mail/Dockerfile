# syntax=docker/dockerfile:1

ARG NODE_IMAGE=node:22-alpine
ARG SECURITY_PATCH_EPOCH=0

FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS validate
WORKDIR /src
COPY apps/mail/server ./server
RUN set -eu; \
  for file in server/*.mjs; do \
    node --check "$file"; \
  done

FROM ${NODE_IMAGE} AS runtime
ARG SECURITY_PATCH_EPOCH

# Refresh all Alpine packages (including busybox and CA certificates) and strip
# npm, npx, yarn, corepack, their bundled node_modules, headers, docs, and caches.
# Keeps Node.js 22, CA certificates, and BusyBox (for healthcheck sh/wget).
RUN set -eux; \
  echo "security_patch_epoch=${SECURITY_PATCH_EPOCH}"; \
  apk update; \
  apk upgrade --no-cache; \
  apk add --no-cache --upgrade busybox ca-certificates; \
  update-ca-certificates; \
  rm -rf \
    /usr/local/bin/npm \
    /usr/local/bin/npx \
    /usr/local/bin/corepack \
    /usr/local/bin/yarn \
    /usr/local/bin/yarnpkg \
    /usr/local/lib/node_modules \
    /opt/yarn* \
    /usr/local/include/node \
    /usr/local/share/doc \
    /usr/local/share/man \
    /usr/local/share/.cache \
    /root/.npm \
    /root/.cache \
    /home/node/.npm \
    /home/node/.cache \
    /var/cache/apk/* \
    /tmp/*; \
  for bin in npm npx corepack yarn yarnpkg; do \
    test ! -e "/usr/local/bin/${bin}" && test ! -L "/usr/local/bin/${bin}"; \
  done; \
  test ! -e /usr/local/lib/node_modules; \
  if [ -d /opt ]; then test -z "$(find /opt -maxdepth 1 -name 'yarn*')"; fi; \
  test "$(id -u node)" = "1000"; \
  test "$(id -g node)" = "1000"; \
  command -v sh >/dev/null; \
  command -v wget >/dev/null; \
  test -s /etc/ssl/certs/ca-certificates.crt

WORKDIR /app
COPY --from=validate --chown=0:0 /src/server/ ./server/
RUN chmod 0555 /app /app/server && chmod 0444 /app/server/*.mjs

ENV NODE_ENV=production
ENV MAIL_BFF_BIND_HOST=0.0.0.0
ENV MAIL_BFF_PORT=8080

USER 1000:1000
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/health/live >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/node", "/app/server/bff.mjs"]
