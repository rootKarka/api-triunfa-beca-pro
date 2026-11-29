// Alumnos en el panel. Se monta en /api/v1/admin/students (ADMIN, ASESOR, DOCENTE).
//   GET /      → ?q=&levelId=&shiftId=&status=&page=&limit=  (con asistencia de 30 días y último simulacro)
//   GET /:id   → ficha: matrícula, apoderados, acceso a la app, asistencia, simulacros y cursos a reforzar
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../infra/prisma.js';
import { validate } from '../../shared/middlewares/validate.js';
import { optional, uuid } from '../../shared/validators.js';
import { paginationQuery } from '../../shared/pagination.js';
import { meService } from '../me/index.js';
import { createStudentsService } from './students.service.js';

const service = createStudentsService({ prisma, meService });

const listQuery = paginationQuery.extend({
  q: optional(z.string().trim().max(80)),
  levelId: optional(uuid),
  shiftId: optional(uuid),
  status: optional(z.enum(['ACTIVA', 'RETIRADA', 'FINALIZADA'])),
});

export const studentsAdminRouter = Router();

studentsAdminRouter.get('/', validate({ query: listQuery }), async (req, res) => {
  const { items, meta } = await service.list(req.valid.query);
  res.json({ data: items, meta });
});

studentsAdminRouter.get('/:id', validate({ params: z.object({ id: uuid }) }), async (req, res) => {
  res.json({ data: await service.detail(req.valid.params.id) });
});
