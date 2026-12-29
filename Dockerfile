FROM node:22-bookworm-slim
# A Python install of yt-dlp starts much faster than the single-file binary.
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
  && python3 -m venv /opt/yt && /opt/yt/bin/pip install --no-cache-dir 'yt-dlp[default]' \
  && rm -rf /var/lib/apt/lists/*
ENV YTDLP_PATH=/opt/yt/bin/yt-dlp
WORKDIR /app
COPY . .
# Installs packages, downloads yt-dlp and ffmpeg, then builds the website and server.
RUN npm ci && npm run build
ENV NODE_ENV=production HOST=0.0.0.0 TRUST_PROXY=1
USER node
EXPOSE 4000
CMD ["node", "server/dist/index.js"]
