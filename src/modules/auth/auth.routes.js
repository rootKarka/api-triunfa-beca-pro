// Rutas del módulo auth. Aquí se conectan repository → service → controller
// (inyección de dependencias manual: en tests se puede pasar un repository falso).
import { Router } from 'express';
import { prisma } from '../../infra/prisma.js';
import { authenticate } from '../../shared/middlewares/auth.js';
import { validate } from '../../shared/middlewares/validate.js';
import { loginLimiter, refreshLimiter } from '../../shared/middlewares/rate-limit.js';
import { createAuthRepository } from './auth.repository.js';
import { createAuthService } from './auth.service.js';
import { createAuthController } from './auth.controller.js';
import * as tokens from './token.service.js';
import { changePasswordSchema, loginSchema, refreshSchema } from './auth.schemas.js';

const authService = createAuthService({
  authRepository: createAuthRepository(prisma),
  tokens,
});
const controller = createAuthController(authService);

export const authRouter = Router();

// POST /api/v1/auth/login        { email, password }       → tokens + perfil
authRouter.post('/login', loginLimiter, validate({ body: loginSchema }), controller.login);

// POST /api/v1/auth/refresh      { refreshToken }          → tokens nuevos (rotación)
authRouter.post('/refresh', refreshLimiter, validate({ body: refreshSchema }), controller.refresh);

// POST /api/v1/auth/logout       { refreshToken }          → cierra esta sesión
authRouter.post('/logout', validate({ body: refreshSchema }), controller.logout);

// POST /api/v1/auth/logout-all   (con token)               → cierra todas las sesiones
authRouter.post('/logout-all', authenticate, controller.logoutAll);

// POST /api/v1/auth/change-password  (con token) { currentPassword, newPassword } → tokens nuevos
authRouter.post('/change-password', authenticate, loginLimiter, validate({ body: changePasswordSchema }), controller.changePassword);

// GET  /api/v1/auth/me           (con token)               → perfil del usuario
authRouter.get('/me', authenticate, controller.me);
