// Simulacros en el panel. Se monta en /api/v1/admin/exams (ADMIN, ASESOR, DOCENTE).
//   GET    /                          → lista (?levelId=) con participantes, promedio y mejor puntaje
//   GET    /templates                 → cursos sugeridos por nivel
//   POST   /                          → { name, date, levelId, maxScore }
//   GET    /:id                       → detalle: ranking, plantilla de cursos y alumnos sin resultado
//   PATCH  /:id                       → editar (si cambia maxScore se reescalan los puntajes)
//   DELETE /:id                       → eliminar con sus resultados
//   PUT    /:id/results               → { studentId, courses: [{ course, correct, total }] } registra o corrige
//   DELETE /:id/results/:studentId    → quitar un resultado
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../infra/prisma.js';
import { validate } from '../../shared/middlewares/validate.js';
import { optional, uuid } from '../../shared/validators.js';
import { createExamsService } from './exams.service.js';

const service = createExamsService({ prisma });

const examBody = z.object({
  name: z.string().trim().min(3, 'Escribe el nombre del simulacro').max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD)'),
  levelId: uuid,
  maxScore: z.coerce.number().positive().max(2000).default(100),
});
const examPatch = examBody.partial().refine((v) => Object.keys(v).length > 0, 'No se envió ningún cambio');

const resultBody = z
  .object({
    studentId: uuid,
    courses: z
      .array(
        z.object({
          course: z.string().trim().min(2).max(60),
          correct: z.coerce.number().int().min(0),
          total: z.coerce.number().int().min(1).max(100),
        }),
      )
      .min(1, 'Registra al menos un curso')
      .max(20),
  })
  .superRefine((value, ctx) => {
    const seen = new Set();
    value.courses.forEach((c, i) => {
      if (c.correct > c.total) {
        ctx.addIssue({ code: 'custom', path: ['courses', i, 'correct'], message: `En ${c.course} los aciertos superan el total de preguntas` });
      }
      const key = c.course.toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['courses', i, 'course'], message: `El curso ${c.course} está repetido` });
      seen.add(key);
    });
  });

const idParams = z.object({ id: uuid });

export const examsAdminRouter = Router();

examsAdminRouter.get('/', validate({ query: z.object({ levelId: optional(uuid) }) }), async (req, res) => {
  res.json({ data: await service.list(req.valid.query) });
});
examsAdminRouter.get('/templates', (req, res) => res.json({ data: service.templates() }));
examsAdminRouter.post('/', validate({ body: examBody }), async (req, res) => {
  res.status(201).json({ data: await service.create(req.valid.body) });
});
examsAdminRouter.get('/:id', validate({ params: idParams }), async (req, res) => {
  res.json({ data: await service.detail(req.valid.params.id) });
});
examsAdminRouter.patch('/:id', validate({ params: idParams, body: examPatch }), async (req, res) => {
  res.json({ data: await service.update(req.valid.params.id, req.valid.body) });
});
examsAdminRouter.delete('/:id', validate({ params: idParams }), async (req, res) => {
  await service.remove(req.valid.params.id);
  res.status(204).end();
});
examsAdminRouter.put('/:id/results', validate({ params: idParams, body: resultBody }), async (req, res) => {
  res.json({ data: await service.saveResult(req.valid.params.id, req.valid.body) });
});
examsAdminRouter.delete(
  '/:id/results/:studentId',
  validate({ params: z.object({ id: uuid, studentId: uuid }) }),
  async (req, res) => {
    res.json({ data: await service.removeResult(req.valid.params.id, req.valid.params.studentId) });
  },
);
