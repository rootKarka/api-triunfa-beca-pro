// Lo que ve cada familia en la app. Regla de oro: un alumno solo se ve a sí mismo
// y un apoderado solo ve a sus hijos. Cualquier otro intento → 403.
import { forbidden, notFound } from '../../shared/errors.js';
import { addDays, dateOnly, todayInPeru, weekdaysBetween } from '../../shared/dates.js';

const toNumber = (value) => (value === null || value === undefined ? null : Number(value));
const round = (value, decimals = 1) => Math.round(value * 10 ** decimals) / 10 ** decimals;
const isoDate = (date) => date.toISOString().slice(0, 10);

function shapeStudent(student) {
  const enrollment = student.enrollments?.[0] ?? null;
  return {
    id: student.id,
    firstName: student.firstName,
    lastNameFather: student.lastNameFather,
    lastNameMother: student.lastNameMother,
    fullName: `${student.firstName} ${student.lastNameFather} ${student.lastNameMother}`,
    email: student.email,
    enrollment: enrollment && {
      id: enrollment.id,
      period: enrollment.period,
      status: enrollment.status,
      level: enrollment.level,
      grade: enrollment.grade,
      service: enrollment.service,
      shift: enrollment.shift,
    },
  };
}

// Promedio de aciertos por curso en los últimos N simulacros. De aquí salen los "cursos a reforzar"
// que se muestran en la app y que usa el tutor IA.
export function courseAverages(results, lastN = 3) {
  const recent = results.slice(-lastN);
  const totals = new Map();
  for (const result of recent) {
    for (const c of result.courseScores) {
      const t = totals.get(c.course) ?? { correct: 0, total: 0 };
      t.correct += c.correct;
      t.total += c.total;
      totals.set(c.course, t);
    }
  }
  return [...totals.entries()]
    .map(([course, t]) => ({ course, percentage: t.total ? round((t.correct / t.total) * 100) : 0 }))
    .sort((a, b) => a.percentage - b.percentage);
}

function shapeExams(results) {
  return results.map((r) => ({
    examId: r.exam.id,
    name: r.exam.name,
    date: isoDate(r.exam.date),
    score: toNumber(r.totalScore),
    maxScore: toNumber(r.exam.maxScore),
    rank: r.rank,
    participants: r.exam._count.results,
    courses: r.courseScores.map((c) => ({ course: c.course, correct: c.correct, total: c.total, score: toNumber(c.score) })),
  }));
}

// Estadísticas de asistencia (una sola fórmula para la app, la ficha y la lista del panel):
// - Solo cuentan los días hábiles desde la matrícula (no antes).
// - El día de HOY solo cuenta si ya marcó: así nadie aparece con 0 % a primera hora.
export function attendanceStats(records, from, to, enrolledSince) {
  const start = enrolledSince && enrolledSince > from ? enrolledSince : from;
  const present = new Set(records.map((r) => (typeof r.date === 'string' ? r.date : isoDate(r.date))));
  const expected = weekdaysBetween(start, to).filter((day) => day !== to || present.has(day));
  const attended = expected.filter((day) => present.has(day)).length;
  // La tardanza cuenta como asistencia (sube el %), pero se informa aparte.
  const lateSet = new Set(records.filter((r) => r.status === 'TARDANZA').map((r) => (typeof r.date === 'string' ? r.date : isoDate(r.date))));
  const late = expected.filter((day) => lateSet.has(day)).length;

  // Racha: días hábiles seguidos con asistencia, contando hacia atrás desde hoy (si hoy aún no marcó, desde ayer).
  let streak = 0;
  const days = [...expected].reverse();
  if (days[0] === to && !present.has(to)) days.shift();
  for (const day of days) {
    if (!present.has(day)) break;
    streak++;
  }

  return {
    from: start,
    to,
    expectedDays: expected.length,
    attendedDays: attended,
    lateDays: late,
    rate: expected.length ? round((attended / expected.length) * 100) : null,
    streak,
    markedToday: present.has(to),
  };
}

export function createMeService({ meRepository }) {
  async function resolveStudent(user, studentId) {
    if (user.role === 'ALUMNO') {
      const own = await meRepository.findStudentByUser(user.id);
      if (!own || own.id !== studentId) throw forbidden('Solo puedes ver tu propia información');
      return own;
    }
    if (user.role === 'APODERADO') {
      if (!(await meRepository.isGuardianOf(user.id, studentId))) throw forbidden('Este alumno no está a tu cargo');
      const student = await meRepository.findStudent(studentId);
      if (!student) throw notFound('Alumno no encontrado');
      return student;
    }
    throw forbidden();
  }

  async function attendanceFor(student, days) {
    const to = todayInPeru();
    const from = addDays(to, -(days - 1));
    const records = await meRepository.attendance(student.id, dateOnly(from), dateOnly(to));
    const enrolledSince = student.enrollments?.[0]?.createdAt ? isoDate(student.enrollments[0].createdAt) : null;
    return {
      stats: attendanceStats(records, from, to, enrolledSince),
      records: records.map((r) => ({ date: isoDate(r.date), method: r.method, status: r.status ?? 'PRESENTE', at: r.createdAt })),
    };
  }

  async function buildSummary(student) {
    const [results, attendance] = await Promise.all([meRepository.examResults(student.id), attendanceFor(student, 30)]);
    const exams = shapeExams(results);
    const latest = exams.at(-1) ?? null;
    const previous = exams.at(-2) ?? null;
    const averages = courseAverages(results);
    return {
      student: shapeStudent(student),
      attendance: attendance.stats,
      exams: {
        count: exams.length,
        latest,
        // Variación respecto al simulacro anterior (positivo = mejoró).
        change: latest && previous ? round(latest.score - previous.score) : null,
        history: exams.map((e) => ({ examId: e.examId, name: e.name, date: e.date, score: e.score, maxScore: e.maxScore, rank: e.rank })),
      },
      weakCourses: averages.slice(0, 3),
      strongCourses: averages.slice(-2).reverse(),
    };
  }

  return {
    // Alumno: él mismo. Apoderado: sus hijos.
    async listStudents(user) {
      if (user.role === 'ALUMNO') {
        const own = await meRepository.findStudentByUser(user.id);
        return own ? [{ ...shapeStudent(own), relationship: 'Yo' }] : [];
      }
      if (user.role === 'APODERADO') {
        const children = await meRepository.findChildrenOfGuardianUser(user.id);
        return children.map((c) => ({ ...shapeStudent(c.student), relationship: c.relationship }));
      }
      throw forbidden('Esta sección es para alumnos y apoderados');
    },

    // Pantalla de inicio de la app.
    async summary(user, studentId) {
      return buildSummary(await resolveStudent(user, studentId));
    },

    // Misma información para el personal (ficha del alumno en el panel). El control de acceso lo hace la ruta.
    async staffSummary(studentId) {
      const student = await meRepository.findStudent(studentId);
      if (!student) throw notFound('Alumno no encontrado');
      return buildSummary(student);
    },

    async exams(user, studentId) {
      await resolveStudent(user, studentId);
      const results = await meRepository.examResults(studentId);
      const averages = courseAverages(results);
      return { exams: shapeExams(results), courseAverages: averages, weakCourses: averages.slice(0, 3) };
    },

    async attendance(user, studentId, days = 30) {
      const student = await resolveStudent(user, studentId);
      return attendanceFor(student, days);
    },

    // Para el tutor IA: cursos débiles del alumno que inició sesión.
    async weakCoursesOfUser(userId) {
      const own = await meRepository.findStudentByUser(userId);
      if (!own) throw forbidden('El tutor es solo para alumnos');
      const results = await meRepository.examResults(own.id);
      return { student: own, weakCourses: courseAverages(results).slice(0, 3) };
    },
  };
}
