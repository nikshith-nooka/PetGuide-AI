# Optional self-hosting: builds the app and serves dist/ with nginx as a non-root user on port 8080.
#   docker build -t petguide .                 (served at /; GitHub Pages builds for /PetGuide-AI/ instead)
#   docker run --rm -p 8080:8080 petguide      -> http://localhost:8080/
# GitHub Pages does not need this (docs/deploy.md).

FROM node:24.24.0-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN BASE_PATH=/ npm run build

# The nginx team publishes current builds on ghcr.io (Docker Hub's nginxinc copy lagged behind security fixes).
FROM ghcr.io/nginx/nginx-unprivileged:1.30.9-alpine-slim@sha256:2f4941bde3c236817a85477f838e0a327cca4f221a20d01bcd49d5b34153636f
# Alpine fixes released after the pinned image, then back to the image's non-root nginx user.
USER root
RUN apk upgrade --no-cache
USER 101
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
