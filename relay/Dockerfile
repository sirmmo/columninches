# Column Inches' relay: the OpenColumns relay (vendor/opencolumns/relay) with Column Inches' game
# folder (game/), which gives it the world, the prompts' voice and the story rules. Built from the
# repository root:   docker build -f relay/Dockerfile -t columninches-relay .
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/relay
COPY vendor/opencolumns/relay/package.json vendor/opencolumns/relay/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY vendor/opencolumns/src/ /app/src/
COPY vendor/opencolumns/relay/server.mjs ./
COPY game/ /app/game/
# The answer cache and the story store live in /data (a volume in deploy/stack.yml), written as
# the node user.
RUN mkdir -p /data/cache /data/store && chown -R node:node /data
USER node
ENV PORT=8080 CACHE_DIR=/data/cache STORE_DIR=/data/store GAME_DIR=/app/game
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8080/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "server.mjs"]
