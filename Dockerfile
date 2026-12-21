FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=7860

RUN chown -R 1000:1000 /app
USER 1000

EXPOSE 7860

CMD ["npm", "start"]
