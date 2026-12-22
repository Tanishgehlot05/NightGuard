FROM node:22-alpine
WORKDIR /shop
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --omit=dev --include=optional && node -e "require('pg')"
COPY src ./src
COPY server.mjs ./
USER node
CMD ["node", "server.mjs"]
