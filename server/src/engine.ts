import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError } from './net.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const bundled = path.resolve(here, '../bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
const ytdlp = () => process.env.YTDLP_PATH || (existsSync(bundled) ? bundled : 'yt-dlp');
const ffmpegStatic = createRequire(import.meta.url)('ffmpeg-static') as string | null;
export const ffmpegPath = process.env.FFMPEG_PATH || (ffmpegStatic && existsSync(ffmpegStatic) ? ffmpegStatic : 'ffmpeg');

export const engineReady = () => spawnSync(ytdlp(), ['--version']).status === 0;
export const ffmpegReady = () => spawnSync(ffmpegPath, ['-version']).status === 0;

// "-generic" keeps yt-dlp to known websites, so it cannot be used to probe arbitrary hosts.
const baseArgs = () => [
  '--ignore-config', '--no-playlist', '--use-extractors', 'default,-generic',
  '--js-runtimes', `node:${process.execPath}`, '--socket-timeout', '20'
];

function killTree(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
}

// The engine's own reason, shown under the error. Server file paths are removed.
const reason = (line: string) => line.replace(/^ERROR:\s*/, '').replace(/(^|[\s'"])(\/[\w.-]+){2,}\/?/g, '$1…').slice(0, 220);

function friendly(stderr: string, exit: string) {
  const line = stderr.split('\n').filter(l => l.startsWith('ERROR')).pop() || stderr.trim().split('\n').pop() || '';
  if (/unsupported url|no suitable extractor/i.test(line)) return new AppError('unsupported', 'This website or link is not supported.', 415);
  if (/drm/i.test(line)) return new AppError('drm', 'This video is DRM protected and cannot be downloaded.', 422);
  if (/not a bot|rate.?limit|429|403|captcha|failed to extract any player response|all player responses are invalid/i.test(line)) return new AppError('blocked', 'The website is temporarily blocking this server. Try again later.', 429);
  if (/private|log ?in|sign in|cookies|members.only|registered users|age/i.test(line)) return new AppError('private', 'This video is private or needs a login. Only public videos work.', 422);
  if (line) console.error('[yt-dlp]', line);
  return new AppError('failed', 'Could not get this video. Check the link, or update the engine with "npm run update-engine".', 422, reason(line) || `Engine stopped (${exit}). The server may be out of memory.`);
}

export function run(args: string[], opts: { signal?: AbortSignal; timeoutMs: number; onLine?: (line: string) => void }) {
  opts.signal?.throwIfAborted();
  return new Promise<string>((resolve, reject) => {
    const child = spawn(ytdlp(), [...baseArgs(), ...args], {
      windowsHide: true, detached: process.platform !== 'win32',
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }
    });
    let out = '', err = '', pending = '';
    const stop = () => killTree(child);
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; stop(); }, opts.timeoutMs);
    opts.signal?.addEventListener('abort', stop, { once: true });
    child.stdout.setEncoding('utf8').on('data', (d: string) => {
      if (!opts.onLine) { out += d; if (out.length > 30_000_000) stop(); return; }
      const lines = (pending + d).split(/\r?\n/); pending = lines.pop() || ''; lines.forEach(opts.onLine);
    });
    child.stderr.setEncoding('utf8').on('data', (d: string) => { err = (err + d).slice(-8000); });
    const cleanup = () => { clearTimeout(timer); opts.signal?.removeEventListener('abort', stop); };
    child.on('error', () => { cleanup(); reject(new AppError('engine', 'Download engine is not installed. Run "npm run update-engine".', 503)); });
    child.on('close', (code, signal) => {
      cleanup();
      if (code === 0) return resolve(out);
      reject(timedOut ? new AppError('timeout', 'The server took too long. Please try again.', 504) : friendly(err, signal || `exit ${code}`));
    });
  });
}
