FROM node:24-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY server server
COPY shared shared
COPY web web
COPY drizzle drizzle
COPY scripts scripts
COPY tests tests
COPY *.config.ts tsconfig.json .prettier* ./

FROM base AS qa
COPY compose.yaml Dockerfile .dockerignore README.md ./
COPY docker docker
RUN npx playwright install --with-deps chromium
CMD ["npm", "run", "qa"]

FROM base AS build
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim AS app
WORKDIR /app
ENV NODE_ENV=production CONTAINER=yes
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY server server
COPY shared shared
COPY drizzle drizzle
COPY scripts/seed.ts scripts/seed.ts
COPY package.json ./
USER node
CMD ["sh", "-ec", "npm run db:migrate && npm run db:seed && exec node --import tsx server/start.ts"]
