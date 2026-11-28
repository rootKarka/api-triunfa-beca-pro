// Instancia compartida del servicio de catálogo.
import { prisma } from '../../infra/prisma.js';
import { createCatalogRepository } from './catalog.repository.js';
import { createCatalogService } from './catalog.service.js';

export const catalogService = createCatalogService({ catalogRepository: createCatalogRepository(prisma) });
