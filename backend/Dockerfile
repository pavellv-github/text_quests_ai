FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
COPY --chown=node:node package.json yarn.lock ./
RUN yarn install --frozen-lockfile --non-interactive
COPY --chown=node:node prisma ./prisma
RUN yarn prisma:generate
COPY --chown=node:node . .
RUN yarn build

FROM base AS runtime
ENV NODE_ENV=production
COPY --chown=node:node package.json yarn.lock ./
RUN yarn install --production --frozen-lockfile --non-interactive && yarn cache clean
COPY --from=build --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node prisma ./prisma
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:3000/health').then(async r=>{const s=await r.json();process.exit(r.ok && s.db==='up'?0:1)}).catch(()=>process.exit(1))"]
CMD ["yarn", "start:prod"]
