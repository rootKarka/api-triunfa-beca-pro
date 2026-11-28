// Acceso a datos del contenido de la web (lectura pública y edición desde el panel).

// Modelo de Prisma y orden por defecto de cada entidad editable.
export const ENTITIES = {
  levels: {
    model: 'level',
    orderBy: [{ sortOrder: 'asc' }],
    include: { grades: { orderBy: { sortOrder: 'asc' } }, _count: { select: { enrollments: true } } },
  },
  grades: { model: 'grade', orderBy: [{ sortOrder: 'asc' }], include: { _count: { select: { enrollments: true } } } },
  services: { model: 'service', orderBy: [{ sortOrder: 'asc' }], include: { _count: { select: { enrollments: true } } } },
  shifts: { model: 'shift', orderBy: [{ sortOrder: 'asc' }], include: { _count: { select: { enrollments: true } } } },
  workshops: { model: 'workshop', orderBy: [{ sortOrder: 'asc' }] },
  admittedStudents: { model: 'admittedStudent', orderBy: [{ year: 'desc' }, { sortOrder: 'asc' }] },
  faqs: { model: 'faq', orderBy: [{ sortOrder: 'asc' }] },
};

export function createCmsRepository(prisma) {
  const delegate = (entity) => prisma[ENTITIES[entity].model];

  return {
    // ─────────────── Lectura pública ───────────────
    async getPublishedContent() {
      const [levels, services, shifts, workshops, admittedStudents, faqs, settings, sections] =
        await Promise.all([
          prisma.level.findMany({
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
            select: {
              id: true,
              slug: true,
              name: true,
              description: true,
              icon: true,
              imageUrl: true,
              grades: { where: { isActive: true }, select: { id: true, name: true }, orderBy: { sortOrder: 'asc' } },
            },
          }),
          prisma.service.findMany({
            where: { isActive: true },
            select: { id: true, slug: true, name: true, description: true },
            orderBy: { sortOrder: 'asc' },
          }),
          prisma.shift.findMany({
            where: { isActive: true },
            select: { id: true, slug: true, name: true, days: true, startTime: true, endTime: true },
            orderBy: { sortOrder: 'asc' },
          }),
          prisma.workshop.findMany({
            where: { isPublished: true },
            orderBy: { sortOrder: 'asc' },
            select: { id: true, name: true, description: true, imageUrl: true, schedule: true },
          }),
          prisma.admittedStudent.findMany({
            where: { isPublished: true },
            orderBy: [{ year: 'desc' }, { sortOrder: 'asc' }],
            select: { id: true, fullName: true, university: true, career: true, year: true, photoUrl: true, quote: true },
          }),
          prisma.faq.findMany({
            where: { isPublished: true },
            orderBy: { sortOrder: 'asc' },
            select: { id: true, question: true, answer: true },
          }),
          prisma.siteSetting.findMany({ select: { key: true, value: true } }),
          prisma.pageSection.findMany({ orderBy: { sortOrder: 'asc' } }),
        ]);

      return { levels, services, shifts, workshops, admittedStudents, faqs, settings, sections };
    },

    // ─────────────── Secciones ───────────────
    listSections() {
      return prisma.pageSection.findMany({ orderBy: { sortOrder: 'asc' } });
    },

    upsertSection(key, { content, isVisible, sortOrder, updatedById }) {
      return prisma.pageSection.upsert({
        where: { key },
        create: { key, content, isVisible: isVisible ?? true, sortOrder: sortOrder ?? 0, updatedById },
        update: {
          ...(content !== undefined ? { content } : {}),
          ...(isVisible !== undefined ? { isVisible } : {}),
          ...(sortOrder !== undefined ? { sortOrder } : {}),
          updatedById,
        },
      });
    },

    reorderSections(keys, updatedById) {
      return prisma.$transaction(
        keys.map((key, index) =>
          prisma.pageSection.update({ where: { key }, data: { sortOrder: index, updatedById } }),
        ),
      );
    },

    // ─────────────── Entidades (genérico) ───────────────
    list(entity, where = {}) {
      const { orderBy, include } = ENTITIES[entity];
      return delegate(entity).findMany({ where, orderBy, ...(include ? { include } : {}) });
    },

    findById(entity, id) {
      const { include } = ENTITIES[entity];
      return delegate(entity).findUnique({ where: { id }, ...(include ? { include } : {}) });
    },

    create(entity, data) {
      return delegate(entity).create({ data });
    },

    update(entity, id, data) {
      return delegate(entity).update({ where: { id }, data });
    },

    remove(entity, id) {
      return delegate(entity).delete({ where: { id } });
    },

    reorder(entity, ids) {
      return prisma.$transaction(
        ids.map((id, index) => delegate(entity).update({ where: { id }, data: { sortOrder: index } })),
      );
    },

    levelExists(id) {
      return prisma.level.count({ where: { id } }).then((count) => count > 0);
    },

    // ─────────────── Ajustes clave-valor ───────────────
    listSettings() {
      return prisma.siteSetting.findMany({ select: { key: true, value: true } });
    },

    saveSettings(entries) {
      return prisma.$transaction(
        entries.map(([key, value]) =>
          value === ''
            ? prisma.siteSetting.deleteMany({ where: { key } })
            : prisma.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } }),
        ),
      );
    },
  };
}
