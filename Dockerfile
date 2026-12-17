# Imagem da aplicação: servidor Next.js standalone + migrações (arranque.js) que correm antes de arrancar.
FROM node:22-bookworm-slim AS construcao
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG CLIENT=demo
ENV CLIENT=$CLIENT NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm run build:arranque \
 && { [ ! -d public ] || cp -r public .next/standalone/; } \
 && mkdir -p .next/standalone/.next && cp -r .next/static .next/standalone/.next/ \
 && rm -rf .next/standalone/drizzle && cp -r drizzle .next/standalone/drizzle \
 && rm -f .next/standalone/.env

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=construcao --chown=node:node /app/.next/standalone ./
USER node
EXPOSE 3000
CMD ["sh", "-c", "node arranque.js && node server.js"]
