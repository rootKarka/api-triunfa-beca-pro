// Rutas públicas de contenido (sin login). Las rutas de edición del CMS (admin)
// se agregan en este mismo módulo cuando construyamos el panel.
import { Router } from 'express';
import { prisma } from '../../infra/prisma.js';
import { createCmsRepository } from './cms.repository.js';
import { createCmsService } from './cms.service.js';
import { createCmsController } from './cms.controller.js';

const cmsService = createCmsService({ cmsRepository: createCmsRepository(prisma) });
const controller = createCmsController(cmsService);

export const cmsPublicRouter = Router();

// GET /api/v1/public/content → niveles, servicios, turnos, talleres, ingresantes, FAQ y datos de contacto
cmsPublicRouter.get('/content', controller.getPublicContent);
