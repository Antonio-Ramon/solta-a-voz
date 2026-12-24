FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
COPY --from=build /app/package*.json /app/tsconfig.base.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/shared shared
COPY --from=build /app/backend backend
COPY --from=build /app/frontend/dist frontend/dist
ENV NODE_ENV=production
# Absoluto: o servidor roda a partir de backend/.
ENV STATIC_DIR=/app/frontend/dist/frontend/browser
USER node
WORKDIR /app/backend
# Sem npm no meio: o SIGTERM chega direto no servidor.
CMD ["node", "--import", "tsx", "src/main.ts"]
