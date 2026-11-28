// Registro de secciones: esquemas Zod ya construidos y definiciones públicas para el panel.
import { buildSchema } from './fields.js';
import { SECTION_DEFINITIONS, SECTION_KEYS } from './definitions.js';

export { SECTION_KEYS } from './definitions.js';
export { ICONS } from './fields.js';

const schemas = Object.fromEntries(
  SECTION_KEYS.map((key) => [key, buildSchema(SECTION_DEFINITIONS[key].fields)]),
);

export function isSectionKey(key) {
  return Object.hasOwn(SECTION_DEFINITIONS, key);
}

// Valida y limpia el contenido de una sección. Lanza ZodError si algo no cumple.
export function parseSectionContent(key, content) {
  return schemas[key].parse(content);
}

// Lo que el panel necesita para dibujar el formulario de una sección.
export function sectionDefinition(key) {
  const { label, description, fields, dataSource, kind } = SECTION_DEFINITIONS[key];
  return { key, label, description, fields, dataSource: dataSource ?? null, kind: kind ?? 'section' };
}

export function defaultSections() {
  return SECTION_KEYS.map((key, index) => ({
    key,
    isVisible: true,
    sortOrder: index,
    content: parseSectionContent(key, SECTION_DEFINITIONS[key].defaults),
  }));
}
