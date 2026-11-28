// Acceso a datos de leads y su historial.
const listSelect = {
  id: true,
  fullName: true,
  phone: true,
  email: true,
  status: true,
  source: true,
  aiPriority: true,
  aiSummary: true,
  createdAt: true,
  level: { select: { id: true, name: true } },
  service: { select: { id: true, name: true } },
  assignedTo: { select: { id: true, fullName: true } },
};

export function createLeadsRepository(prisma) {
  return {
    findByIdempotencyKey(idempotencyKey) {
      return prisma.lead.findUnique({ where: { idempotencyKey }, select: { id: true, createdAt: true } });
    },

    create(data) {
      return prisma.lead.create({ data, select: { id: true, createdAt: true } });
    },

    async list({ where, orderBy, skip, take }) {
      const [items, total] = await prisma.$transaction([
        prisma.lead.findMany({ where, orderBy, skip, take, select: listSelect }),
        prisma.lead.count({ where }),
      ]);
      return { items, total };
    },

    findById(id) {
      return prisma.lead.findFirst({
        where: { id, deletedAt: null },
        select: {
          id: true,
          fullName: true,
          dni: true,
          phone: true,
          email: true,
          message: true,
          source: true,
          status: true,
          assignedToId: true,
          aiPriority: true,
          aiSummary: true,
          aiNextAction: true,
          aiClassifiedAt: true,
          createdAt: true,
          updatedAt: true,
          level: { select: { id: true, name: true } },
          service: { select: { id: true, name: true, slug: true } },
          assignedTo: { select: { id: true, fullName: true } },
          preEnrollment: { select: { id: true, status: true } },
          activities: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              type: true,
              fromStatus: true,
              toStatus: true,
              note: true,
              createdAt: true,
              user: { select: { id: true, fullName: true } },
            },
          },
        },
      });
    },

    // Cambia el estado y deja constancia en el historial, en una sola transacción.
    changeStatus(id, { fromStatus, toStatus, note, userId, assignToUserId }) {
      return prisma.$transaction([
        prisma.lead.update({
          where: { id },
          data: { status: toStatus, ...(assignToUserId ? { assignedToId: assignToUserId } : {}) },
        }),
        prisma.leadActivity.create({
          data: { leadId: id, userId, type: 'STATUS_CHANGE', fromStatus, toStatus, note },
        }),
      ]);
    },

    assign(id, { assignedToId, userId, note }) {
      return prisma.$transaction([
        prisma.lead.update({ where: { id }, data: { assignedToId } }),
        prisma.leadActivity.create({ data: { leadId: id, userId, type: 'ASSIGNMENT', note } }),
      ]);
    },

    addActivity({ leadId, userId, type, note }) {
      return prisma.leadActivity.create({
        data: { leadId, userId, type, note },
        include: { user: { select: { id: true, fullName: true } } },
      });
    },

    // ── Usado por el módulo de IA ──
    findForAi(id) {
      return prisma.lead.findFirst({
        where: { id, deletedAt: null },
        select: {
          id: true,
          fullName: true,
          phone: true,
          message: true,
          source: true,
          createdAt: true,
          level: { select: { name: true } },
          service: { select: { name: true, slug: true } },
        },
      });
    },

    saveAiClassification(id, { priority, summary, nextAction }) {
      return prisma.$transaction([
        prisma.lead.update({
          where: { id },
          data: {
            aiPriority: priority,
            aiSummary: summary,
            aiNextAction: nextAction,
            aiClassifiedAt: new Date(),
          },
        }),
        prisma.leadActivity.create({
          data: { leadId: id, type: 'AI', note: `IA asignó prioridad ${priority}: ${summary}` },
        }),
      ]);
    },
  };
}
