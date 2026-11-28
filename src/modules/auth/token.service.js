// Creación de tokens.
// - Access token: JWT firmado, vida corta (15 min). Viaja en cada petición.
// - Refresh token: cadena aleatoria opaca, vida larga (30 días). En la base de datos
//   solo se guarda su hash SHA-256, así que un robo de la base no expone sesiones.
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
import { JWT_ISSUER } from '../../shared/middlewares/auth.js';

export function signAccessToken(user) {
  return jwt.sign({ role: user.role, name: user.fullName }, env.JWT_ACCESS_SECRET, {
    subject: user.id,
    issuer: JWT_ISSUER,
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
}

export function generateRefreshToken() {
  const token = randomBytes(48).toString('base64url');
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  return { token, tokenHash: hashToken(token), expiresAt };
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}
