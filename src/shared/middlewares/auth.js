// authenticate: exige un access token válido en el header Authorization: Bearer <token>
// authorize: exige que el usuario tenga uno de los roles indicados.
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { forbidden, unauthorized } from '../errors.js';

export const JWT_ISSUER = 'triunfa-beca-api';

export function authenticate(req, res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw unauthorized('Falta el token de acceso');
  }

  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
    });
    req.user = { id: payload.sub, role: payload.role, fullName: payload.name };
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      // El cliente (web o iOS) debe llamar a /auth/refresh al recibir este código.
      throw Object.assign(unauthorized('El token de acceso expiró'), { code: 'TOKEN_EXPIRED' });
    }
    throw unauthorized('Token de acceso inválido');
  }
}

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) throw unauthorized();
    if (!allowedRoles.includes(req.user.role)) throw forbidden();
    next();
  };
}
