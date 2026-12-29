import path from 'node:path';
import { run } from './engine.js';
import { AppError, safeFetch, validateUrl } from './net.js';

export const MAX_BYTES = Number(process.env.MAX_DOWNLOAD_BYTES || 2 * 1024 * 1024 * 1024);

export type Option = { id: string; kind: 'video' | 'audio'; label: string; size: number | null };
export type Media = { source: 'direct' | 'platform'; title: string; site: string; thumbnail: string | null; duration: number | null; url: string; options: Option[]; links?: Link[] };
export type Link = { label: string; url: string };

export const isMediaType = (type: string) => /^(video\/|audio\/)/i.test(type) || type === 'application/octet-stream';

export function directName(raw: string, type: string) {
  let name = 'rx-download';
  try { name = decodeURIComponent(path.posix.basename(new URL(raw).pathname)) || name; } catch {}
  name = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(-120);
  if (!path.extname(name)) name += type.startsWith('audio/') ? '.mp3' : '.mp4';
  return name;
}

async function analyzeDirect(url: string): Promise<Media | null> {
  try {
    const { res, finalUrl } = await safeFetch(url, 'HEAD', AbortSignal.timeout(12_000));
    await res.body?.cancel();
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!res.ok || !isMediaType(type)) return null;
    const size = Number(res.headers.get('content-length')) || null;
    if (size && size > MAX_BYTES) throw new AppError('tooLarge', 'This file exceeds the per-file size limit.', 413);
    const kind = type.startsWith('audio/') ? 'audio' : 'video';
    const title = directName(finalUrl, type);
    return { source: 'direct', title, site: new URL(finalUrl).hostname, thumbnail: null, duration: null, url, options: [{ id: 'original', kind, label: 'Original', size }] };
  } catch (e) {
    if (e instanceof AppError && e.code !== 'failed') throw e;
    return null;
  }
}

type Format = { url?: string; protocol?: string; format_id?: string; height?: number; width?: number; vcodec?: string; acodec?: string; filesize?: number; filesize_approx?: number };

export function toOptions(info: { formats?: Format[] } & Format): Option[] {
  const formats = info.formats?.length ? info.formats : [info];
  const size = (f?: Format) => f?.filesize || f?.filesize_approx || null;
  const videos = formats.filter(f => f.vcodec !== 'none' && f.height);
  const audioSize = Math.max(0, ...formats.filter(f => f.vcodec === 'none').map(f => size(f) || 0));
  // The short side is what people call "1080p", including for vertical videos.
  const quality = (f: Format) => Math.min(f.height!, f.width || f.height!);
  const heights = [...new Set(videos.map(quality))].sort((a, b) => b - a).slice(0, 6);
  const options: Option[] = heights.map(h => {
    const best = Math.max(0, ...videos.filter(f => quality(f) === h).map(f => size(f) || 0));
    return { id: `v${h}`, kind: 'video', label: `${h}p`, size: best ? best + audioSize : null };
  });
  if (!options.length && formats.some(f => f.vcodec !== 'none')) options.push({ id: 'best', kind: 'video', label: 'Best', size: null });
  if (formats.some(f => f.acodec !== 'none')) options.push({ id: 'mp3', kind: 'audio', label: 'MP3', size: null });
  return options;
}

// Single files with picture and sound that the browser can fetch from the source itself.
// YouTube ties its links to the server's address and TikTok needs cookies, so both are left out.
export function directLinks(info: { formats?: Format[]; extractor_key?: string } & Format): Link[] {
  if (/youtube|tiktok/i.test(info.extractor_key || '')) return [];
  const links = new Map<string, string>();
  for (const f of info.formats?.length ? info.formats : [info]) {
    if (!f.url?.startsWith('https://') || f.protocol !== 'https' || f.vcodec === 'none' || f.acodec === 'none') continue;
    const short = f.height ? Math.min(f.height, f.width || f.height) : 0;
    links.set(short ? `${short}p` : (f.format_id || 'video').toUpperCase().slice(0, 12), f.url);
  }
  // yt-dlp lists formats from worst to best.
  return [...links].reverse().slice(0, 4).map(([label, url]) => ({ label, url }));
}

// The same link asked again within 10 minutes is answered instantly.
const cache = new Map<string, { at: number; media: Media }>();
// These are never direct files, so do not spend time checking.
const platforms = /(^|\.)(youtube\.com|youtu\.be|facebook\.com|fb\.watch|instagram\.com|tiktok\.com|vimeo\.com|x\.com|twitter\.com|dailymotion\.com|soundcloud\.com)$/i;

export async function analyze(url: string, signal?: AbortSignal): Promise<Media> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.media;
  const media = await inspect(url, signal);
  cache.set(url, { at: Date.now(), media });
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return media;
}

async function inspect(url: string, signal?: AbortSignal): Promise<Media> {
  const parsed = await validateUrl(url);
  const direct = platforms.test(parsed.hostname) ? null : await analyzeDirect(url);
  if (direct) return direct;
  const info = JSON.parse(await run(['-J', '--', url], { timeoutMs: Number(process.env.ANALYZE_TIMEOUT_MS || 150_000), signal }));
  if (info._type === 'playlist') throw new AppError('playlist', 'Playlists are not supported. Paste a single video link.', 415);
  if (info.is_live) throw new AppError('live', 'Live streams cannot be downloaded until they end.', 422);
  const options = toOptions(info);
  if (!options.length) throw new AppError('unsupported', 'No downloadable video or audio was found.', 415);
  const thumbnail = typeof info.thumbnail === 'string' && info.thumbnail.startsWith('https://') ? info.thumbnail : null;
  return { source: 'platform', title: String(info.title || 'video'), site: String(info.extractor_key || ''), thumbnail, duration: Number(info.duration) || null, url, options, links: directLinks(info) };
}
