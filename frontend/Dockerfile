# syntax=docker/dockerfile:1
FROM node:20-alpine

WORKDIR /app

# Copy manifests first — layer is cached until package.json changes
COPY package*.json ./

# BuildKit cache mount: node_modules persist between builds
RUN --mount=type=cache,target=/root/.npm \
    npm install --prefer-offline

# Source copied last — changes here don't bust the npm cache
COPY . .

EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host"]
