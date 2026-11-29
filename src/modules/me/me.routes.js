// Rutas de la app (alumnos y apoderados). Se montan en /api/v1/me con login obligatorio.
//   GET  /students                         → alumno: él mismo · apoderado: sus hijos
//   GET  /students/:studentId/summary      → inicio: matrícula, asistencia, último simulacro, cursos a reforzar
//   GET  /students/:studentId/exams        → historial de simulacros con puntaje por curso
//   GET  /students/:studentId/attendance   → asistencia de los últimos ?days=30 días
//   POST /attendance/qr-token              → (alumno) QR del carnet, válido 30 s
//   GET  /tutor                            → (alumno) conversación previa, cursos a reforzar, mensajes restantes hoy
//   POST /tutor                            → (alumno) { sessionId?, message } → respuesta del tutor IA
import { Router } from 'express';
import { z } from 'zod';
import { authorize } from '../../shared/middlewares/auth.js';
import { validate } from '../../shared/middlewares/validate.js';
import { aiLimiter } from '../../shared/middlewares/rate-limit.js';
import { optional, uuid } from '../../shared/validators.js';
import { prisma } from '../../infra/prisma.js';
import { meService } from './index.js';
import { aiService } from '../ai/index.js';
import { createAttendanceService } from '../attendance/attendance.service.js';

const attendanceService = createAttendanceService({ prisma });

const studentParams = z.object({ studentId: uuid });
const attendanceQuery = z.object({ days: z.coerce.number().int().min(7).max(120).default(30) });
const tutorBody = z.object({
  sessionId: optional(uuid),
  message: z.string().trim().min(1, 'Escribe tu pregunta').max(1000, 'Máximo 1000 caracteres'),
});

export const meRouter = Router();

meRouter.get('/students', async (req, res) => {
  res.json({ data: await meService.listStudents(req.user) });
});

meRouter.get('/students/:studentId/summary', validate({ params: studentParams }), async (req, res) => {
  res.json({ data: await meService.summary(req.user, req.valid.params.studentId) });
});

meRouter.get('/students/:studentId/exams', validate({ params: studentParams }), async (req, res) => {
  res.json({ data: await meService.exams(req.user, req.valid.params.studentId) });
});

meRouter.get(
  '/students/:studentId/attendance',
  validate({ params: studentParams, query: attendanceQuery }),
  async (req, res) => {
    res.json({ data: await meService.attendance(req.user, req.valid.params.studentId, req.valid.query.days) });
  },
);

meRouter.post('/attendance/qr-token', authorize('ALUMNO'), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ data: await attendanceService.qrTokenForUser(req.user) });
});

meRouter.get('/tutor', authorize('ALUMNO'), async (req, res) => {
  res.json({ data: await aiService.tutorState(req.user) });
});

meRouter.post('/tutor', authorize('ALUMNO'), aiLimiter, validate({ body: tutorBody }), async (req, res) => {
  res.json({ data: await aiService.tutorReply(req.user, req.valid.body) });
});
