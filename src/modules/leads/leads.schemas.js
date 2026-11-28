// DTOs del módulo de solicitudes de información (leads).
import { z } from 'zod';
import { consent, dni, email, optional, personName, phonePe, uuid } from '../../shared/validators.js';
import { paginationQuery } from '../../shared/pagination.js';
import { LEAD_STATUSES } from './leads.state.js';

export const LEAD_SOURCES = ['FORMULARIO_WEB', 'CHATBOT', 'WHATSAPP', 'PRESENCIAL'];
export const AI_PRIORITIES = ['ALTA', 'MEDIA', 'BAJA'];

// Formulario público "¿Quieres más información?"
export const createLeadSchema = z.object({
  fullName: personName,
  dni: optional(dni),
  phone: phonePe,
  email: optional(email),
  levelId: optional(uuid),
  serviceId: optional(uuid),
  message: optional(z.string().trim().max(1000, 'Máximo 1000 caracteres')),
  consent,
});

// Registro manual desde el panel (ej. alguien que llegó presencialmente o escribió por WhatsApp).
export const createLeadAdminSchema = createLeadSchema.omit({ consent: true }).extend({
  source: z.enum(LEAD_SOURCES).default('PRESENCIAL'),
});

export const idempotencyKeySchema = optional(z.string().trim().min(8).max(100));

export const listLeadsQuery = paginationQuery.extend({
  status: optional(z.enum(LEAD_STATUSES)),
  source: optional(z.enum(LEAD_SOURCES)),
  priority: optional(z.enum(AI_PRIORITIES)),
  levelId: optional(uuid),
  assignedToId: optional(z.union([uuid, z.literal('none')])),
  q: optional(z.string().trim().max(80)),
  sort: z.enum(['-createdAt', 'createdAt', 'priority']).default('-createdAt'),
});

export const leadIdParams = z.object({ id: uuid });

export const changeStatusSchema = z
  .object({
    status: z.enum(LEAD_STATUSES),
    note: optional(z.string().trim().max(500)),
  })
  .refine((value) => value.status !== 'PERDIDO' || Boolean(value.note), {
    message: 'Indica el motivo por el que se perdió la solicitud',
    path: ['note'],
  });

export const assignSchema = z.object({
  assignedToId: uuid.nullable(),
});

export const activitySchema = z.object({
  type: z.enum(['NOTE', 'CALL', 'WHATSAPP']),
  note: z.string().trim().min(1, 'Escribe una nota').max(1000),
});
