// Mini-lenguaje para describir los campos editables de cada sección.
// De UNA sola definición salen dos cosas:
//   1. El esquema Zod que valida lo que guarda el panel (buildSchema).
//   2. La descripción que el panel usa para dibujar el formulario de edición (se envía tal cual como JSON).
import { z } from 'zod';

// Íconos permitidos (nombres de lucide-react, la librería de íconos que usa la web).
export const ICONS = [
  'book-open-check', 'heart-handshake', 'target', 'trophy', 'graduation-cap', 'school', 'library',
  'blocks', 'pencil-ruler', 'calculator', 'brain', 'lightbulb', 'sparkles', 'file-text', 'users',
  'user-check', 'award', 'star', 'puzzle', 'palette', 'music', 'dumbbell', 'volleyball', 'crown',
  'sun', 'moon', 'clock', 'calendar', 'map-pin', 'phone', 'mail', 'message-circle', 'shield-check',
];

// Constructores de campos (lo que se escribe en definitions.js).
export const text = (label, { max = 120, required = true, placeholder } = {}) =>
  ({ type: 'text', label, max, required, placeholder });

export const textarea = (label, { max = 600, required = true, placeholder } = {}) =>
  ({ type: 'textarea', label, max, required, placeholder });

export const image = (label, { required = false } = {}) => ({ type: 'image', label, required });

export const button = (label, { required = true } = {}) => ({ type: 'button', label, required });

export const icon = (label, { required = true } = {}) => ({ type: 'icon', label, required, options: ICONS });

export const url = (label, { required = false, placeholder } = {}) => ({ type: 'url', label, required, placeholder });

export const list = (label, { itemLabel, min = 0, max = 6, fields }) =>
  ({ type: 'list', label, itemLabel, min, max, fields });

// ───────────── Traducción de cada tipo de campo a Zod ─────────────

const emptyToUndefined = (value) =>
  value === null || (typeof value === 'string' && value.trim() === '') ? undefined : value;

// Enlaces permitidos en botones: ancla de la misma página (#informes), ruta interna (/beca-18),
// https, WhatsApp o teléfono. Nunca "javascript:" ni otros esquemas peligrosos.
const href = z
  .string()
  .trim()
  .max(300)
  .regex(/^(#[\w-]+|\/[\w\-/#?=&]*|https:\/\/\S+|tel:\+?\d+|mailto:\S+)$/, 'Enlace inválido (usa #seccion, /ruta o https://...)');

const httpsUrl = z.string().trim().url('URL inválida').max(500).refine((v) => v.startsWith('https://'), 'Debe empezar con https://');

const imageValue = z.object({
  url: httpsUrl,
  alt: z.string().trim().max(150).default(''), // texto alternativo: accesibilidad y SEO
  publicId: z.string().max(200).optional(), // id en Cloudinary (si se subió por el panel)
});

const buttonValue = z.object({
  label: z.string().trim().min(1, 'El botón necesita un texto').max(40),
  href,
});

function fieldToZod(field) {
  let schema;
  switch (field.type) {
    case 'text':
    case 'textarea':
      schema = z.string().trim().min(1, `${field.label} es obligatorio`).max(field.max);
      break;
    case 'image':
      schema = imageValue;
      break;
    case 'button':
      schema = buttonValue;
      break;
    case 'icon':
      schema = z.enum(ICONS, { message: 'Ícono no válido' });
      break;
    case 'url':
      schema = httpsUrl;
      break;
    case 'list':
      schema = z
        .array(buildSchema(field.fields))
        .min(field.min, `${field.label}: mínimo ${field.min}`)
        .max(field.max, `${field.label}: máximo ${field.max}`);
      return schema; // las listas siempre existen (pueden estar vacías si min = 0)
    default:
      throw new Error(`Tipo de campo desconocido: ${field.type}`);
  }
  return field.required ? schema : z.preprocess(emptyToUndefined, schema.optional());
}

export function buildSchema(fields) {
  const shape = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, fieldToZod(field)]));
  // strict: rechaza campos que no estén definidos (evita guardar basura en el JSON).
  return z.object(shape).strict();
}
