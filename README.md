# RX Downloader

React + Vite frontend and Express API. Downloads public videos and audio from YouTube, Facebook and many other sites (through [yt-dlp](https://github.com/yt-dlp/yt-dlp)), plus direct media-file links.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/riyadhossain-sbc/rxdownloader)

## Requirements
- Node.js **22 or newer**
- Internet access during `npm install` (it downloads yt-dlp and ffmpeg)

## Run
**Windows:** double-click `start.bat`, then use http://localhost:4000.

**Any system:**

    npm install
    npm run build
    npm start

**Development:** `npm run dev`, then open http://localhost:5173.

## When a site stops working
Video sites change often. Update the engine, then restart:

    npm run update-engine

## Putting it online
This needs a server that keeps running Node.js (a VPS, for example). Static hosting such as Netlify or GitHub Pages cannot run it. Use HTTPS. See Security below for proxy settings.

YouTube and Facebook often block requests from data-centre IP addresses, so a hosted copy can fail where a home computer works.

## Security
- Run the built site (`npm run build`, `npm start`) when others use it. Never expose `npm run dev`, which serves the original source.
- Server code stays on the server. Browser code is minified without source maps, but any visitor can still read what their browser receives, so never put secrets in `client/`.
- The server listens on this computer only. To allow other devices or to host it, set `HOST=0.0.0.0` in `server/.env`, use HTTPS, and set `TRUST_PROXY=1` behind a reverse proxy.
- Keep `server/.env` private, and update regularly: `npm audit`, `npm run update-engine`.

## Production with HTTPS (VPS)
Point your domain's A record to the server, then:

    sudo apt update && sudo apt install -y docker.io docker-compose-v2
    echo "DOMAIN=yourdomain.com" > .env
    sudo docker compose up -d --build

Or simply run `sudo bash deploy.sh yourdomain.com`, which does the above and rebuilds weekly. Caddy gets the HTTPS certificate automatically. To update the download engine and packages:

    sudo docker compose build --no-cache --pull && sudo docker compose up -d

Server checklist: allow only ports 22, 80 and 443, log in with SSH keys instead of passwords, turn on automatic security updates (`unattended-upgrades`), and block the containers from reaching private and cloud-metadata addresses (for example 169.254.169.254) in your firewall.

## Capacity
There is no per-user download quota, but hardware and bandwidth are finite. Extra downloads wait in a queue. Tune the values in `docker-compose.yml`.

## License
[MIT](LICENSE). Free to use, change and share. yt-dlp and ffmpeg are separate projects with their own licenses. Security reports: see [SECURITY.md](SECURITY.md).

## Limits
- No accounts, credits or download quota. Server protections (see `server/.env.example`): 2 GB per file, 3 downloads at once (others wait in line), 60 requests per minute per IP.
- Public content only. Private, login-only, live and DRM-protected videos and playlists are not supported.
- Download only content you own or have permission to save. Platform terms, including YouTube's, restrict downloading.
- Files are processed in a temporary folder and removed after 15 minutes.
- No tool can guarantee that a downloaded file is malware-free.
