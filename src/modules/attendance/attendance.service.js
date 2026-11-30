// Asistencia: el alumno muestra su QR y el docente lo escanea (o lo marca a mano),
// y el módulo Asistencia del panel permite pasar lista a todo un grupo.
//
// Estados: PRESENTE o TARDANZA (con registro) · AUSENTE (sin registro ese día).
// Reglas del módulo de lista:
//   - Marcan DOCENTE y ADMIN; el ASESOR solo ve.
//   - Nadie marca días futuros ni sábados/domingos.
//   - El DOCENTE corrige hasta 7 días atrás; el ADMIN, cualquier fecha.
//   - Una asistencia registrada con QR solo la puede quitar el ADMIN (el QR prueba que el alumno estuvo).
import { badRequest, forbidden, notFound } from '../../shared/errors.js';
import { addDays, dateOnly, isWeekend, todayInPeru } from '../../shared/dates.js';
import { createQrToken, verifyQrToken } from './qr-token.js';
import { LATE_TOLERANCE_MINUTES, rollPermissions, statusForScan } from './attendance.rules.js';

export { LATE_TOLERANCE_MINUTES, TEACHER_EDIT_DAYS, rollPermissions, statusForScan } from './attendance.rules.js';

const MAX_ROLL = 500;
const fullName = (s) => `${s.firstName} ${s.lastNameFather} ${s.lastNameMother}`;

// Alumnos que debían asistir ese día: matrícula activa que ya había empezado en esa fecha.
function enrolledOn(date, filters = {}) {
  const enrollment = { status: 'ACTIVA', createdAt: { lt: dateOnly(addDays(date, 1)) } };
  if (filters.levelId) enrollment.levelId = filters.levelId;
  if (filters.gradeId) enrollment.gradeId = filters.gradeId;
  if (filters.shiftId) enrollment.shiftId = filters.shiftId;
  return { deletedAt: null, enrollments: { some: enrollment } };
}

export function createAttendanceService({ prisma }) {
  async function register(studentId, method, user) {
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
          select: {
            level: { select: { name: true } },
            grade: { select: { name: true } },
            shift: { select: { name: true, startTime: true } },
          },
        },
      },
    });
    if (!student) throw notFound('Alumno no encontrado');
    const enrollment = student.enrollments[0];
    if (!enrollment) throw badRequest('El alumno no tiene una matrícula activa');

    const today = todayInPeru();
    if (isWeekend(today)) throw badRequest('Los sábados y domingos no se registra asistencia.');
    // Una asistencia por alumno por día: si ya marcó, no se duplica.
    const existing = await prisma.attendanceRecord.findUnique({
      where: { studentId_date: { studentId, date: dateOnly(today) } },
      select: { status: true },
    });
    // El QR detecta la tardanza por la hora; a mano desde la ficha queda "presente" (se corrige en Asistencia).
    const status = existing?.status ?? (method === 'QR' ? statusForScan(enrollment.shift.startTime) : 'PRESENTE');
    if (!existing) {
      await prisma.attendanceRecord.create({ data: { studentId, date: dateOnly(today), method, status, markedById: user?.id ?? null } });
    }

    return {
      status: existing ? 'YA_REGISTRADA' : 'REGISTRADA',
      attendanceStatus: status,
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

  async function roll(query, user) {
    const today = todayInPeru();
    const date = query.date ?? today;
    const where = enrolledOn(date, query);
    if (query.q) {
      where.OR = [
        { firstName: { contains: query.q, mode: 'insensitive' } },
        { lastNameFather: { contains: query.q, mode: 'insensitive' } },
        { lastNameMother: { contains: query.q, mode: 'insensitive' } },
        { dni: { contains: query.q } },
      ];
    }
    const students = await prisma.student.findMany({
      where,
      orderBy: [{ lastNameFather: 'asc' }, { lastNameMother: 'asc' }, { firstName: 'asc' }],
      take: MAX_ROLL,
      select: {
        id: true, firstName: true, lastNameFather: true, lastNameMother: true, dni: true,
        enrollments: {
          where: { status: 'ACTIVA' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { level: { select: { id: true, name: true } }, grade: { select: { name: true } }, shift: { select: { name: true } } },
        },
        attendance: {
          where: { date: dateOnly(date) },
          select: { status: true, method: true, updatedAt: true, markedBy: { select: { fullName: true } } },
        },
      },
    });

    const rows = students.map((s) => {
      const record = s.attendance[0] ?? null;
      const enrollment = s.enrollments[0];
      return {
        id: s.id,
        fullName: fullName(s),
        dni: s.dni,
        level: enrollment.level,
        grade: enrollment.grade.name,
        shift: enrollment.shift.name,
        record: record && { status: record.status, method: record.method, markedBy: record.markedBy?.fullName ?? null, at: record.updatedAt },
      };
    });
    const late = rows.filter((r) => r.record?.status === 'TARDANZA').length;
    const present = rows.filter((r) => r.record?.status === 'PRESENTE').length;
    return {
      date,
      today,
      ...rollPermissions(date, user, today),
      tolerance: LATE_TOLERANCE_MINUTES,
      students: rows,
      summary: { total: rows.length, present, late, absent: rows.length - present - late },
    };
  }

  async function saveRoll({ date, changes }, user) {
    const permissions = rollPermissions(date, user);
    if (!permissions.editable) throw forbidden(permissions.reason);

    const ids = changes.map((c) => c.studentId);
    const students = await prisma.student.findMany({
      where: { id: { in: ids }, ...enrolledOn(date) },
      select: {
        id: true, firstName: true, lastNameFather: true, lastNameMother: true,
        attendance: { where: { date: dateOnly(date) }, select: { id: true, status: true, method: true } },
      },
    });
    const byId = new Map(students.map((s) => [s.id, s]));
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length) {
      throw badRequest(`${missing.length === 1 ? 'Un alumno no estaba matriculado' : `${missing.length} alumnos no estaban matriculados`} en esa fecha. Recarga la lista.`);
    }

    const operations = [];
    const counts = { created: 0, updated: 0, removed: 0 };
    for (const { studentId, status } of changes) {
      const student = byId.get(studentId);
      const existing = student.attendance[0];
      if (status === 'AUSENTE') {
        if (!existing) continue;
        if (existing.method === 'QR' && !permissions.canRemoveQr) {
          throw forbidden(`${fullName(student)} marcó con QR: solo el administrador puede quitar esa asistencia. Puedes cambiarla a tardanza.`);
        }
        operations.push(prisma.attendanceRecord.delete({ where: { id: existing.id } }));
        counts.removed++;
      } else if (!existing) {
        operations.push(prisma.attendanceRecord.create({ data: { studentId, date: dateOnly(date), method: 'MANUAL', status, markedById: user.id } }));
        counts.created++;
      } else if (existing.status !== status) {
        operations.push(prisma.attendanceRecord.update({ where: { id: existing.id }, data: { status, markedById: user.id } }));
        counts.updated++;
      }
    }
    // Todo o nada: si una operación falla, no queda la lista a medias.
    if (operations.length) await prisma.$transaction(operations);
    return { date, ...counts, saved: counts.created + counts.updated + counts.removed };
  }

  return {
    // El alumno pide su QR (la app lo renueva cada ~25 s).
    async qrTokenForUser(user) {
      if (user.role !== 'ALUMNO') throw forbidden('Solo los alumnos tienen carnet QR');
      const student = await prisma.student.findFirst({ where: { userId: user.id, deletedAt: null }, select: { id: true } });
      if (!student) throw notFound('Tu usuario no está vinculado a un alumno');
      return createQrToken(student.id);
    },

    async scan(token, user) {
      const result = verifyQrToken(token);
      if (result.error) throw badRequest(result.error);
      return register(result.studentId, 'QR', user);
    },

    // Plan B si no hay cámara (ej. la demo en el simulador de iOS) y botón de la ficha del alumno.
    async markManually(studentId, user) {
      return register(studentId, 'MANUAL', user);
    },

    roll,
    saveRoll,
  };
}

