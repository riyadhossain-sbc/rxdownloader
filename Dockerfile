FROM node:22-bookworm-slim
WORKDIR /app
COPY . .
# Installs packages, downloads yt-dlp and ffmpeg, then builds the website and server.
RUN npm ci && npm run build
ENV NODE_ENV=production HOST=0.0.0.0 TRUST_PROXY=1
USER node
EXPOSE 4000
CMD ["node", "server/dist/index.js"]
