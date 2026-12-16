# SupplyChainIQ API container (Express + Prisma on PostgreSQL). Build context: repository root.
FROM node:22-bookworm-slim

# Prisma's engines need OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV SCARF_ANALYTICS=false \
    PRISMA_HIDE_UPDATE_MESSAGE=1 \
    NPM_CONFIG_UPDATE_NOTIFIER=false

# Install workspace dependencies first for better layer caching.
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci -w api --no-audit --no-fund

COPY api api
WORKDIR /app/api

# The prototype schema targets SQLite; the container uses the generated PostgreSQL copy.
RUN node scripts/postgres-schema.mjs \
  && npx prisma generate --schema prisma/postgres/schema.prisma

USER node
EXPOSE 4000
# Applies the schema, seeds an empty database (Simulated demo data), then starts the API.
CMD ["npm", "run", "start:docker"]
