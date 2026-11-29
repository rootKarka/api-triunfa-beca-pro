// Datos del módulo de IA: consumo (control de costo) y conversaciones del asistente.
export function createAiRepository(prisma) {
  return {
    recordUsage({ userId, feature, model, inputTokens, outputTokens }) {
      return prisma.aiUsage.create({
        data: { userId: userId ?? null, feature, model, inputTokens, outputTokens },
      });
    },

    // ── Conversaciones ──
    createChatSession({ feature, userId = null }) {
      return prisma.chatSession.create({ data: { feature, userId }, select: { id: true } });
    },

    findChatSession(id, feature) {
      return prisma.chatSession.findFirst({ where: { id, feature }, select: { id: true, userId: true, createdAt: true } });
    },

    async recentMessages(sessionId, limit) {
      const rows = await prisma.chatMessage.findMany({
        where: { sessionId },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: { role: true, content: true },
      });
      return rows.reverse();
    },

    findLatestUserSession(userId, feature) {
      return prisma.chatSession.findFirst({
        where: { userId, feature },
        orderBy: { createdAt: 'desc' },
        select: { id: true, userId: true },
      });
    },

    countUserMessagesSince(userId, feature, since) {
      return prisma.chatMessage.count({
        where: { role: 'USER', createdAt: { gte: since }, session: { userId, feature } },
      });
    },

    countUserMessages(sessionId) {
      return prisma.chatMessage.count({ where: { sessionId, role: 'USER' } });
    },

    userMessages(sessionId) {
      return prisma.chatMessage
        .findMany({ where: { sessionId, role: 'USER' }, orderBy: { createdAt: 'asc' }, select: { content: true } })
        .then((rows) => rows.map((r) => r.content));
    },

    saveExchange(sessionId, userText, assistantText) {
      // Fechas explícitas: así la pregunta siempre queda antes que la respuesta al ordenar.
      const now = Date.now();
      return prisma.chatMessage.createMany({
        data: [
          { sessionId, role: 'USER', content: userText, createdAt: new Date(now) },
          { sessionId, role: 'ASSISTANT', content: assistantText, createdAt: new Date(now + 1) },
        ],
      });
    },
  };
}
