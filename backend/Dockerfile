FROM node:22-bookworm-slim

ARG INSTALL_PLAYWRIGHT=false

WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY prisma ./prisma

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

RUN npm ci \
    && npm run prisma:generate \
    && mkdir -p /ms-playwright \
    && if [ "$INSTALL_PLAYWRIGHT" = "true" ]; then npx playwright install --with-deps chromium; fi \
    && npm prune --omit=dev

COPY src ./src
COPY workers ./workers
COPY scripts ./scripts

RUN mkdir -p /data/screenshots \
    && chown -R node:node /app /data /ms-playwright

ENV NODE_ENV=production \
    PORT=3001 \
    SCREENSHOTS_ENABLED=false \
    SCREENSHOTS_DIR=/data/screenshots \
    NODE_OPTIONS=--require=/app/src/shared/db/railway-env.js

USER node
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health/live').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
