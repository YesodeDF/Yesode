FROM node:22-alpine
WORKDIR /app
COPY apps/mail/server ./server
ENV NODE_ENV=production
ENV MAIL_BFF_BIND_HOST=0.0.0.0
ENV MAIL_BFF_PORT=8080
USER node
EXPOSE 8080
ENTRYPOINT ["node", "server/bff.mjs"]
