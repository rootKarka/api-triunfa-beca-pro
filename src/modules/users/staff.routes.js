// Cuentas del personal. Se monta en /api/v1/admin/staff (solo ADMIN).
//   GET   /                         → ?role=ASESOR|DOCENTE|ADMIN&status=ACTIVO|INACTIVO
//   POST  /                         → { fullName, email, role }  → { user, temporaryPassword } (se muestra una vez)
//   PATCH /:id                      → { fullName?, role?, isActive? }
//   POST  /:id/reset-password       → { temporaryPassword }
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../infra/prisma.js';
import { validate } from '../../shared/middlewares/validate.js';
import { email, optional, personName, uuid } from '../../shared/validators.js';
import { createStaffService, MANAGED_ROLES } from './staff.service.js';

const service = createStaffService({ prisma });

export const staffSchemas = {
  list: z.object({
    role: optional(z.enum(['ADMIN', ...MANAGED_ROLES])),
    status: optional(z.enum(['ACTIVO', 'INACTIVO'])),
  }),
  create: z.object({
    fullName: personName,
    email,
    role: z.enum(MANAGED_ROLES, { message: 'Elige asesora o docente' }),
  }),
  update: z
    .object({
      fullName: personName.optional(),
      role: z.enum(MANAGED_ROLES, { message: 'Elige asesora o docente' }).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, 'No se envió ningún cambio'),
};
const idParams = z.object({ id: uuid });

export const staffRouter = Router();

staffRouter.get('/', validate({ query: staffSchemas.list }), async (req, res) => {
  res.json({ data: await service.list(req.valid.query) });
});

staffRouter.post('/', validate({ body: staffSchemas.create }), async (req, res) => {
  const result = await service.create(req.valid.body);
  res.status(201).json({ data: { ...result, message: 'Cuenta creada. Entrega esta contraseña temporal: no se volverá a mostrar.' } });
});

staffRouter.patch('/:id', validate({ params: idParams, body: staffSchemas.update }), async (req, res) => {
  res.json({ data: await service.update(req.valid.params.id, req.valid.body, req.user) });
});

staffRouter.post('/:id/reset-password', validate({ params: idParams }), async (req, res) => {
  const result = await service.resetPassword(req.valid.params.id, req.user);
  res.json({ data: { ...result, message: 'Contraseña restablecida y sesiones cerradas. Entrega la nueva contraseña temporal.' } });
});
