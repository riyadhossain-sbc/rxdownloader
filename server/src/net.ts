import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { isIP, type LookupFunction } from 'node:net';
import { Agent, fetch } from 'undici';

const privateV4 = (ip: string) => {
  const p = ip.split('.').map(Number);
  return p.length !== 4 || p[0] === 10 || p[0] === 127 || p[0] === 0 ||
    (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || (p[0] === 169 && p[1] === 254) ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || p[0] >= 224;
};
// Only global unicast IPv6 (2000::/3) is allowed; this also rejects mapped IPv4 addresses.
const privateV6 = (ip: string) => !/^[23]/.test(ip.toLowerCase()) || ip.startsWith('2002:'); // 6to4 can wrap private IPv4

export class AppError extends Error {
  constructor(public code: string, message: string, public status = 400, public detail?: string) { super(message); }
}

const isPrivate = (r: LookupAddress) => r.family === 4 ? privateV4(r.address) : privateV6(r.address);
export const guardedLookup: LookupFunction = (host, options, callback) => {
  dnsLookup(host, { ...options, all: true }, (err, records) => {
    if (err) return callback(err, '', 4);
    if (!records.length || records.some(isPrivate)) return callback(new Error('Private network address blocked'), '', 4);
    if (options.all) return callback(null, records);
    callback(null, records[0].address, records[0].family);
  });
};
const dispatcher = new Agent({ connect: { lookup: guardedLookup } });

export async function validateUrl(raw: string) {
  const u = new URL(raw);
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw new AppError('invalid', 'Only public HTTP/HTTPS links are supported.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) throw new AppError('invalid', 'Private network URLs are not allowed.');
  const records = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true }).catch(() => []);
  if (!records.length) throw new AppError('invalid', 'This website address could not be found.');
  if (records.some(isPrivate)) throw new AppError('invalid', 'Private or local network addresses are not allowed.');
  return u;
}

export async function safeFetch(raw: string, method: 'HEAD' | 'GET', signal: AbortSignal) {
  let current = raw;
  for (let i = 0; i < 5; i++) {
    await validateUrl(current);
    const res = await fetch(current, { method, dispatcher, redirect: 'manual', signal, headers: { 'User-Agent': 'RXDownloader/2.0' } });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location'); await res.body?.cancel();
      if (!loc) throw new AppError('failed', 'The media host returned an invalid redirect.', 422);
      current = new URL(loc, current).toString(); continue;
    }
    return { res, finalUrl: current };
  }
  throw new AppError('failed', 'Too many redirects.', 422);
}
