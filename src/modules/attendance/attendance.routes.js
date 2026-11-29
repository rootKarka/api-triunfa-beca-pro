// Registro de asistencia por el personal. Se monta en /api/v1/attendance (DOCENTE o ADMIN).
//   POST /scan    { token }      → valida el QR del alumno y registra la asistencia de hoy
//   POST /manual  { studentId }  → plan B sin cámara
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../shared/middlewares/validate.js';
import { uuid } from '../../shared/validators.js';
import { prisma } from '../../infra/prisma.js';
import { createAttendanceService } from './attendance.service.js';

const attendanceService = createAttendanceService({ prisma });

export const attendanceRouter = Router();

attendanceRouter.post('/scan', validate({ body: z.object({ token: z.string().trim().min(10).max(200) }) }), async (req, res) => {
  res.json({ data: await attendanceService.scan(req.valid.body.token) });
});

attendanceRouter.post('/manual', validate({ body: z.object({ studentId: uuid }) }), async (req, res) => {
  res.json({ data: await attendanceService.markManually(req.valid.body.studentId) });
});
