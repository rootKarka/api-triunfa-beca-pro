// Números del inicio del panel. Todo se agrupa por día en hora de Perú.
import { addDays, todayInPeru } from '../../shared/dates.js';

const SOURCE_LABELS = {
  FORMULARIO_WEB: 'Formulario web',
  CHATBOT: 'Asistente IA',
  WHATSAPP: 'WhatsApp',
  PRESENCIAL: 'Presencial',
};
const FUNNEL = ['NUEVO', 'CONTACTADO', 'INTERESADO', 'PRE_MATRICULADO', 'MATRICULADO', 'PERDIDO'];

// Fecha UTC → "AAAA-MM-DD" en Perú (UTC−5 fijo).
const peruDay = (date) => new Date(date.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
// Inicio de un día de Perú como instante UTC.
const peruDayStart = (isoDate) => new Date(`${isoDate}T05:00:00.000Z`);
const pct = (part, total) => (total ? Math.round((part / total) * 1000) / 10 : 0);

export function createDashboardService({ prisma }) {
  return {
    async overview() {
      const today = todayInPeru();
      const from30 = addDays(today, -29);
      const thisWeekFrom = addDays(today, -6);
      const lastWeekFrom = addDays(today, -13);
      const from90 = peruDayStart(addDays(today, -89));
      const monthStart = peruDayStart(`${today.slice(0, 8)}01`);
      const active = { deletedAt: null };

      const [daily, byLevel, bySource, byStatus, last90, matriculated90, pendingPre, activeStudents, unassigned, hot, ai, levels] =
        await Promise.all([
          prisma.lead.findMany({ where: { ...active, createdAt: { gte: peruDayStart(from30) } }, select: { createdAt: true } }),
          prisma.lead.groupBy({ by: ['levelId'], where: { ...active, createdAt: { gte: from90 } }, _count: { _all: true } }),
          prisma.lead.groupBy({ by: ['source'], where: { ...active, createdAt: { gte: from90 } }, _count: { _all: true } }),
          prisma.lead.groupBy({ by: ['status'], where: active, _count: { _all: true } }),
          prisma.lead.count({ where: { ...active, createdAt: { gte: from90 } } }),
          prisma.lead.count({ where: { ...active, createdAt: { gte: from90 }, status: 'MATRICULADO' } }),
          prisma.preEnrollment.count({ where: { status: 'PENDIENTE' } }),
          prisma.enrollment.count({ where: { status: 'ACTIVA' } }),
          prisma.lead.count({ where: { ...active, status: 'NUEVO', assignedToId: null } }),
          prisma.lead.findMany({
            where: { ...active, aiPriority: 'ALTA', status: { in: ['NUEVO', 'CONTACTADO'] } },
            orderBy: { createdAt: 'desc' },
            take: 5,
            select: {
              id: true, fullName: true, status: true, source: true, aiSummary: true, createdAt: true,
              level: { select: { name: true } }, service: { select: { name: true } },
            },
          }),
          prisma.aiUsage.groupBy({
            by: ['feature'],
            where: { createdAt: { gte: monthStart } },
            _count: { _all: true },
            _sum: { inputTokens: true, outputTokens: true },
          }),
          prisma.level.findMany({ select: { id: true, name: true }, orderBy: { sortOrder: 'asc' } }),
        ]);

      // Serie diaria de 30 días (con días en cero).
      const perDay = new Map();
      for (const lead of daily) perDay.set(peruDay(lead.createdAt), (perDay.get(peruDay(lead.createdAt)) ?? 0) + 1);
      const leadsByDay = Array.from({ length: 30 }, (_, i) => {
        const date = addDays(from30, i);
        return { date, count: perDay.get(date) ?? 0 };
      });

      const inRange = (from, to) => leadsByDay.filter((d) => d.date >= from && d.date <= to).reduce((sum, d) => sum + d.count, 0);
      const thisWeek = inRange(thisWeekFrom, today);
      const lastWeek = inRange(lastWeekFrom, addDays(thisWeekFrom, -1));

      return {
        summary: {
          leadsThisWeek: thisWeek,
          leadsLastWeek: lastWeek,
          weeklyChange: lastWeek ? Math.round(((thisWeek - lastWeek) / lastWeek) * 100) : null,
          // De las solicitudes de los últimos 90 días, cuántas terminaron en matrícula.
          conversionRate: pct(matriculated90, last90),
          pendingPreEnrollments: pendingPre,
          activeStudents,
          unassignedNewLeads: unassigned,
        },
        leadsByDay,
        leadsByLevel: [
          ...levels.map((l) => ({ level: l.name, count: byLevel.find((g) => g.levelId === l.id)?._count._all ?? 0 })),
          ...byLevel.filter((g) => !g.levelId).map((g) => ({ level: 'Sin nivel', count: g._count._all })),
        ],
        leadsBySource: Object.entries(SOURCE_LABELS).map(([source, label]) => ({
          source,
          label,
          count: bySource.find((g) => g.source === source)?._count._all ?? 0,
        })),
        funnel: FUNNEL.map((status) => ({ status, count: byStatus.find((g) => g.status === status)?._count._all ?? 0 })),
        highPriority: hot.map((l) => ({
          id: l.id,
          fullName: l.fullName,
          status: l.status,
          source: l.source,
          level: l.level?.name ?? null,
          service: l.service?.name ?? null,
          aiSummary: l.aiSummary,
          createdAt: l.createdAt,
        })),
        aiUsageThisMonth: {
          requests: ai.reduce((sum, g) => sum + g._count._all, 0),
          tokens: ai.reduce((sum, g) => sum + (g._sum.inputTokens ?? 0) + (g._sum.outputTokens ?? 0), 0),
          byFeature: ai.map((g) => ({ feature: g.feature, requests: g._count._all })),
        },
      };
    },
  };
}
