FROM node:22-alpine

ENV NODE_ENV=production DATA_DIR=/data
WORKDIR /app
RUN mkdir -p /data && chown node:node /data
COPY --chown=node:node telegram/ ./
USER node
CMD ["node", "bot.js"]
