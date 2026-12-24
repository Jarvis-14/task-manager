FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

# Run as non-root user provided by the official Node image
USER node

EXPOSE 3000

CMD ["node", "src/server.js"]