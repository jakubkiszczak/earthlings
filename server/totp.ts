// Kody z aplikacji uwierzytelniającej (TOTP, RFC 6238: HMAC-SHA1, 6 cyfr, co 30 s) – drugi składnik logowania do panelu.
import { createHmac, randomBytes } from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32(buf: Buffer): string {
  let bits = 0, v = 0, out = '';
  for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(v << (5 - bits)) & 31];
  return out;
}
export function unbase32(s: string): Buffer {
  let bits = 0, v = 0;
  const out: number[] = [];
  for (const ch of s.replace(/[\s=]/g, '').toUpperCase()) {
    const i = B32.indexOf(ch);
    if (i < 0) continue;
    v = (v << 5) | i; bits += 5;
    if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

/** nowy sekret (160 bitów) w base32 */
export const newSecret = () => base32(randomBytes(20));

/** kod dla chwili t (ms) */
export function totp(secret: string, t = Date.now()): string {
  const n = Math.floor(t / 30_000), msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(n));
  const h = createHmac('sha1', unbase32(secret)).update(msg).digest(), o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, '0');
}

/** sprawdzenie kodu: bieżące okno i po jednym obok (przesunięty zegar telefonu) */
export function checkTotp(secret: string, code: unknown, t = Date.now()): boolean {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) return false;
  return [-1, 0, 1].some((d) => totp(secret, t + d * 30_000) === code.trim());
}

/** adres do zeskanowania w aplikacji (Google Authenticator, Aegis, 1Password…) */
export const otpUrl = (login: string, secret: string) => `otpauth://totp/Glastemia%20panel:${encodeURIComponent(login)}?secret=${secret}&issuer=Glastemia%20panel`;
