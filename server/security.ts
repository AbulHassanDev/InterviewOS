import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import path from 'path';
import fs from 'fs';

const GOOGLE_SECURETOKEN_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export const BOOTSTRAP_ADMIN_EMAIL = 'j3446885@gmail.com';

function resolveFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (raw.projectId) return raw.projectId;
    }
  } catch {
    // ignore and fall through
  }
  return '';
}

export const FIREBASE_PROJECT_ID = resolveFirebaseProjectId();

export interface VerifiedIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

interface GoogleJwk extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

let jwkCache: { keys: Map<string, crypto.KeyObject>; expiresAt: number } = {
  keys: new Map(),
  expiresAt: 0,
};

async function getGooglePublicKey(kid: string): Promise<crypto.KeyObject | null> {
  const now = Date.now();
  if (now < jwkCache.expiresAt && jwkCache.keys.has(kid)) {
    return jwkCache.keys.get(kid) ?? null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(GOOGLE_SECURETOKEN_JWK_URL, { signal: controller.signal });
    if (!res.ok) return jwkCache.keys.get(kid) ?? null;

    const body = (await res.json()) as { keys?: GoogleJwk[] };
    const nextMap = new Map<string, crypto.KeyObject>();
    for (const jwk of body.keys ?? []) {
      if (jwk.kid && jwk.kty === 'RSA') {
        try {
          const keyObj = crypto.createPublicKey({ key: jwk, format: 'jwk' });
          nextMap.set(jwk.kid, keyObj);
        } catch {
          // skip malformed JWK entry
        }
      }
    }

    const cc = res.headers.get('cache-control') || '';
    const maxAgeMatch = cc.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(21600, Number(maxAgeMatch[1]))) : 3600;
    jwkCache = { keys: nextMap, expiresAt: now + maxAgeSec * 1000 };
    return nextMap.get(kid) ?? null;
  } finally {
    clearTimeout(timer);
  }
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

export async function verifyFirebaseIdToken(rawToken: string): Promise<VerifiedIdentity | null> {
  const token = rawToken.trim();
  if (!token || !FIREBASE_PROJECT_ID) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  try {
    header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const keyObj = await getGooglePublicKey(header.kid);
  if (!keyObj) return null;

  const signingInput = `${parts[0]}.${parts[1]}`;
  const signature = base64UrlDecode(parts[2]);
  const verified = crypto.verify('RSA-SHA256', Buffer.from(signingInput, 'utf8'), keyObj, signature);
  if (!verified) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (payload.iss !== expectedIssuer) return null;
  if (payload.aud !== FIREBASE_PROJECT_ID) return null;
  if (typeof payload.sub !== 'string' || payload.sub.length < 1 || payload.sub.length > 128) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) return null;
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 60) return null;
  if (payload.email_verified !== true || typeof payload.email !== 'string' || !payload.email) return null;

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: true,
    name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim().slice(0, 120) : payload.email,
  };
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  return match ? match[1] : null;
}

// =========================================================================
// Prompt Injection & Delimiter Isolation Helpers
// =========================================================================

export function stripControlChars(input: string, preserveNewlines = true): string {
  // Remove NUL and non-printable ASCII control characters
  return preserveNewlines
    ? input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    : input.replace(/[\x00-\x1F\x7F]/g, ' ');
}

export function sanitizePromptField(input: string | undefined, maxLen: number): string {
  if (!input) return '';
  return stripControlChars(input, false)
    .replace(/\s+/g, ' ')
    .replace(/[<>{}\[\]]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function wrapUntrustedBlock(label: string, content: string | undefined, maxLen: number): string {
  const safeLabel = label.replace(/[^a-zA-Z0-9_]/g, '_').toUpperCase();
  const nonce = crypto.randomBytes(5).toString('hex');
  const openTag = `<UNTRUSTED_${safeLabel}_${nonce}>`;
  const closeTag = `</UNTRUSTED_${safeLabel}_${nonce}>`;
  const cleaned = stripControlChars((content || '').trim().slice(0, maxLen), true)
    .replace(/<<<+/g, '[')
    .replace(/>>>+/g, ']')
    .replace(/<\/?UNTRUSTED_[A-Z0-9_]+>/gi, '[REDACTED_TAG]');
  return `${openTag}\n${cleaned || '(none provided)'}\n${closeTag}`;
}

// =========================================================================
// Hardened SSRF Validation & Byte-Capped Fetch
// =========================================================================

function isPrivateIpv4Tuple(a: number, b: number, c: number, d: number): boolean {
  if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  if (a === 0) return true; // "this" network
  if (a === 10) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const trimmed = ip.trim().replace(/^\[|\]$/g, '');
  const version = net.isIP(trimmed);

  if (version === 4) {
    const parts = trimmed.split('.').map(Number);
    return isPrivateIpv4Tuple(parts[0], parts[1], parts[2], parts[3]);
  }

  if (version === 6) {
    const lower = trimmed.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    // IPv4-mapped IPv6 dotted form: ::ffff:127.0.0.1
    const mappedDotted = lower.match(/^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (mappedDotted) {
      return isPrivateIpv4Tuple(
        Number(mappedDotted[1]),
        Number(mappedDotted[2]),
        Number(mappedDotted[3]),
        Number(mappedDotted[4])
      );
    }
    // IPv4-mapped IPv6 hex form: ::ffff:7f00:1
    const mappedHex = lower.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      const lo = parseInt(mappedHex[2], 16);
      return isPrivateIpv4Tuple((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff);
    }
    // NAT64 well-known prefix 64:ff9b::/96
    if (lower.startsWith('64:ff9b:')) return true;
    // Unique local (fc00::/7)
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    // Link-local (fe80::/10 => fe8*, fe9*, fea*, feb*)
    if (/^fe[89ab]/.test(lower)) return true;
    // Multicast (ff00::/8)
    if (lower.startsWith('ff')) return true;
    return false;
  }

  return true;
}

export async function validatePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not permitted.');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Only standard HTTP/HTTPS ports are permitted.');
  }
  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal' ||
    hostname === 'metadata'
  ) {
    throw new Error('Internal or local hosts are not permitted.');
  }
  // Reject non-canonical decimal/hex/octal IPv4 literals
  if (/^0x[0-9a-f]+$/i.test(hostname) || /^\d+$/.test(hostname)) {
    throw new Error('Non-standard IP address formats are not permitted.');
  }
  const bareHost = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(bareHost)) {
    if (isPrivateOrReservedIp(bareHost)) {
      throw new Error('Private or reserved IP addresses are not permitted.');
    }
    return parsed;
  }
  const lookupResults = await dns.lookup(hostname, { all: true });
  if (!lookupResults.length) {
    throw new Error('Could not resolve host.');
  }
  for (const rec of lookupResults) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Resolved host points to a restricted network address.');
    }
  }
  return parsed;
}

export async function readResponseTextCapped(response: Response, maxBytes: number): Promise<string> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes * 4) {
      throw new Error('Remote document exceeds allowed size limit.');
    }
  }

  if (!response.body) {
    const fallback = await response.text();
    return fallback.slice(0, maxBytes);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          chunks.push(value.subarray(0, Math.max(0, maxBytes - (total - value.byteLength))));
          await reader.cancel().catch(() => undefined);
          break;
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

// =========================================================================
// Upload & Webhook Security Helpers
// =========================================================================

export function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName || 'resume');
  return stripControlChars(base, false).replace(/[^a-zA-Z0-9._\- ]/g, '_').trim().slice(0, 180) || 'resume';
}

export function hasValidImageSignature(
  buffer: Buffer,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/png') {
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return buffer.subarray(0, 8).equals(sig);
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function verifyWebhookHmac(params: {
  rawBody: string;
  timestampHeader: string | undefined;
  signatureHeader: string | undefined;
  secret: string;
  maxAgeSeconds?: number;
}): { ok: true } | { ok: false; reason: string } {
  const { rawBody, timestampHeader, signatureHeader, secret, maxAgeSeconds = 300 } = params;
  if (!secret || secret.length < 16) {
    return { ok: false, reason: 'Webhook secret is not configured.' };
  }
  if (!timestampHeader || !signatureHeader) {
    return { ok: false, reason: 'Missing webhook signature headers.' };
  }
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || ts <= 0) {
    return { ok: false, reason: 'Invalid webhook timestamp.' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > maxAgeSeconds) {
    return { ok: false, reason: 'Webhook timestamp outside allowed replay window.' };
  }

  const provided = signatureHeader.replace(/^sha256=/i, '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(provided)) {
    return { ok: false, reason: 'Malformed webhook signature digest.' };
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestampHeader}.${rawBody}`, 'utf8')
    .digest('hex');

  const a = Buffer.from(provided, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'Invalid webhook signature.' };
  }
  return { ok: true };
}

export function isAllowedWsOrigin(origin: string | undefined, hostHeader: string | undefined): boolean {
  if (!origin) return process.env.NODE_ENV !== 'production';
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }
  if (hostHeader && parsedOrigin.host.toLowerCase() === hostHeader.toLowerCase()) {
    return true;
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      if (new URL(appUrl).origin === parsedOrigin.origin) return true;
    } catch {
      // ignore invalid APP_URL
    }
  }
  if (process.env.NODE_ENV !== 'production') {
    const host = parsedOrigin.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return true;
  }
  return false;
}
