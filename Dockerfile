FROM node:22-alpine
WORKDIR /app
COPY index.html ./
COPY src ./src
COPY server ./server
RUN mkdir -p /data && chown node:node /data
USER node
ENV NODE_ENV=production PORT=80 DATA_DIR=/data
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1
CMD ["node", "--no-warnings", "server/server.js"]
