FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig.json ./
COPY src src
CMD ["npm","run","dev","--","--host","0.0.0.0"]
