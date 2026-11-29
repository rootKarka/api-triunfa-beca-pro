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

// El DESTINO de los botones es parte de la estructura de la página, no del contenido:
// siempre se usa el definido en definitions.js (el panel solo permite cambiar el texto).
// Así ningún botón puede quedar apuntando a una sección que no existe.
function fixedHrefs(key) {
  const { fields, defaults } = SECTION_DEFINITIONS[key];
  return Object.fromEntries(
    Object.entries(fields)
      .filter(([name, field]) => field.type === 'button' && defaults?.[name]?.href)
      .map(([name]) => [name, defaults[name].href]),
  );
}

function lockButtonLinks(key, content) {
  if (!content || typeof content !== 'object') return content;
  const locked = { ...content };
  for (const [name, href] of Object.entries(fixedHrefs(key))) {
    const value = locked[name];
    // Botón opcional sin texto = sin botón.
    if (value && typeof value === 'object' && String(value.label ?? '').trim()) locked[name] = { ...value, href };
    else if (value && typeof value === 'object') locked[name] = SECTION_DEFINITIONS[key].fields[name].required ? { ...value, href } : null;
  }
  return locked;
}

// Valida y limpia el contenido de una sección. Lanza ZodError si algo no cumple.
export function parseSectionContent(key, content) {
  return schemas[key].parse(lockButtonLinks(key, content));
}

// Lo que el panel necesita para dibujar el formulario de una sección.
export function sectionDefinition(key) {
  const { label, description, fields, dataSource, kind } = SECTION_DEFINITIONS[key];
  // Los botones viajan con su destino fijo para que el panel lo muestre (sin poder editarlo).
  const hrefs = fixedHrefs(key);
  const withFixed = Object.fromEntries(
    Object.entries(fields).map(([name, field]) => [name, hrefs[name] ? { ...field, fixedHref: hrefs[name] } : field]),
  );
  return { key, label, description, fields: withFixed, dataSource: dataSource ?? null, kind: kind ?? 'section' };
}

export function defaultSections() {
  return SECTION_KEYS.map((key, index) => ({
    key,
    isVisible: true,
    sortOrder: index,
    content: parseSectionContent(key, SECTION_DEFINITIONS[key].defaults),
  }));
}
