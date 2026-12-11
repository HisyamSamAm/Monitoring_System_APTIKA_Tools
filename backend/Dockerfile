FROM node:22-bookworm-slim

WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN REDISMS_DISABLE_POSTINSTALL=true npm ci --include=dev

COPY prisma ./prisma
RUN npm run prisma:generate

COPY src ./src
COPY workers ./workers

ENV NODE_ENV=production SCREENSHOTS_ENABLED=false
ENV NODE_OPTIONS=--require=/app/src/db/railway-env.js
CMD ["node", "src/server.js"]
