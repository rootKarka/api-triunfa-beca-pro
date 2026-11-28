// Instancia compartida del servicio de contenido (la usan las rutas públicas y el módulo de IA).
import { prisma } from '../../infra/prisma.js';
import { createCmsRepository } from './cms.repository.js';
import { createCmsService } from './cms.service.js';

export const cmsService = createCmsService({ cmsRepository: createCmsRepository(prisma) });
