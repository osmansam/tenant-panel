FROM node:22.22.0-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn/patches/ .yarn/patches/
RUN yarn install --immutable
COPY . .
ARG APP_RELEASE
ARG VITE_API_URL
ARG VITE_RUNTIME_APP_URL
ARG VITE_SENTRY_DSN
ARG VITE_APP_ENV=staging
ENV GITHUB_SHA=$APP_RELEASE
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_RUNTIME_APP_URL=$VITE_RUNTIME_APP_URL
ENV VITE_SENTRY_DSN=$VITE_SENTRY_DSN
ENV VITE_APP_ENV=$VITE_APP_ENV
# BuildKit secret mounts keep private upload credentials out of image layers.
RUN --mount=type=secret,id=sentry_auth_token,env=SENTRY_AUTH_TOKEN \
    --mount=type=secret,id=sentry_org,env=SENTRY_ORG \
    --mount=type=secret,id=sentry_project,env=SENTRY_PROJECT \
    NODE_OPTIONS=--max-old-space-size=4096 yarn build && yarn check:bundle

# Shared patched nginx runtime, also built as the standalone staging edge target.
FROM nginx:1.28-alpine AS nginx-runtime
# Optional vendor modules pin the old core revision. The application uses core
# HTTP/TLS/proxy features; install Alpine's patched core and retain image layout.
RUN cp /etc/nginx/nginx.conf /tmp/nginx.conf && \
    apk del nginx-module-acme nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt && \
    apk add --no-cache --upgrade nginx && \
    apk --no-cache upgrade && \
    mv /tmp/nginx.conf /etc/nginx/nginx.conf && \
    mkdir -p /etc/nginx/conf.d && \
    rm -f /docker-entrypoint.d/10-listen-on-ipv6-by-default.sh

FROM nginx-runtime AS panel
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/api-proxy.conf /etc/nginx/api-proxy.conf
COPY deploy/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
