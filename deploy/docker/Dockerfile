# The application as static files behind nginx, which runs without root rights on port 8080.
# From the top folder of the repository:
#
#   docker build -f deploy/docker/Dockerfile -t brain-tornado:local .
#
# Base images are pinned by tag. Node.js has the same version as in .woodpecker/ci.yaml.

ARG NODE_IMAGE=node:24.19.0-slim
ARG RUNTIME_IMAGE=nginxinc/nginx-unprivileged:1.30.6-alpine3.24

# The files are the same for every platform, so they are built once, on the platform of the builder.
# The legacy builder leaves BUILDPLATFORM empty; "linux" then means the architecture of this machine.
FROM --platform=${BUILDPLATFORM:-linux} ${NODE_IMAGE} AS build
WORKDIR /work
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit
COPY index.html vite.config.ts tsconfig.json LICENSE ./
COPY tsconfig tsconfig
COPY src src
COPY scripts/web-app.ts scripts/
# Shown in the application. The pipeline passes it; otherwise add
# --build-arg CI_COMMIT_SHA="$(git rev-parse HEAD)"
ARG CI_COMMIT_SHA=
RUN npm run build && cp LICENSE dist/app/

FROM ${RUNTIME_IMAGE}
LABEL org.opencontainers.image.title="BrainTornado" \
      org.opencontainers.image.description="Local-first visual brainstorming editor" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.source="https://github.com/russlank/brain-tornado"
COPY deploy/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /work/dist/app /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --start-interval=1s \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
# Without the start scripts of the base image, which would change files: the container can be read-only.
ENTRYPOINT ["nginx", "-g", "daemon off;"]
CMD []
