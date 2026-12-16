# SupplyChainIQ web container: Vite build served by nginx, which proxies /api to the API container.
# Build context: repository root.
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci -w web --no-audit --no-fund
COPY web web
# Same-origin API calls (/api) through the nginx proxy; no keys or secrets in the bundle.
ENV VITE_API_URL=""
RUN npm run build -w web

FROM nginx:1.27-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 80
