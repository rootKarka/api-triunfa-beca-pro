// Registro de asistencia por el personal.
//
// Se monta en /api/v1/attendance (DOCENTE o ADMIN), lo usa la app iOS:
//   POST /scan    { token }      → valida el QR del alumno y registra la asistencia de hoy (detecta tardanza)
//   POST /manual  { studentId }  → plan B sin cámara
//
// Y en /api/v1/admin/attendance (ADMIN, ASESOR, DOCENTE), lo usa el módulo Asistencia del panel:
//   GET  /roll  ?date=&levelId=&gradeId=&shiftId=&q=   → lista del grupo con el estado de cada alumno
//   PUT  /roll  { date, changes: [{ studentId, status: PRESENTE|TARDANZA|AUSENTE }] }  (solo DOCENTE y ADMIN)
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../shared/middlewares/validate.js';
import { authorize } from '../../shared/middlewares/auth.js';
import { optional, uuid } from '../../shared/validators.js';
import { prisma } from '../../infra/prisma.js';
import { createAttendanceService } from './attendance.service.js';

const attendanceService = createAttendanceService({ prisma });

export const attendanceRouter = Router();

attendanceRouter.post('/scan', validate({ body: z.object({ token: z.string().trim().min(10).max(200) }) }), async (req, res) => {
  res.json({ data: await attendanceService.scan(req.valid.body.token, req.user) });
});

attendanceRouter.post('/manual', validate({ body: z.object({ studentId: uuid }) }), async (req, res) => {
  res.json({ data: await attendanceService.markManually(req.valid.body.studentId, req.user) });
});

// ── Lista de asistencia (panel) ──
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (AAAA-MM-DD)')
  .refine((value) => !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()), 'Fecha inválida');

const rollQuery = z.object({
  date: optional(day),
  levelId: optional(uuid),
  gradeId: optional(uuid),
  shiftId: optional(uuid),
  q: optional(z.string().trim().max(80)),
});

const saveRollBody = z.object({
  date: day,
  changes: z
    .array(z.object({ studentId: uuid, status: z.enum(['PRESENTE', 'TARDANZA', 'AUSENTE']) }))
    .min(1, 'No hay cambios para guardar')
    .max(500, 'Demasiados cambios a la vez')
    .refine((list) => new Set(list.map((c) => c.studentId)).size === list.length, 'Hay alumnos repetidos'),
});

export const attendanceAdminRouter = Router();

attendanceAdminRouter.get('/roll', validate({ query: rollQuery }), async (req, res) => {
  res.json({ data: await attendanceService.roll(req.valid.query, req.user) });
});

attendanceAdminRouter.put('/roll', authorize('DOCENTE', 'ADMIN'), validate({ body: saveRollBody }), async (req, res) => {
  res.json({ data: await attendanceService.saveRoll(req.valid.body, req.user) });
});
