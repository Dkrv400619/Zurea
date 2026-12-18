# =============================================================================
# Stage 1: Build Frontend (Vite + React + PWA)
# =============================================================================
FROM node:22-slim AS frontend-builder
WORKDIR /app

ARG VITE_API_URL=/api
ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_GITHUB_REPO_URL="https://github.com/zurea-app/zurea"

ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
ENV VITE_GITHUB_REPO_URL=${VITE_GITHUB_REPO_URL}

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts ./
COPY public ./public
COPY src ./src

RUN npm run build

# =============================================================================
# Stage 2: Build Backend (Express + TypeScript + SQLite)
# =============================================================================
FROM node:22-slim AS backend-builder
WORKDIR /app/server

COPY server/package.json server/package-lock.json* ./
RUN npm ci

COPY server/tsconfig.json ./
COPY server/src ./src

RUN npm run build

# =============================================================================
# Stage 3: Minimal Production Runtime (Non-Root)
# =============================================================================
FROM node:22-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0
ENV DATA_DIR=/app/server/data
ENV DB_PATH=/app/server/data/zurea.db
ENV ATTACHMENTS_DIR=/app/server/data/attachments

# Install production-only dependencies for the backend
WORKDIR /app/server
COPY server/package.json server/package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy compiled frontend and backend artifacts
COPY --from=frontend-builder /app/dist /app/dist
COPY --from=backend-builder /app/server/dist /app/server/dist

# Prepare writable data directory owned by non-root user `node`
RUN mkdir -p /app/server/data/attachments && chown -R node:node /app

USER node

EXPOSE 8080
VOLUME ["/app/server/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--experimental-sqlite", "dist/index.js"]
