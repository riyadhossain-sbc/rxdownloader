import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { ffmpegPath, run } from './engine.js';
import { MAX_BYTES, directName, isMediaType } from './media.js';
import { AppError, safeFetch, validateUrl } from './net.js';

const ROOT = path.join(tmpdir(), 'rx-downloader');
const MAX_ACTIVE = Number(process.env.MAX_ACTIVE_DOWNLOADS || 3);
const KEEP_MS = 15 * 60_000;
const MAX_STORED = Number(process.env.MAX_STORED_DOWNLOADS || 10);
const MAX_PER_IP = Number(process.env.MAX_DOWNLOADS_PER_IP || 2);
const MAX_QUEUE = Number(process.env.MAX_QUEUE || 50);

export type Job = {
  id: string; status: 'working' | 'ready' | 'error'; phase: 'queued' | 'starting' | 'downloading' | 'processing';
  percent: number | null; speed: number | null; eta: number | null; size: number | null;
  filename: string; owner: string; file?: string; error?: { code: string; message: string; detail?: string };
  dir: string; abort: AbortController; timer?: NodeJS.Timeout; touched: number;
};
export const jobs = new Map<string, Job>();

export const clearTemp = () => rm(ROOT, { recursive: true, force: true });

// Extra visitors wait in line instead of getting an error.
const queue: { job: Job; start: () => void }[] = [];
let active = 0;
function next() {
  while (active < MAX_ACTIVE && queue.length) queue.shift()!.start();
}
export const position = (job: Job) => queue.findIndex(q => q.job === job) + 1;

export async function removeJob(job: Job) {
  job.abort.abort(); clearTimeout(job.timer); jobs.delete(job.id);
  const waiting = queue.findIndex(q => q.job === job);
  if (waiting >= 0) queue.splice(waiting, 1);
  await rm(job.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}

// Cancel jobs whose browser tab stopped asking for progress.
setInterval(() => { for (const job of jobs.values()) if (job.status === 'working' && Date.now() - job.touched > 3 * 60_000) void removeJob(job); }, 15_000).unref();

export async function createJob(url: string, option: string, owner: string) {
  await validateUrl(url);
  if (queue.length >= MAX_QUEUE) throw new AppError('busy', 'The server is busy. Try again in a moment.', 429);
  if ([...jobs.values()].filter(j => j.status === 'working' && j.owner === owner).length >= MAX_PER_IP) throw new AppError('busy', 'Wait for your current downloads to finish.', 429);
  const id = randomUUID();
  const job: Job = { id, status: 'working', phase: 'queued', percent: null, speed: null, eta: null, size: null, filename: '', owner, dir: path.join(ROOT, id), abort: new AbortController(), touched: Date.now() };
  jobs.set(id, job);
  queue.push({ job, start: () => void execute(job, url, option) });
  next();
  return job;
}

async function execute(job: Job, url: string, option: string) {
  active++;
  job.phase = 'starting';
  // Limit disk use: drop the oldest finished files once too many are stored.
  const finished = [...jobs.values()].filter(j => j.status !== 'working');
  await Promise.all(finished.slice(0, Math.max(0, finished.length - MAX_STORED + 1)).map(removeJob));
  await mkdir(job.dir, { recursive: true })
    .then(() => { job.abort.signal.throwIfAborted(); return option === 'original' ? direct(job, url) : platform(job, url, option); })
    .then(() => { job.status = 'ready'; job.percent = 100; })
    .catch(async e => {
      job.status = 'error';
      job.error = e instanceof AppError ? { code: e.code, message: e.message, detail: e.detail } : { code: 'failed', message: 'Download failed. Please try again.' };
      await rm(job.dir, { recursive: true, force: true }).catch(() => {});
    })
    .finally(() => {
      active--; next();
      if (!jobs.has(job.id)) return void rm(job.dir, { recursive: true, force: true }).catch(() => {});
      job.timer = setTimeout(() => void removeJob(job), KEEP_MS); job.timer.unref();
    });
}

async function direct(job: Job, url: string) {
  const signal = AbortSignal.any([job.abort.signal, AbortSignal.timeout(60 * 60_000)]);
  const { res, finalUrl } = await safeFetch(url, 'GET', signal);
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!res.ok || !res.body || !isMediaType(type)) { await res.body?.cancel(); throw new AppError('failed', 'The link did not return a video or audio file.', 422); }
  const total = Number(res.headers.get('content-length')) || null;
  if (total && total > MAX_BYTES) { await res.body.cancel(); throw new AppError('tooLarge', 'This file exceeds the per-file size limit.', 413); }
  job.filename = directName(finalUrl, type); job.phase = 'downloading';
  const file = path.join(job.dir, 'media'); const started = Date.now(); let received = 0;
  const meter = new Transform({ transform(chunk, _enc, done) {
    received += chunk.length;
    if (received > MAX_BYTES) return done(new AppError('tooLarge', 'This file exceeds the per-file size limit.', 413));
    job.speed = received / Math.max(0.5, (Date.now() - started) / 1000);
    if (total) { job.percent = Math.min(99, Math.floor(received / total * 100)); job.eta = Math.round((total - received) / job.speed); }
    done(null, chunk);
  } });
  await pipeline(Readable.fromWeb(res.body as import('node:stream/web').ReadableStream), meter, createWriteStream(file), { signal });
  job.file = file; job.size = received;
}

export function formatArgs(option: string) {
  if (option === 'mp3') return ['-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '0'];
  const height = /^v(\d{3,4})$/.exec(option)?.[1];
  // Prefer H.264 + AAC so the MP4 plays everywhere.
  return ['-f', 'bv*+ba/b', '-S', `${height ? `res:${height}` : 'res'},vcodec:h264,acodec:aac`, '--merge-output-format', 'mp4', '--remux-video', 'mp4'];
}

async function platform(job: Job, url: string, option: string) {
  let tooLarge = false;
  const guard = setInterval(async () => {
    const names = await readdir(job.dir).catch(() => []);
    const sizes = await Promise.all(names.map(n => stat(path.join(job.dir, n)).then(s => s.size, () => 0)));
    if (sizes.reduce((a, b) => a + b, 0) > MAX_BYTES * 2) { tooLarge = true; job.abort.abort(); }
  }, 2000);
  // Video and audio often arrive as two streams; show them as one 0-99% bar.
  let streams = 1, index = 0, last = 0;
  const number = (v: string) => Number.isFinite(Number(v)) ? Number(v) : null;
  try {
    await run([
      ...formatArgs(option), '--ffmpeg-location', ffmpegPath, '--max-filesize', String(MAX_BYTES), '--concurrent-fragments', '4',
      '--print', 'before_dl:RXF|%(format_id)s', '--newline', '--progress', '--progress-delta', '0.4',
      '--progress-template', 'download:RXP|%(progress.downloaded_bytes)s|%(progress.total_bytes,progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s',
      '--progress-template', 'postprocess:RXM',
      '-o', path.join(job.dir.replace(/%/g, '%%'), '%(title).80B [%(id)s].%(ext)s'), '--windows-filenames', '--no-mtime', '--', url
    ], { signal: job.abort.signal, timeoutMs: 60 * 60_000, onLine: line => {
      if (line === 'RXM') { job.phase = 'processing'; job.speed = job.eta = null; return; }
      if (line.startsWith('RXF|')) { streams = line.slice(4).split('+').length; return; }
      if (!line.startsWith('RXP|')) return;
      const [, got, total, speed, eta] = line.split('|');
      job.phase = 'downloading'; job.speed = number(speed); job.eta = number(eta);
      if (!number(total)) { job.percent = null; return; }
      const part = Number(got) / Number(total);
      if (part < last - 0.5 && index < streams - 1) index++;
      last = part;
      // With two streams, the video is by far the larger one.
      const [from, span] = streams === 2 ? (index ? [90, 9] : [0, 90]) : [0, 99];
      job.percent = Math.max(job.percent ?? 0, Math.min(99, Math.floor(from + part * span)));
    } });
  } catch (e) {
    throw tooLarge ? new AppError('tooLarge', 'This file exceeds the per-file size limit.', 413) : e;
  } finally { clearInterval(guard); }
  const done = (await readdir(job.dir)).filter(n => !/\.(part|ytdl)$/i.test(n));
  if (done.length !== 1 || /\.f[\w-]+\.\w+$/.test(done[0])) throw new AppError('tooLarge', 'The file was not created. It may exceed the size limit.', 422);
  job.file = path.join(job.dir, done[0]); job.filename = done[0]; job.size = (await stat(job.file)).size;
}
