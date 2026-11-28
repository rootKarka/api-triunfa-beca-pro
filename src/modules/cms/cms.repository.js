// Lectura del contenido publicado para la web pública.
export function createCmsRepository(prisma) {
  return {
    async getPublishedContent() {
      const [levels, services, shifts, workshops, admittedStudents, faqs, settings] =
        await Promise.all([
          prisma.level.findMany({
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
            select: {
              id: true,
              slug: true,
              name: true,
              description: true,
              grades: { select: { id: true, name: true }, orderBy: { sortOrder: 'asc' } },
            },
          }),
          prisma.service.findMany({
            where: { isActive: true },
            select: { id: true, slug: true, name: true, description: true },
            orderBy: { name: 'asc' },
          }),
          prisma.shift.findMany({
            select: { id: true, slug: true, name: true, days: true, startTime: true, endTime: true },
            orderBy: { startTime: 'asc' },
          }),
          prisma.workshop.findMany({
            where: { isPublished: true },
            orderBy: { sortOrder: 'asc' },
            select: { id: true, name: true, description: true, imageUrl: true, schedule: true },
          }),
          prisma.admittedStudent.findMany({
            where: { isPublished: true },
            orderBy: [{ year: 'desc' }, { sortOrder: 'asc' }],
            select: {
              id: true,
              fullName: true,
              university: true,
              career: true,
              year: true,
              photoUrl: true,
              quote: true,
            },
          }),
          prisma.faq.findMany({
            where: { isPublished: true },
            orderBy: { sortOrder: 'asc' },
            select: { id: true, question: true, answer: true },
          }),
          prisma.siteSetting.findMany({ select: { key: true, value: true } }),
        ]);

      return { levels, services, shifts, workshops, admittedStudents, faqs, settings };
    },
  };
}
