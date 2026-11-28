// Validadores reutilizables (reglas peruanas y de formularios).
import { z } from 'zod';

// Los formularios HTML envían "" cuando un campo opcional queda vacío: lo tratamos como "no enviado".
const emptyToUndefined = (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value);

export const uuid = z.string().uuid('Identificador inválido');

export const dni = z.string().trim().regex(/^\d{8}$/, 'El DNI debe tener 8 dígitos');

export const phonePe = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s+/g, ''))
  .pipe(z.string().regex(/^9\d{8}$/, 'El celular debe tener 9 dígitos y empezar con 9'));

export const personName = z
  .string()
  .trim()
  .min(2, 'Debe tener al menos 2 caracteres')
  .max(120, 'Máximo 120 caracteres');

export const email = z.string().trim().toLowerCase().email('Correo inválido').max(160);

export const optional = (schema) => z.preprocess(emptyToUndefined, schema.optional());

// El usuario debe aceptar expresamente el tratamiento de sus datos (Ley 29733).
export const consent = z.literal(true, { message: 'Debes aceptar el tratamiento de tus datos personales' });

// Fecha "AAAA-MM-DD" que no esté en el futuro.
export const pastDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (formato AAAA-MM-DD)')
  .transform((value) => new Date(`${value}T00:00:00.000Z`))
  .refine((date) => !Number.isNaN(date.getTime()) && date <= new Date(), 'Fecha inválida');
