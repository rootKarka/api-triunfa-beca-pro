// Composition root: aquí se arma la aplicación Express con sus middlewares y módulos.
// No inicia el servidor (eso lo hace server.js), así se puede usar en tests.
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import pinoHttp from 'pino-http';

import { env } from './config/env.js';
import { logger } from './infra/logger.js';
import { prisma } from './infra/prisma.js';
import { globalLimiter } from './shared/middlewares/rate-limit.js';
import { errorHandler, notFoundHandler } from './shared/middlewares/error-handler.js';
import { authenticate, authorize } from './shared/middlewares/auth.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { cmsPublicRouter } from './modules/cms/cms.routes.js';
import { cmsAdminRouter } from './modules/cms/cms.admin.routes.js';
import { registerCmsSubscribers } from './modules/cms/index.js';
import { leadsAdminRouter, leadsPublicRouter } from './modules/leads/leads.routes.js';
import {
  preEnrollmentsAdminRouter,
  preEnrollmentsPublicRouter,
} from './modules/pre-enrollments/pre-enrollments.routes.js';
import { usersAdminRouter } from './modules/users/users.routes.js';
import { chatPublicRouter } from './modules/chat/chat.routes.js';
import { meRouter } from './modules/me/me.routes.js';
import { attendanceAdminRouter, attendanceRouter } from './modules/attendance/attendance.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { studentsAdminRouter } from './modules/students/students.routes.js';
import { examsAdminRouter } from './modules/exams/exams.routes.js';
import { staffRouter } from './modules/users/staff.routes.js';
import { registerAiSubscribers } from './modules/ai/index.js';

export function createApp() {
  const app = express();

  // Render, Railway y similares ponen un proxy delante: necesario para leer la IP real.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Logs de cada petición, con un id único que también se devuelve al cliente.
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = req.headers['x-request-id'] ?? randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );

  // Cabeceras de seguridad HTTP.
  app.use(helmet());

  // CORS: solo los orígenes de la lista. Las peticiones sin Origin (app iOS, Postman) pasan.
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
      maxAge: 600,
    }),
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(globalLimiter);

  // Salud: Render lo usa para saber si la API está viva. También verifica la base de datos.
  app.get('/health', async (req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // ── Módulos de la API, versión 1 ──
  app.use('/api/v1/auth', authRouter);

  // Público (web sin login)
  app.use('/api/v1/public', cmsPublicRouter);
  app.use('/api/v1/public/leads', leadsPublicRouter);
  app.use('/api/v1/public/pre-enrollments', preEnrollmentsPublicRouter);
  app.use('/api/v1/public/chat', chatPublicRouter);

  // Panel administrativo: requiere token y rol de personal.
  const staff = [authenticate, authorize('ADMIN', 'ASESOR')];
  app.use('/api/v1/admin/leads', ...staff, leadsAdminRouter);
  app.use('/api/v1/admin/pre-enrollments', ...staff, preEnrollmentsAdminRouter);
  app.use('/api/v1/admin/users', ...staff, usersAdminRouter);
  app.use('/api/v1/admin/dashboard', ...staff, dashboardRouter);
  // Alumnos y simulacros: también el docente (registra resultados).
  const academic = [authenticate, authorize('ADMIN', 'ASESOR', 'DOCENTE')];
  app.use('/api/v1/admin/students', ...academic, studentsAdminRouter);
  app.use('/api/v1/admin/exams', ...academic, examsAdminRouter);
  // Lista de asistencia: el asesor la ve; marcan solo docente y admin (lo controla la ruta PUT).
  app.use('/api/v1/admin/attendance', ...academic, attendanceAdminRouter);
  app.use('/api/v1/admin/cms', authenticate, authorize('ADMIN'), cmsAdminRouter);
  app.use('/api/v1/admin/staff', authenticate, authorize('ADMIN'), staffRouter);

  // App iOS: alumnos y apoderados (cada uno solo ve lo suyo) y registro de asistencia por el personal.
  app.use('/api/v1/me', authenticate, authorize('ALUMNO', 'APODERADO'), meRouter);
  app.use('/api/v1/attendance', authenticate, authorize('DOCENTE', 'ADMIN'), attendanceRouter);

  // Suscriptores de eventos: la IA clasifica cada lead nuevo; la web se regenera al cambiar el contenido.
  registerAiSubscribers();
  registerCmsSubscribers();

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
