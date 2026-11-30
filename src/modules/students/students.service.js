// Alumnos en el panel: lista con filtros y ficha completa.
import { notFound } from '../../shared/errors.js';
import { pageMeta, toPrismaPage } from '../../shared/pagination.js';
import { addDays, dateOnly, todayInPeru } from '../../shared/dates.js';
import { attendanceStats } from '../me/me.service.js';

export function createStudentsService({ prisma, meService }) {
  return {
    async list(query) {
      const where = { deletedAt: null };
      const enrollmentFilter = {};
      if (query.levelId) enrollmentFilter.levelId = query.levelId;
      if (query.shiftId) enrollmentFilter.shiftId = query.shiftId;
      if (query.status) enrollmentFilter.status = query.status;
      if (Object.keys(enrollmentFilter).length) where.enrollments = { some: enrollmentFilter };
      if (query.q) {
        where.OR = [
          { firstName: { contains: query.q, mode: 'insensitive' } },
          { lastNameFather: { contains: query.q, mode: 'insensitive' } },
          { lastNameMother: { contains: query.q, mode: 'insensitive' } },
          { dni: { contains: query.q } },
        ];
      }

      const [rows, total] = await prisma.$transaction([
        prisma.student.findMany({
          where,
          orderBy: [{ lastNameFather: 'asc' }, { firstName: 'asc' }],
          ...toPrismaPage(query),
          select: {
            id: true, firstName: true, lastNameFather: true, lastNameMother: true, dni: true, userId: true,
            enrollments: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: {
                period: true, status: true, createdAt: true,
                level: { select: { id: true, name: true } }, grade: { select: { name: true } },
                service: { select: { name: true } }, shift: { select: { name: true } },
              },
            },
            examResults: { orderBy: { exam: { date: 'desc' } }, take: 1, select: { totalScore: true, rank: true, exam: { select: { maxScore: true } } } },
          },
        }),
        prisma.student.count({ where }),
      ]);

      // Asistencia de los últimos 30 días para los alumnos de esta página (una sola consulta).
      const today = todayInPeru();
      const from = addDays(today, -29);
      const records = await prisma.attendanceRecord.findMany({
        where: { studentId: { in: rows.map((r) => r.id) }, date: { gte: dateOnly(from), lte: dateOnly(today) } },
        select: { studentId: true, date: true },
      });
      const byStudent = new Map();
      for (const r of records) byStudent.set(r.studentId, [...(byStudent.get(r.studentId) ?? []), r]);

      const items = rows.map((s) => {
        const enrollment = s.enrollments[0] ?? null;
        const since = enrollment ? enrollment.createdAt.toISOString().slice(0, 10) : null;
        // Misma fórmula que la ficha y la app (ver attendanceStats en me.service.js).
        const stats = attendanceStats(byStudent.get(s.id) ?? [], from, today, since);
        const last = s.examResults[0];
        return {
          id: s.id,
          fullName: `${s.firstName} ${s.lastNameFather} ${s.lastNameMother}`,
          dni: s.dni,
          hasAppAccess: Boolean(s.userId),
          enrollment: enrollment && {
            period: enrollment.period,
            status: enrollment.status,
            level: enrollment.level,
            grade: enrollment.grade.name,
            service: enrollment.service.name,
            shift: enrollment.shift.name,
          },
          attendanceRate: stats.rate === null ? null : Math.round(stats.rate),
          lastExam: last ? { score: Number(last.totalScore), maxScore: Number(last.exam.maxScore), rank: last.rank } : null,
        };
      });
      return { items, meta: pageMeta(query, total) };
    },

    async detail(id) {
      const student = await prisma.student.findFirst({
        where: { id, deletedAt: null },
        select: {
          id: true, dni: true, birthDate: true, phone: true, email: true, createdAt: true,
          user: { select: { email: true, lastLoginAt: true } },
          guardians: { select: { relationship: true, guardian: { select: { id: true, fullName: true, dni: true, phone: true, email: true, userId: true } } } },
        },
      });
      if (!student) throw notFound('Alumno no encontrado');
      const summary = await meService.staffSummary(id);
      return {
        ...summary,
        contact: {
          dni: student.dni,
          birthDate: student.birthDate.toISOString().slice(0, 10),
          phone: student.phone,
          email: student.email,
        },
        appAccess: student.user ? { email: student.user.email, lastLoginAt: student.user.lastLoginAt } : null,
        guardians: student.guardians.map((g) => ({
          ...g.guardian,
          relationship: g.relationship,
          hasAppAccess: Boolean(g.guardian.userId),
          userId: undefined,
        })),
      };
    },
  };
}
