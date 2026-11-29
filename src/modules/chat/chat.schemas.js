// DTOs del asistente de la web.
import { z } from 'zod';
import { consent, optional, personName, phonePe, uuid } from '../../shared/validators.js';

export const chatMessageSchema = z.object({
  sessionId: optional(uuid),
  message: z.string().trim().min(1, 'Escribe un mensaje').max(500, 'Máximo 500 caracteres'),
});

export const chatLeadSchema = z.object({
  sessionId: uuid,
  fullName: personName,
  phone: phonePe,
  levelId: optional(uuid).nullable(),
  serviceId: optional(uuid).nullable(),
  consent,
});
