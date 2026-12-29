// Downloads the official yt-dlp binary into server/bin and verifies its SHA-256.
// Run again with `npm run update-engine` whenever a site stops working.
import { createHash } from 'node:crypto';
import { chmod, mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const asset = {
  'win32-x64': 'yt-dlp.exe', 'win32-arm64': 'yt-dlp_arm64.exe', 'win32-ia32': 'yt-dlp_x86.exe',
  'darwin-x64': 'yt-dlp_macos', 'darwin-arm64': 'yt-dlp_macos',
  'linux-x64': 'yt-dlp_linux', 'linux-arm64': 'yt-dlp_linux_aarch64'
}[`${process.platform}-${process.arch}`];
const base = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
const bin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bin');
const target = path.join(bin, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

if (process.env.YTDLP_PATH) process.exit(0); // an engine is already provided

try {
  if (!asset) throw new Error(`Unsupported platform ${process.platform}-${process.arch}`);
  console.log(`Downloading ${asset} ...`);
  const [file, sums] = await Promise.all([get(`${base}/${asset}`), get(`${base}/SHA2-256SUMS`)]);
  const expected = sums.toString().split('\n').map(l => l.trim().split(/\s+/)).find(p => p[1] === asset)?.[0];
  if (expected !== createHash('sha256').update(file).digest('hex')) throw new Error('Checksum mismatch, file rejected.');
  await mkdir(bin, { recursive: true });
  await writeFile(`${target}.tmp`, file);
  await chmod(`${target}.tmp`, 0o755);
  await rename(`${target}.tmp`, target);
  console.log('Download engine is ready.');
} catch (error) {
  // Do not break `npm install`; the server reports a clear message if the engine is missing.
  console.warn(`Could not install yt-dlp: ${error.message}\nRun "npm run update-engine" again when online.`);
}
