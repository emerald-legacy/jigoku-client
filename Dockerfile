# Build stage
FROM node:26.15.1-alpine3.24@sha256:dd6f241b9c59c6b93629e3b597f4581a834bce342b9834a68cd6cb264abe113f AS builder

WORKDIR /app

# Suppress npm's "new major version available" notice — the node image pins npm
ENV NPM_CONFIG_UPDATE_NOTIFIER=false

COPY package*.json ./

RUN --mount=type=cache,target=/root/.npm npm ci

COPY . .

ARG BUILD_VERSION=LOCAL
ENV BUILD_VERSION=$BUILD_VERSION
# Set by the deploy workflow; empty for local builds
ARG CI
ENV CI=$CI

# Build server (tsc) and client bundle (vite), then remove dev dependencies.
# CI images don't ship the sourcemaps: nothing uses them and express.static would serve them.
RUN mkdir -p server/logs public/img/cards && npm run build:all && npm prune --omit=dev \
    && if [ -n "$CI" ]; then find public -name '*.map' -delete; fi

# Production stage
FROM node:26.15.1-alpine3.24@sha256:dd6f241b9c59c6b93629e3b597f4581a834bce342b9834a68cd6cb264abe113f


WORKDIR /app

# Copy pruned node_modules and built artifacts. --chown sets the owner while copying, so the
# files aren't copied again into a chown layer. Files from the build context (config, views,
# token art) keep their host permissions, which may be owner-only, so the node user must own them.
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/build ./build
COPY --from=builder --chown=node:node /app/views ./views
COPY --from=builder --chown=node:node /app/config ./config
COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node --chmod=755 /app/docker-entrypoint.sh ./

RUN mkdir -p build/server/logs public/img/cards && chown node:node build/server/logs public/img/cards

ARG BUILD_VERSION=LOCAL
ENV NODE_ENV=production
ENV BUILD_VERSION=$BUILD_VERSION
ENV PORT=4000

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=3s --start-period=60s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:4000/health || exit 1

CMD ["./docker-entrypoint.sh"]
