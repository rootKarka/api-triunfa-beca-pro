// Avisa a Next.js que el contenido cambió, para que regenere la web pública al instante (ISR on-demand).
// Next.js expone POST /api/revalidate, protegido con el mismo REVALIDATE_SECRET.
import { env } from '../config/env.js';
import { logger } from './logger.js';

export async function revalidateWeb(tags = ['content']) {
  if (!env.WEB_REVALIDATE_URL || !env.REVALIDATE_SECRET) {
    // warn (no debug): si falta configurar, debe verse en los logs de Render.
    logger.warn('Revalidación omitida: falta WEB_REVALIDATE_URL o REVALIDATE_SECRET en las variables de entorno');
    return;
  }
  try {
    const response = await fetch(env.WEB_REVALIDATE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': env.REVALIDATE_SECRET },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) logger.warn({ status: response.status, url: env.WEB_REVALIDATE_URL }, 'La web rechazó la revalidación (¿REVALIDATE_SECRET distinto en Render y Vercel?)');
    else logger.info({ tags, url: env.WEB_REVALIDATE_URL }, 'Web pública revalidada');
  } catch (err) {
    // Si la web no responde, el contenido igual se actualiza cuando venza su caché.
    logger.warn({ err }, 'No se pudo revalidar la web');
  }
}
