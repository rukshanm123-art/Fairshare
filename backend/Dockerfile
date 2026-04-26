# syntax=docker/dockerfile:1
FROM node:20-alpine

# Install OpenSSL (needed by Prisma on Alpine/ARM64)
RUN apk add --no-cache openssl openssl-dev

WORKDIR /app

# Copy manifests first — layer is cached until package.json changes
COPY package*.json ./

# BuildKit cache mount: node_modules persist between builds
RUN --mount=type=cache,target=/root/.npm \
    npm install --prefer-offline

COPY prisma ./prisma
RUN npx prisma generate

# Source copied last — changes here don't bust the npm cache
COPY . .

EXPOSE 3001
# Push schema to DB then start server
CMD ["sh", "-c", "npx prisma db push --accept-data-loss && npm run dev"]
