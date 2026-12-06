// Punto de entrada: crea la app, abre el puerto y cierra todo de forma ordenada al apagar.
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './infra/logger.js';
import { prisma } from './infra/prisma.js';
import { revalidateWeb } from './infra/web-revalidator.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`🚀 API Academia Newton escuchando en http://localhost:${env.PORT} (${env.NODE_ENV})`);
  // Tras cada despliegue, la forma del contenido puede haber cambiado (ej. el asistente nuevo):
  // se avisa a la web para que no siga mostrando su versión en caché.
  setTimeout(() => revalidateWeb(['content']), 5000);
});

async function shutdown(signal) {
  logger.info(`${signal} recibido. Cerrando servidor...`);
  server.close(async () => {
    await prisma.$disconnect();
    logger.info('Servidor cerrado correctamente.');
    process.exit(0);
  });
  // Si algo se queda colgado, forzar el cierre a los 10 segundos.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Promesa rechazada sin manejar');
});
