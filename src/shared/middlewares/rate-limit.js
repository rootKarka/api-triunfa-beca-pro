// Límites de peticiones para frenar fuerza bruta y abuso de endpoints públicos.
import rateLimit from 'express-rate-limit';
import { clientIp } from '../client-ip.js';

// Todos los límites por IP usan la IP real del visitante (aunque la petición llegue desde la web).
const byClientIp = (req) => clientIp(req);

const tooMany = (message) => ({
  error: { code: 'TOO_MANY_REQUESTS', message },
});

// Login: 10 intentos cada 15 minutos por IP.
export const loginLimiter = rateLimit({
  keyGenerator: byClientIp,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany('Demasiados intentos de inicio de sesión. Espera 15 minutos.'),
});

// Renovación de sesión: 60 cada 15 minutos por IP (contador separado del login).
export const refreshLimiter = rateLimit({
  keyGenerator: byClientIp,
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany('Demasiadas renovaciones de sesión. Espera unos minutos.'),
});

// Formularios públicos (informes, pre-matrícula): 20 envíos por hora por IP.
export const publicFormLimiter = rateLimit({
  keyGenerator: byClientIp,
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany('Demasiados envíos desde esta conexión. Intenta más tarde.'),
});

// Funciones de IA del panel: 30 cada 10 minutos por usuario (protege la cuota gratuita de Gemini).
export const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // Se monta después de authenticate, así que siempre hay usuario.
  keyGenerator: (req) => `user:${req.user?.id ?? 'anon'}`,
  message: tooMany('Usaste muchas veces la IA en poco tiempo. Espera unos minutos.'),
});

// Asistente de la web: 20 mensajes cada 10 minutos por visitante.
export const chatLimiter = rateLimit({
  keyGenerator: byClientIp,
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany('Enviaste muchos mensajes seguidos. Espera unos minutos o escríbenos por WhatsApp.'),
});

// Límite general para toda la API: 300 peticiones cada 5 minutos por IP.
export const globalLimiter = rateLimit({
  keyGenerator: byClientIp,
  windowMs: 5 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany('Demasiadas peticiones. Intenta en unos minutos.'),
});
