// Datos que ve el alumno o el apoderado en la app.
const studentSelect = {
  id: true,
  firstName: true,
  lastNameFather: true,
  lastNameMother: true,
  dni: true,
  birthDate: true,
  phone: true,
  email: true,
  enrollments: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: {
      id: true,
      period: true,
      status: true,
      createdAt: true,
      level: { select: { id: true, slug: true, name: true } },
      grade: { select: { id: true, name: true } },
      service: { select: { id: true, name: true } },
      shift: { select: { id: true, name: true, days: true, startTime: true, endTime: true } },
    },
  },
};

export function createMeRepository(prisma) {
  return {
    findStudentByUser(userId) {
      return prisma.student.findFirst({ where: { userId, deletedAt: null }, select: studentSelect });
    },

    async findChildrenOfGuardianUser(userId) {
      const guardian = await prisma.guardian.findUnique({
        where: { userId },
        select: {
          students: {
            where: { student: { deletedAt: null } },
            select: { relationship: true, student: { select: studentSelect } },
          },
        },
      });
      return guardian?.students ?? [];
    },

    async isGuardianOf(userId, studentId) {
      const count = await prisma.studentGuardian.count({ where: { studentId, guardian: { userId } } });
      return count > 0;
    },

    findStudent(studentId) {
      return prisma.student.findFirst({ where: { id: studentId, deletedAt: null }, select: studentSelect });
    },

    examResults(studentId) {
      return prisma.examResult.findMany({
        where: { studentId },
        orderBy: { exam: { date: 'asc' } },
        select: {
          id: true,
          totalScore: true,
          rank: true,
          exam: {
            select: { id: true, name: true, date: true, maxScore: true, _count: { select: { results: true } } },
          },
          courseScores: { select: { course: true, correct: true, total: true, score: true }, orderBy: { course: 'asc' } },
        },
      });
    },

    attendance(studentId, from, to) {
      return prisma.attendanceRecord.findMany({
        where: { studentId, date: { gte: from, lte: to } },
        orderBy: { date: 'desc' },
        select: { date: true, method: true, status: true, createdAt: true },
      });
    },
  };
}
