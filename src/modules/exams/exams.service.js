// Simulacros: se registran a mano desde el panel (en la academia se corrigen en papel).
// Cada resultado guarda aciertos por curso; el puntaje total se escala al puntaje máximo del simulacro
// y el ranking se recalcula solo cada vez que se agrega, cambia o borra un resultado.
import { badRequest, notFound } from '../../shared/errors.js';

// Cursos sugeridos por nivel (el panel los precarga; se pueden cambiar en cada resultado).
export const COURSE_TEMPLATES = {
  preuniversitario: [
    'Aritmética', 'Álgebra', 'Geometría', 'Trigonometría', 'Razonamiento Matemático',
    'Razonamiento Verbal', 'Física', 'Química', 'Biología', 'Historia del Perú',
  ],
  secundaria: ['Matemática', 'Comunicación', 'Ciencia y Tecnología', 'Ciencias Sociales', 'Inglés'],
  primaria: ['Matemática', 'Comunicación', 'Personal Social', 'Ciencia y Tecnología'],
  inicial: ['Matemática', 'Comunicación', 'Psicomotricidad'],
};
const DEFAULT_QUESTIONS = 10;

const round2 = (n) => Math.round(n * 100) / 100;

// Ranking "de competencia": empates comparten puesto y el siguiente salta (1, 2, 2, 4).
export function competitionRanks(scores) {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  let previous = null;
  let rank = 0;
  return sorted.map((item, index) => {
    if (item.score !== previous) rank = index + 1;
    previous = item.score;
    return { ...item, rank };
  });
}

export function computeTotal(courses, maxScore) {
  const correct = courses.reduce((sum, c) => sum + c.correct, 0);
  const total = courses.reduce((sum, c) => sum + c.total, 0);
  return total ? round2((correct / total) * maxScore) : 0;
}

export function createExamsService({ prisma }) {
  async function getExamOrFail(id) {
    const exam = await prisma.exam.findUnique({ where: { id }, include: { level: { select: { id: true, slug: true, name: true } } } });
    if (!exam) throw notFound('Simulacro no encontrado');
    return exam;
  }

  async function rerank(tx, examId) {
    const results = await tx.examResult.findMany({ where: { examId }, select: { id: true, totalScore: true } });
    const ranked = competitionRanks(results.map((r) => ({ id: r.id, score: Number(r.totalScore) })));
    for (const r of ranked) await tx.examResult.update({ where: { id: r.id }, data: { rank: r.rank } });
  }

  const shapeExam = (exam, stats) => ({
    id: exam.id,
    name: exam.name,
    date: exam.date.toISOString().slice(0, 10),
    maxScore: Number(exam.maxScore),
    level: exam.level,
    participants: stats?._count?._all ?? 0,
    average: stats?._avg?.totalScore != null ? round2(Number(stats._avg.totalScore)) : null,
    best: stats?._max?.totalScore != null ? Number(stats._max.totalScore) : null,
  });

  const service = {
    templates: () => COURSE_TEMPLATES,

    async list({ levelId } = {}) {
      const [exams, stats] = await Promise.all([
        prisma.exam.findMany({
          where: levelId ? { levelId } : {},
          orderBy: { date: 'desc' },
          include: { level: { select: { id: true, slug: true, name: true } } },
        }),
        prisma.examResult.groupBy({ by: ['examId'], _count: { _all: true }, _avg: { totalScore: true }, _max: { totalScore: true } }),
      ]);
      const byExam = new Map(stats.map((s) => [s.examId, s]));
      return exams.map((exam) => shapeExam(exam, byExam.get(exam.id)));
    },

    async detail(id) {
      const exam = await getExamOrFail(id);
      const [results, stats, enrolled] = await Promise.all([
        prisma.examResult.findMany({
          where: { examId: id },
          orderBy: [{ rank: 'asc' }, { totalScore: 'desc' }],
          select: {
            rank: true, totalScore: true,
            student: { select: { id: true, firstName: true, lastNameFather: true, lastNameMother: true } },
            courseScores: { select: { course: true, correct: true, total: true }, orderBy: { course: 'asc' } },
          },
        }),
        prisma.examResult.aggregate({ where: { examId: id }, _count: { _all: true }, _avg: { totalScore: true }, _max: { totalScore: true } }),
        // Alumnos matriculados en el nivel del simulacro (para el selector "Registrar resultado").
        prisma.student.findMany({
          where: { deletedAt: null, enrollments: { some: { levelId: exam.levelId, status: 'ACTIVA' } } },
          orderBy: [{ lastNameFather: 'asc' }, { firstName: 'asc' }],
          select: { id: true, firstName: true, lastNameFather: true, lastNameMother: true },
        }),
      ]);
      const withResult = new Set(results.map((r) => r.student.id));
      const fullName = (s) => `${s.firstName} ${s.lastNameFather} ${s.lastNameMother}`;

      return {
        ...shapeExam(exam, stats),
        courseTemplate: (COURSE_TEMPLATES[exam.level.slug] ?? COURSE_TEMPLATES.preuniversitario).map((course) => ({
          course,
          total: DEFAULT_QUESTIONS,
        })),
        ranking: results.map((r) => ({
          rank: r.rank,
          studentId: r.student.id,
          fullName: fullName(r.student),
          score: Number(r.totalScore),
          courses: r.courseScores,
        })),
        studentsWithoutResult: enrolled.filter((s) => !withResult.has(s.id)).map((s) => ({ id: s.id, fullName: fullName(s) })),
      };
    },

    async create(data) {
      const level = await prisma.level.findUnique({ where: { id: data.levelId } });
      if (!level) throw badRequest('El nivel indicado no existe');
      const exam = await prisma.exam.create({ data: { ...data, date: new Date(`${data.date}T00:00:00.000Z`) } });
      return service.detail(exam.id);
    },

    async update(id, data) {
      await getExamOrFail(id);
      await prisma.$transaction(async (tx) => {
        await tx.exam.update({
          where: { id },
          data: { ...data, ...(data.date ? { date: new Date(`${data.date}T00:00:00.000Z`) } : {}) },
        });
        // Si cambió el puntaje máximo, se reescalan los totales y el ranking.
        if (data.maxScore !== undefined) {
          const results = await tx.examResult.findMany({ where: { examId: id }, select: { id: true, courseScores: true } });
          for (const r of results) {
            await tx.examResult.update({ where: { id: r.id }, data: { totalScore: computeTotal(r.courseScores, data.maxScore) } });
          }
          await rerank(tx, id);
        }
      });
      return service.detail(id);
    },

    async remove(id) {
      await getExamOrFail(id);
      await prisma.exam.delete({ where: { id } }); // los resultados se borran en cascada
    },

    // Registra (o corrige) el resultado de un alumno.
    async saveResult(examId, { studentId, courses }) {
      const exam = await getExamOrFail(examId);
      const enrolled = await prisma.enrollment.count({ where: { studentId, levelId: exam.levelId } });
      if (!enrolled) throw badRequest(`El alumno no está matriculado en ${exam.level.name}`);

      const totalScore = computeTotal(courses, Number(exam.maxScore));
      await prisma.$transaction(async (tx) => {
        const result = await tx.examResult.upsert({
          where: { examId_studentId: { examId, studentId } },
          create: { examId, studentId, totalScore },
          update: { totalScore },
          select: { id: true },
        });
        await tx.examCourseScore.deleteMany({ where: { examResultId: result.id } });
        await tx.examCourseScore.createMany({
          data: courses.map((c) => ({ examResultId: result.id, course: c.course, correct: c.correct, total: c.total, score: c.correct })),
        });
        await rerank(tx, examId);
      }, { timeout: 15_000 });

      const detail = await service.detail(examId);
      return { saved: detail.ranking.find((r) => r.studentId === studentId), exam: detail };
    },

    async removeResult(examId, studentId) {
      await getExamOrFail(examId);
      await prisma.$transaction(async (tx) => {
        const { count } = await tx.examResult.deleteMany({ where: { examId, studentId } });
        if (!count) throw notFound('Ese alumno no tiene resultado en este simulacro');
        await rerank(tx, examId);
      });
      return service.detail(examId);
    },
  };
  return service;
}
