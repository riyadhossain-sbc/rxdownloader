import 'dotenv/config';
import express, { type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { engineReady, ffmpegReady } from './engine.js';
import { clearTemp, createJob, jobs, position, removeJob, type Job } from './jobs.js';
import { analyze } from './media.js';
import { AppError } from './net.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);
// Only this computer can connect unless HOST is changed on purpose.
const HOST = process.env.HOST || '127.0.0.1';
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
app.use(helmet({ contentSecurityPolicy: { directives: {
  'default-src': ["'self'"], 'script-src': ["'self'"], 'connect-src': ["'self'"], 'img-src': ["'self'", 'data:', 'https:'],
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], 'font-src': ["'self'", 'https://fonts.gstatic.com'],
  'object-src': ["'none'"], 'frame-ancestors': ["'none'"], 'form-action': ["'self'"], 'upgrade-insecure-requests': null
} } }));
// Other websites must not be able to drive this API from a visitor's browser.
app.use('/api', (req, res, next) => {
  if (req.get('sec-fetch-site') === 'cross-site') return res.status(403).json({ code: 'failed', error: 'Cross-site requests are not allowed.' });
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '16kb' }));

// Not a download quota: only stops scripts from flooding the server. Progress polling is exempt.
const limiter = rateLimit({ windowMs: 60_000, limit: Number(process.env.REQUESTS_PER_MINUTE || 60), standardHeaders: true, legacyHeaders: false, message: { code: 'busy', error: 'Too many requests. Please wait a minute.' } });

const urlSchema = z.string().trim().url().max(4096);
const analyzeSchema = z.object({ url: urlSchema });
const jobSchema = z.object({ url: urlSchema, option: z.string().regex(/^(original|best|mp3|v\d{3,4})$/) });

const fail = (res: Response, e: unknown) => {
  if (e instanceof z.ZodError) return res.status(400).json({ code: 'invalid', error: 'Please provide a valid video link.' });
  if (e instanceof AppError) return res.status(e.status).json({ code: e.code, error: e.message, detail: e.detail });
  console.error(e);
  return res.status(500).json({ code: 'failed', error: 'Something went wrong. Please try again.' });
};
const view = (job: Job) => {
  const { status, phase, percent, speed, eta, size, filename, error } = job;
  return { status, phase, percent, speed, eta, size, filename, error, position: position(job) };
};

const engine = engineReady(), ffmpeg = ffmpegReady();
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'RX Downloader API', engine, ffmpeg }));

let analyzing = 0;
const pollLimiter = rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false, message: { code: 'busy', error: 'Too many requests.' } });
app.use('/api/jobs/:id', pollLimiter);

app.post('/api/analyze', limiter, async (req, res) => {
  if (analyzing >= Number(process.env.MAX_ANALYZE || 4)) return fail(res, new AppError('busy', 'The server is busy. Try again in a moment.', 429));
  analyzing++;
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  try { res.json(await analyze(analyzeSchema.parse(req.body).url, abort.signal)); } catch (e) { fail(res, e); }
  finally { analyzing--; }
});

app.post('/api/jobs', limiter, async (req, res) => {
  try { const { url, option } = jobSchema.parse(req.body); res.status(202).json({ id: (await createJob(url, option, req.ip || '')).id }); } catch (e) { fail(res, e); }
});

app.get('/api/jobs/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ code: 'expired', error: 'This download expired. Please start again.' });
  job.touched = Date.now();
  res.json(view(job));
});

app.get('/api/jobs/:id/file', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job?.file || job.status !== 'ready') return res.status(404).json({ code: 'expired', error: 'This download expired. Please start again.' });
  // Sent as an attachment with Range support, so the browser saves it to disk and can resume.
  res.download(job.file, job.filename, { dotfiles: 'allow' }, e => { if (e && !res.headersSent) fail(res, e); });
});

app.delete('/api/jobs/:id', async (req, res) => {
  const job = jobs.get(req.params.id);
  if (job) await removeJob(job);
  res.status(204).end();
});

// Production: serve the built website from the same server.
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (existsSync(web)) {
  app.use('/assets', express.static(path.join(web, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(web));
}

// Never show stack traces or file paths to visitors.
app.use((err: { status?: number }, _req: express.Request, res: Response, _next: express.NextFunction) => {
  const status = err.status && err.status < 500 ? err.status : 500;
  res.status(status).json({ code: status < 500 ? 'invalid' : 'failed', error: 'The request could not be processed.' });
});

await clearTemp();
app.listen(PORT, HOST, () => {
  console.log(`RX Downloader running at http://localhost:${PORT}`);
  if (!engine) console.warn('WARNING: yt-dlp is missing. Run "npm run update-engine".');
  if (!ffmpeg) console.warn('WARNING: ffmpeg is missing. Run "npm install" again.');
});
