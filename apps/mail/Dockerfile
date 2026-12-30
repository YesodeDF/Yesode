FROM node:22-alpine AS build
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/mail/package.json apps/mail/package.json
RUN corepack enable && pnpm install --frozen-lockfile --filter @yesode/mail...
COPY apps/mail apps/mail
COPY packages/shared/src/brand packages/shared/src/brand
RUN pnpm --filter @yesode/mail run build

FROM node:22-alpine AS runtime
WORKDIR /app
COPY --from=build /src/apps/mail/dist ./dist
COPY --from=build /src/apps/mail/server ./server
ENV NODE_ENV=production
ENV MAIL_BFF_BIND_HOST=0.0.0.0
ENV MAIL_BFF_PORT=8080
USER node
EXPOSE 8080
ENTRYPOINT ["node", "server/bff.mjs"]
