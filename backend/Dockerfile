FROM node:20-alpine
RUN apk add --no-cache ffmpeg ttf-dejavu
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY src/ ./src/
RUN mkdir -p /data/media
EXPOSE 3000
CMD ["node", "src/server.js"]
