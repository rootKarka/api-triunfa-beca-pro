// DTOs de pre-matrícula. El formulario web tiene 3 pasos: estudiante, información académica y apoderado.
import { z } from 'zod';
import { consent, dni, email, optional, pastDate, personName, phonePe, uuid } from '../../shared/validators.js';
import { paginationQuery } from '../../shared/pagination.js';

const shortName = personName.max(60, 'Máximo 60 caracteres');

export const createPreEnrollmentSchema = z.object({
  student: z.object({
    firstName: shortName,
    lastNameFather: shortName,
    lastNameMother: shortName,
    dni,
    birthDate: pastDate.refine((date) => date.getUTCFullYear() >= 1960, 'Fecha de nacimiento inválida'),
    phone: phonePe,
    email,
  }),
  academic: z.object({
    levelId: uuid,
    gradeId: uuid,
    serviceId: uuid,
    shiftId: uuid,
  }),
  guardian: z.object({
    fullName: personName,
    dni,
    phone: phonePe,
    email: optional(email),
  }),
  consent,
});

// Registrada por el personal en nombre de la familia (el consentimiento se da en persona o por WhatsApp).
export const createFromLeadSchema = createPreEnrollmentSchema.omit({ consent: true });
export const leadIdParams = z.object({ leadId: uuid });

export const PRE_ENROLLMENT_STATUSES = ['PENDIENTE', 'APROBADA', 'RECHAZADA'];

export const listPreEnrollmentsQuery = paginationQuery.extend({
  status: optional(z.enum(PRE_ENROLLMENT_STATUSES)),
  q: optional(z.string().trim().max(80)),
});

export const preEnrollmentIdParams = z.object({ id: uuid });

export const rejectSchema = z.object({
  reason: z.string().trim().min(5, 'Explica brevemente el motivo').max(500),
});
