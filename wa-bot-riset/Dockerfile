# Bot WA berbasis Baileys: TIDAK butuh Chromium/Puppeteer, jadi image kecil dan RAM jauh lebih hemat.
# (Dockerfile ini belum diuji build di lingkungan pengembangan saya — coba build lokal dulu.)
FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY index.js ./
COPY src ./src
ENV HOST=0.0.0.0 PORT=3005 AUTH_DIR=/data/auth_info
# Mount volume ke /data supaya sesi WhatsApp tidak hilang saat container restart
VOLUME ["/data"]
EXPOSE 3005
CMD ["node", "index.js"]
