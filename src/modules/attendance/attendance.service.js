// Asistencia: el alumno muestra su QR y el docente lo escanea (o lo marca a mano).
import { badRequest, forbidden, notFound } from '../../shared/errors.js';
import { dateOnly, todayInPeru } from '../../shared/dates.js';
import { createQrToken, verifyQrToken } from './qr-token.js';

export function createAttendanceService({ prisma }) {
  async function register(studentId, method) {
    const student = await prisma.student.findFirst({
      where: { id: studentId, deletedAt: null },
      select: {
        id: true,
        firstName: true,
        lastNameFather: true,
        enrollments: {
          where: { status: 'ACTIVA' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { level: { select: { name: true } }, grade: { select: { name: true } }, shift: { select: { name: true } } },
        },
      },
    });
    if (!student) throw notFound('Alumno no encontrado');
    const enrollment = student.enrollments[0];
    if (!enrollment) throw badRequest('El alumno no tiene una matrícula activa');

    const today = todayInPeru();
    // Una asistencia por alumno por día: si ya marcó, no se duplica.
    const existing = await prisma.attendanceRecord.findUnique({
      where: { studentId_date: { studentId, date: dateOnly(today) } },
      select: { createdAt: true },
    });
    if (!existing) {
      await prisma.attendanceRecord.create({ data: { studentId, date: dateOnly(today), method } });
    }

    return {
      status: existing ? 'YA_REGISTRADA' : 'REGISTRADA',
      date: today,
      student: {
        id: student.id,
        fullName: `${student.firstName} ${student.lastNameFather}`,
        level: enrollment.level.name,
        grade: enrollment.grade.name,
        shift: enrollment.shift.name,
      },
    };
  }

  return {
    // El alumno pide su QR (la app lo renueva cada ~25 s).
    async qrTokenForUser(user) {
      if (user.role !== 'ALUMNO') throw forbidden('Solo los alumnos tienen carnet QR');
      const student = await prisma.student.findFirst({ where: { userId: user.id, deletedAt: null }, select: { id: true } });
      if (!student) throw notFound('Tu usuario no está vinculado a un alumno');
      return createQrToken(student.id);
    },

    async scan(token) {
      const result = verifyQrToken(token);
      if (result.error) throw badRequest(result.error);
      return register(result.studentId, 'QR');
    },

    // Plan B si no hay cámara (ej. la demo en el simulador de iOS).
    async markManually(studentId) {
      return register(studentId, 'MANUAL');
    },
  };
}
