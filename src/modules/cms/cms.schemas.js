// DTOs del panel de contenido (CMS).
import { z } from 'zod';
import { optional, uuid } from '../../shared/validators.js';
import { ICONS, SECTION_KEYS } from './sections/index.js';

const httpsUrl = z.string().trim().url('URL inválida').max(500).refine((v) => v.startsWith('https://'), 'Debe empezar con https://');
const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Solo minúsculas, números y guiones').max(60);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (formato HH:MM)');
const sortOrder = z.coerce.number().int().min(0).max(999);

// ── Secciones ──
export const sectionKeyParams = z.object({ key: z.enum(SECTION_KEYS, { message: 'Sección inexistente' }) });
export const sectionContentBody = z.object({ content: z.record(z.string(), z.unknown()) });
export const sectionVisibilityBody = z.object({ isVisible: z.boolean() });
export const sectionsOrderBody = z.object({ keys: z.array(z.enum(SECTION_KEYS)).min(1) });

// ── Entidades editables (crear = todos los obligatorios; editar = parcial) ──
export const ENTITY_SCHEMAS = {
  levels: z.object({
    slug,
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().min(5).max(300),
    icon: optional(z.enum(ICONS, { message: 'Ícono no válido' })).nullable(),
    imageUrl: optional(httpsUrl).nullable(),
    sortOrder: sortOrder.default(0),
    isActive: z.boolean().default(true),
  }),
  grades: z.object({
    levelId: uuid,
    name: z.string().trim().min(1).max(60),
    sortOrder: sortOrder.default(0),
    isActive: z.boolean().default(true),
  }),
  services: z.object({
    slug,
    name: z.string().trim().min(2).max(80),
    description: optional(z.string().trim().max(300)).nullable(),
    sortOrder: sortOrder.default(0),
    isActive: z.boolean().default(true),
  }),
  shifts: z
    .object({
      slug,
      name: z.string().trim().min(2).max(40),
      days: z.string().trim().min(2).max(60),
      startTime: time,
      endTime: time,
      sortOrder: sortOrder.default(0),
      isActive: z.boolean().default(true),
    }),
  workshops: z.object({
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().min(5).max(200),
    imageUrl: optional(httpsUrl).nullable(),
    schedule: z.string().trim().min(2).max(60).default('Sábados'),
    sortOrder: sortOrder.default(0),
    isPublished: z.boolean().default(true),
  }),
  admittedStudents: z.object({
    fullName: z.string().trim().min(2).max(100),
    university: z.string().trim().min(2).max(100),
    career: z.string().trim().min(2).max(100),
    year: z.coerce.number().int().min(2000).max(2100),
    photoUrl: optional(httpsUrl).nullable(),
    quote: optional(z.string().trim().max(200)).nullable(),
    sortOrder: sortOrder.default(0),
    isPublished: z.boolean().default(true),
  }),
  faqs: z.object({
    question: z.string().trim().min(5).max(200),
    answer: z.string().trim().min(5).max(1000),
    sortOrder: sortOrder.default(0),
    isPublished: z.boolean().default(true),
  }),
};

// Reglas que cruzan campos y deben cumplirse también al editar.
export function assertEntityRules(entity, data) {
  if (entity === 'shifts' && data.startTime && data.endTime && data.startTime >= data.endTime) {
    throw new z.ZodError([
      { code: 'custom', path: ['endTime'], message: 'La hora de fin debe ser posterior a la de inicio', input: data.endTime },
    ]);
  }
}

export const entityIdParams = z.object({ id: uuid });
export const reorderBody = z.object({ ids: z.array(uuid).min(1).max(200) });
export const entityListQuery = z.object({
  levelId: optional(uuid),
});

// ── Datos de contacto y redes ──
// Un valor vacío ("") borra el dato.
const clearable = (schema) => z.union([z.literal(''), schema]);

export const SETTINGS_SCHEMA = z
  .object({
    phone: clearable(z.string().trim().max(20)),
    whatsapp: clearable(z.string().trim().regex(/^\d{9,15}$/, 'Solo números con código de país, ej. 51947377284')),
    email: clearable(z.string().trim().toLowerCase().email('Correo inválido')),
    address: clearable(z.string().trim().max(150)),
    addressReference: clearable(z.string().trim().max(150)),
    city: clearable(z.string().trim().max(80)),
    slogan: clearable(z.string().trim().max(120)),
    facebookUrl: clearable(httpsUrl),
    instagramUrl: clearable(httpsUrl),
    tiktokUrl: clearable(httpsUrl),
    mapsUrl: clearable(httpsUrl),
  })
  .partial()
  .strict();

// ── Fotos ──
export const MEDIA_FOLDERS = ['secciones', 'talleres', 'ingresantes', 'niveles', 'general'];
export const signatureBody = z.object({ folder: z.enum(MEDIA_FOLDERS).default('general') });
export const deleteMediaBody = z.object({
  publicId: z.string().trim().regex(/^triunfa-beca\/[\w\-/]+$/, 'Solo se pueden borrar fotos de la carpeta triunfa-beca'),
});
