// Token del carnet QR del alumno.
// - Dura 30 segundos: la app pide uno nuevo antes de que venza, así el QR "rota".
// - Va firmado con HMAC-SHA256: no se puede fabricar ni modificar sin el secreto del servidor.
// - Una captura de pantalla enviada a un amigo deja de servir en segundos.
// Formato: <studentId>.<expira en segundos epoch>.<firma>
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';

export const QR_TTL_SECONDS = 30;
const GRACE_SECONDS = 5; // tolerancia por relojes desfasados entre el celular y el servidor

// Clave propia para el QR, derivada del secreto del servidor (no se reutiliza la del JWT tal cual).
const key = createHmac('sha256', env.JWT_ACCESS_SECRET).update('triunfa-beca:qr-asistencia').digest();

const sign = (payload) => createHmac('sha256', key).update(payload).digest('base64url').slice(0, 32);

export function createQrToken(studentId, now = Date.now()) {
  const expiresAt = Math.floor(now / 1000) + QR_TTL_SECONDS;
  const payload = `${studentId}.${expiresAt}`;
  return { token: `${payload}.${sign(payload)}`, expiresAt: new Date(expiresAt * 1000).toISOString(), ttlSeconds: QR_TTL_SECONDS };
}

// Devuelve { studentId } si el token es auténtico y vigente; si no, { error }.
export function verifyQrToken(token, now = Date.now()) {
  const parts = typeof token === 'string' ? token.trim().split('.') : [];
  if (parts.length !== 3) return { error: 'Código QR inválido' };
  const [studentId, exp, signature] = parts;

  const expected = Buffer.from(sign(`${studentId}.${exp}`));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { error: 'Código QR inválido' };
  }
  if (Math.floor(now / 1000) > Number(exp) + GRACE_SECONDS) {
    return { error: 'El código QR venció. Pide al alumno que lo actualice.' };
  }
  return { studentId };
}
