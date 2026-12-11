# Next.js renderréteg (ADR-0004). Build kontextus: ./frontend
#   docker build -t pharmaverzum-web frontend
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
# Futásidejű változók: API_INTERNAL_URL (a C# API belső címe), PUBLIC_SITE_URL, PORT (Railway adja)
CMD ["node", "server.js"]
