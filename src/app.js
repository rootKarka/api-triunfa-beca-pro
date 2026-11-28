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
import { authRouter } from './modules/auth/auth.routes.js';
import { cmsPublicRouter } from './modules/cms/cms.routes.js';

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

  // Módulos de la API, versión 1.
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/public', cmsPublicRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
