// Rutas de pre-matrícula. Se montan en app.js:
//   /api/v1/public/pre-enrollments  → formulario "Inicia tu matrícula" (sin login)
//   /api/v1/admin/pre-enrollments   → revisión en el panel (ADMIN y ASESOR)
import { Router } from 'express';
import { prisma } from '../../infra/prisma.js';
import { validate } from '../../shared/middlewares/validate.js';
import { publicFormLimiter } from '../../shared/middlewares/rate-limit.js';
import { catalogService } from '../catalog/index.js';
import { createPreEnrollmentsRepository } from './pre-enrollments.repository.js';
import { createPreEnrollmentsService } from './pre-enrollments.service.js';
import { createPreEnrollmentsController } from './pre-enrollments.controller.js';
import {
  createFromLeadSchema,
  createPreEnrollmentSchema,
  leadIdParams,
  listPreEnrollmentsQuery,
  preEnrollmentIdParams,
  rejectSchema,
} from './pre-enrollments.schemas.js';

const service = createPreEnrollmentsService({
  repository: createPreEnrollmentsRepository(prisma),
  // Ejecuta varios pasos como "todo o nada" con un repositorio ligado a la transacción.
  withTransaction: (work) =>
    prisma.$transaction((tx) => work(createPreEnrollmentsRepository(tx)), { timeout: 15_000 }),
  catalogService,
});
const controller = createPreEnrollmentsController(service);

export const preEnrollmentsPublicRouter = Router();
preEnrollmentsPublicRouter.post(
  '/',
  publicFormLimiter,
  validate({ body: createPreEnrollmentSchema }),
  controller.createPublic,
);

export const preEnrollmentsAdminRouter = Router();
const byId = validate({ params: preEnrollmentIdParams });

preEnrollmentsAdminRouter.get('/', validate({ query: listPreEnrollmentsQuery }), controller.list);
// POST /admin/pre-enrollments/from-lead/:leadId → la asesora completa los datos de una solicitud
preEnrollmentsAdminRouter.post('/from-lead/:leadId', validate({ params: leadIdParams, body: createFromLeadSchema }), controller.createFromLead);
preEnrollmentsAdminRouter.get('/:id', byId, controller.getById);
preEnrollmentsAdminRouter.post('/:id/approve', byId, controller.approve);
preEnrollmentsAdminRouter.post('/:id/reject', validate({ params: preEnrollmentIdParams, body: rejectSchema }), controller.reject);
