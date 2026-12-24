# syntax=docker/dockerfile:1.7

# ==============================================================================
# Stage 1: Angular 18 Production Build (Pinned Node 22 LTS)
# ==============================================================================
FROM node:22-bookworm-slim AS build
ARG BASE_HREF=/

WORKDIR /app

# Copy dependency manifests first for optimal Docker layer caching
COPY package.json package-lock.json ./
RUN --mount=type=cache,id=northstar-admin-ui-npm,target=/root/.npm \
    npm ci --no-audit --no-fund

# Copy application source and run production build with configured base-href
COPY . .
RUN npm run build -- --configuration=production --base-href "${BASE_HREF}" \
    && test -s /app/dist/north-star.ui/browser/index.html \
    && ! find /app/dist/north-star.ui/browser -type f -name '*.map' | grep -q .

# ==============================================================================
# Stage 2: Hardened Non-Root Nginx Runtime (Zero Node.js / Dev Dependencies)
# ==============================================================================
FROM nginx:1.28-alpine AS runtime

LABEL org.opencontainers.image.title="NorthStar Admin UI (Angular 18)" \
      org.opencontainers.image.description="Production static Nginx container for NorthStar staff admin management SPA" \
      org.opencontainers.image.licenses="MIT"

# Remove default Nginx configs and static placeholder content
RUN rm -rf /etc/nginx/conf.d/* /usr/share/nginx/html/*

# Copy container Nginx config, runtime config entrypoint, and production artifacts
COPY --chown=root:root nginx.conf /etc/nginx/nginx.conf
COPY --chown=root:root docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY --from=build --chown=root:root /app/dist/north-star.ui/browser/ /usr/share/nginx/html/

RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
    && chmod 0555 /usr/local/bin/docker-entrypoint.sh \
    && chmod -R a-w /usr/share/nginx/html \
    && chown -R nginx:nginx /var/cache/nginx /var/log/nginx \
    && nginx -t \
    && rm -rf /tmp/nginx.pid /tmp/client_temp /tmp/proxy_temp /tmp/fastcgi_temp /tmp/uwsgi_temp /tmp/scgi_temp

ENV ADMIN_API_BASE_URL=/api \
    ADMIN_CATALOG_BASE_URL=/api/catalog \
    ADMIN_HEALTH_URL=/health

EXPOSE 8080

USER nginx

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/healthz | grep -qx 'healthy' || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
