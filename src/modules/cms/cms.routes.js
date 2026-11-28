// Rutas públicas de contenido (sin login). Las rutas de edición del CMS (admin)
// se agregan en este mismo módulo cuando construyamos el panel.
import { Router } from 'express';
import { cmsService } from './index.js';
import { createCmsController } from './cms.controller.js';

const controller = createCmsController(cmsService);

export const cmsPublicRouter = Router();

// GET /api/v1/public/content → niveles, servicios, turnos, talleres, ingresantes, FAQ y datos de contacto
cmsPublicRouter.get('/content', controller.getPublicContent);
