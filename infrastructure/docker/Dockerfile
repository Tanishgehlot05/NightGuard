FROM node:22.18-bookworm-slim
WORKDIR /opt/guard
RUN npm install --ignore-scripts --no-audit --no-fund @stryker-mutator/core@9.1.0
COPY infrastructure/docker/mutate.mjs /opt/guard/mutate.mjs
USER node
WORKDIR /app
