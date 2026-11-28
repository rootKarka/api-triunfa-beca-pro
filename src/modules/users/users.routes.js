// GET /api/v1/admin/users?role=ASESOR → personal activo (para el selector "Asignar a" del CRM).
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../infra/prisma.js';
import { validate } from '../../shared/middlewares/validate.js';
import { optional } from '../../shared/validators.js';
import { createUsersRepository, STAFF_ROLES } from './users.repository.js';

export const usersRepository = createUsersRepository(prisma);

const listQuery = z.object({ role: optional(z.enum(STAFF_ROLES)) });

export const usersAdminRouter = Router();

usersAdminRouter.get('/', validate({ query: listQuery }), async (req, res) => {
  const users = await usersRepository.listStaff(req.valid.query);
  res.json({ data: users });
});
