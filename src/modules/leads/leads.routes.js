// Rutas de solicitudes de información. Se montan en app.js:
//   /api/v1/public/leads  → formulario de la web (sin login)
//   /api/v1/admin/leads   → CRM del panel (ADMIN y ASESOR)
import { Router } from 'express';
import { prisma } from '../../infra/prisma.js';
import { validate } from '../../shared/middlewares/validate.js';
import { aiLimiter, publicFormLimiter } from '../../shared/middlewares/rate-limit.js';
import { catalogService } from '../catalog/index.js';
import { usersRepository } from '../users/users.routes.js';
import { aiService } from '../ai/index.js';
import { createLeadsRepository } from './leads.repository.js';
import { createLeadsService } from './leads.service.js';
import { createLeadsController } from './leads.controller.js';
import {
  activitySchema,
  assignSchema,
  changeStatusSchema,
  createLeadAdminSchema,
  createLeadSchema,
  leadIdParams,
  listLeadsQuery,
} from './leads.schemas.js';

export const leadsService = createLeadsService({
  leadsRepository: createLeadsRepository(prisma),
  usersRepository,
  catalogService,
});
const controller = createLeadsController({ leadsService, aiService });

// ── Público ──
export const leadsPublicRouter = Router();

// POST /api/v1/public/leads   Header opcional: Idempotency-Key
leadsPublicRouter.post('/', publicFormLimiter, validate({ body: createLeadSchema }), controller.createPublic);

// ── Panel (la autenticación y los roles se aplican al montar el router) ──
export const leadsAdminRouter = Router();
const byId = validate({ params: leadIdParams });

leadsAdminRouter.get('/', validate({ query: listLeadsQuery }), controller.list);
leadsAdminRouter.post('/', validate({ body: createLeadAdminSchema }), controller.createAdmin);
leadsAdminRouter.get('/:id', byId, controller.getById);
leadsAdminRouter.patch('/:id/status', validate({ params: leadIdParams, body: changeStatusSchema }), controller.changeStatus);
leadsAdminRouter.patch('/:id/assign', validate({ params: leadIdParams, body: assignSchema }), controller.assign);
leadsAdminRouter.post('/:id/activities', validate({ params: leadIdParams, body: activitySchema }), controller.addActivity);
leadsAdminRouter.post('/:id/ai/classify', aiLimiter, byId, controller.classifyWithAi);
leadsAdminRouter.post('/:id/ai/whatsapp-draft', aiLimiter, byId, controller.whatsappDraft);
