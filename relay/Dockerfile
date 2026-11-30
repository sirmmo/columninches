# The Column Inches relay. Built from the repository root (it shares js/world.js and js/schema.js
# with the game):   docker build -f relay/Dockerfile -t columninches-relay .
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/relay
COPY relay/package.json relay/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY js/world.js js/schema.js /app/js/
COPY relay/server.mjs relay/prompts.mjs ./
# The answer cache lives in /data/cache (a volume in deploy/stack.yml), written as the node user.
RUN mkdir -p /data/cache && chown -R node:node /data
USER node
ENV PORT=8080 CACHE_DIR=/data/cache
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8080/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "server.mjs"]
