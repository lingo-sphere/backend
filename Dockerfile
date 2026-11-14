# Dockerfile triển khai toàn bộ hệ sinh thái Backend Microservices với PM2 runtime.
FROM node:20-alpine AS builder

WORKDIR /app

RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json .npmrc ./
COPY scripts/patch-soft-delete.js ./scripts/patch-soft-delete.js
RUN --mount=type=cache,target=/root/.npm npm ci --legacy-peer-deps

COPY . .
RUN npm run build:all
RUN npm prune --omit=dev --legacy-peer-deps

FROM node:20-alpine AS runner

WORKDIR /app

# Browser recordings must be decoded to 16 kHz mono PCM before Azure Speech.
# Keep this in the runtime stage: installing it in builder does not ship it.
RUN apk add --no-cache ffmpeg \
    && ffmpeg -version \
    && npm install -g pm2

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/ecosystem.config.js ./ecosystem.config.js
COPY --from=builder /app/apps/api-gateway/views ./apps/api-gateway/views
COPY --from=builder /app/apps/notification-service/src/templates ./apps/notification-service/src/templates
COPY --from=builder /app/apps/notification-service/src/templates ./dist/apps/notification-service/templates

EXPOSE 8080

CMD ["pm2-runtime", "start", "ecosystem.config.js"]
