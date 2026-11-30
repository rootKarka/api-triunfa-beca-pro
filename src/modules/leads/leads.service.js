// Reglas de negocio de las solicitudes de información.
import { badRequest, notFound } from '../../shared/errors.js';
import { DomainEvents, publish } from '../../shared/events.js';
import { pageMeta, toPrismaPage } from '../../shared/pagination.js';
import { canTransitionManually, manualTransitions, SYSTEM_ONLY_STATUSES } from './leads.state.js';

const SORTS = {
  '-createdAt': [{ createdAt: 'desc' }],
  createdAt: [{ createdAt: 'asc' }],
  // ALTA → MEDIA → BAJA → sin clasificar; a igual prioridad, el más reciente primero.
  priority: [{ aiPriority: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
};

export function createLeadsService({ leadsRepository, usersRepository, catalogService }) {
  async function getOrFail(id) {
    const lead = await leadsRepository.findById(id);
    if (!lead) throw notFound('Solicitud no encontrada');
    return lead;
  }

  async function getById(id) {
    const lead = await getOrFail(id);
    return { ...lead, allowedTransitions: manualTransitions(lead.status) };
  }

  async function create(input, { source, idempotencyKey } = {}) {
    // Idempotencia: si el mismo formulario llega dos veces (doble clic, reintento), no se duplica.
    if (idempotencyKey) {
      const existing = await leadsRepository.findByIdempotencyKey(idempotencyKey);
      if (existing) return { lead: existing, created: false };
    }

    await catalogService.assertLevelAndService(input);

    const lead = await leadsRepository.create({
      fullName: input.fullName,
      dni: input.dni,
      phone: input.phone,
      email: input.email,
      message: input.message,
      levelId: input.levelId,
      serviceId: input.serviceId,
      source,
      consentAt: new Date(),
      idempotencyKey,
    });

    publish(DomainEvents.LEAD_CREATED, { leadId: lead.id });
    return { lead, created: true };
  }

  return {
    createFromPublicForm(input, idempotencyKey) {
      return create(input, { source: 'FORMULARIO_WEB', idempotencyKey });
    },

    // El visitante confirmó sus datos y aceptó el tratamiento en el chat. Una sola solicitud por conversación.
    createFromChatbot(input, { sessionId }) {
      return create(input, { source: 'CHATBOT', idempotencyKey: `chat-${sessionId}` });
    },

    createFromAdmin(input) {
      // Registrado por el personal en nombre del interesado, que dio su consentimiento en persona o por WhatsApp.
      return create(input, { source: input.source });
    },

    async list(query) {
      const where = { deletedAt: null };
      if (query.status) where.status = query.status;
      if (query.source) where.source = query.source;
      if (query.priority) where.aiPriority = query.priority;
      if (query.levelId) where.levelId = query.levelId;
      if (query.assignedToId) where.assignedToId = query.assignedToId === 'none' ? null : query.assignedToId;
      if (query.q) {
        where.OR = [
          { fullName: { contains: query.q, mode: 'insensitive' } },
          { phone: { contains: query.q } },
          { dni: { contains: query.q } },
          { email: { contains: query.q, mode: 'insensitive' } },
        ];
      }

      const { items, total } = await leadsRepository.list({
        where,
        orderBy: SORTS[query.sort],
        ...toPrismaPage(query),
      });
      return { items, meta: pageMeta(query, total) };
    },

    getById,

    async changeStatus(id, { status, note }, user) {
      const lead = await getOrFail(id);

      if (SYSTEM_ONLY_STATUSES.includes(status)) {
        throw badRequest(
          status === 'PRE_MATRICULADO'
            ? 'Para pre-matricular, registra la pre-matrícula con los datos del alumno desde la ficha de la solicitud.'
            : 'La solicitud pasa a Matriculada sola cuando se aprueba su pre-matrícula.',
          { allowed: manualTransitions(lead.status) },
        );
      }
      if (!canTransitionManually(lead.status, status)) {
        throw badRequest(`No se puede pasar de ${lead.status} a ${status}`, { allowed: manualTransitions(lead.status) });
      }

      await leadsRepository.changeStatus(id, {
        fromStatus: lead.status,
        toStatus: status,
        note,
        userId: user.id,
        // Si nadie la tenía asignada, se la queda quien la está trabajando.
        assignToUserId: lead.assignedToId ? undefined : user.id,
      });
      return getById(id);
    },

    async assign(id, { assignedToId }, user) {
      await getOrFail(id);
      let note = 'Solicitud sin asignar';
      if (assignedToId) {
        const assignee = await usersRepository.findActiveStaff(assignedToId, ['ADMIN', 'ASESOR']);
        if (!assignee) throw badRequest('La persona seleccionada no es una asesora activa');
        note = `Asignada a ${assignee.fullName}`;
      }
      await leadsRepository.assign(id, { assignedToId, userId: user.id, note });
      return getById(id);
    },

    async addActivity(id, { type, note }, user) {
      await getOrFail(id);
      return leadsRepository.addActivity({ leadId: id, userId: user.id, type, note });
    },
  };
}
