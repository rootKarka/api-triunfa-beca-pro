// Registro de consumo de IA (para controlar el uso de la capa gratuita y el costo).
export function createAiRepository(prisma) {
  return {
    recordUsage({ userId, feature, model, inputTokens, outputTokens }) {
      return prisma.aiUsage.create({
        data: { userId: userId ?? null, feature, model, inputTokens, outputTokens },
      });
    },
  };
}
