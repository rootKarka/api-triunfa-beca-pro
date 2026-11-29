// IP real del visitante.
// Cuando la web (Next.js) llama a la API desde su servidor, la API ve la IP de Vercel, no la del visitante.
// Por eso Next.js reenvía la IP real en "X-Client-IP" junto con "X-BFF-Secret".
// Solo se cree en esa cabecera si el secreto coincide: nadie de afuera puede falsificar su IP.
import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

function sameSecret(received) {
  if (!env.BFF_SECRET || !received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(env.BFF_SECRET);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isTrustedBff(req) {
  return sameSecret(req.get('x-bff-secret'));
}

export function clientIp(req) {
  if (isTrustedBff(req)) {
    const forwarded = req.get('x-client-ip')?.trim();
    if (forwarded && forwarded.length <= 64 && /^[\d.:a-fA-F]+$/.test(forwarded)) return forwarded;
  }
  return req.ip;
}
