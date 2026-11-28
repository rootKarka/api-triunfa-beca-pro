// Instancia compartida del servicio de contenido (la usan las rutas públicas, el panel y la IA)
// y su suscriptor: cuando cambia el contenido, se avisa a Next.js para regenerar la web.
import { prisma } from '../../infra/prisma.js';
import { revalidateWeb } from '../../infra/web-revalidator.js';
import { DomainEvents, subscribe } from '../../shared/events.js';
import { createCmsRepository } from './cms.repository.js';
import { createCmsService } from './cms.service.js';

export const cmsService = createCmsService({ cmsRepository: createCmsRepository(prisma) });

export function registerCmsSubscribers() {
  // Agrupa varios cambios seguidos (ej. reordenar 5 talleres) en un solo aviso a la web.
  let timer = null;
  subscribe(DomainEvents.CONTENT_CHANGED, () => {
    clearTimeout(timer);
    timer = setTimeout(() => revalidateWeb(['content']), 1500);
  });
}
