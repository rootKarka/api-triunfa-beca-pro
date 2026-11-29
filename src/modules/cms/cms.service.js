// Reglas del contenido de la web: lectura pública y edición desde el panel.
// Toda escritura publica CONTENT_CHANGED → la web pública se regenera sola.
import { badRequest, notFound } from '../../shared/errors.js';
import { DomainEvents, publish } from '../../shared/events.js';
import { ENTITY_SCHEMAS, assertEntityRules } from './cms.schemas.js';
import { SECTION_KEYS, defaultSections, parseSectionContent, sectionDefinition } from './sections/index.js';

const contentChanged = (what) => publish(DomainEvents.CONTENT_CHANGED, { what });

// En una edición parcial, solo se aplican los campos que realmente envió el panel
// (así los valores por defecto del esquema no pisan datos existentes).
function onlySentFields(parsed, input) {
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => Object.hasOwn(input, key)));
}

// Une lo guardado en la base con las definiciones: si una sección aún no existe en la base,
// se usa su contenido por defecto. Así la web nunca se queda sin una sección.
function mergeSections(rows) {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const defaults = new Map(defaultSections().map((section) => [section.key, section]));
  return SECTION_KEYS.map((key) => {
    const row = byKey.get(key) ?? defaults.get(key);
    return { ...row, definition: sectionDefinition(key) };
  }).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function createCmsService({ cmsRepository }) {
  const service = {
    // ─────────────── Público ───────────────
    async getPublicContent() {
      const content = await cmsRepository.getPublishedContent();
      const settings = Object.fromEntries(content.settings.map(({ key, value }) => [key, value]));
      const merged = mergeSections(content.sections);

      const sections = merged
        .filter((s) => s.definition.kind === 'section' && s.isVisible)
        .map((s) => ({ key: s.key, dataSource: s.definition.dataSource, content: s.content }));
      const seo = merged.find((s) => s.key === 'seo')?.content ?? null;
      // El asistente es un widget: si el admin lo oculta, la web no muestra la burbuja de chat.
      const assistantRow = merged.find((s) => s.key === 'asistente');
      const assistant = assistantRow?.isVisible ? assistantRow.content : null;

      return { ...content, settings, sections, seo, assistant };
    },

    // ─────────────── Secciones (panel) ───────────────
    async listSections() {
      const rows = await cmsRepository.listSections();
      return mergeSections(rows).map(({ key, isVisible, sortOrder, content, updatedAt, definition }) => ({
        ...definition,
        key,
        isVisible,
        sortOrder,
        content,
        updatedAt: updatedAt ?? null,
      }));
    },

    async getSection(key) {
      const sections = await service.listSections();
      return sections.find((s) => s.key === key);
    },

    async updateSectionContent(key, content, user) {
      const clean = parseSectionContent(key, content);
      const sortOrder = SECTION_KEYS.indexOf(key);
      await cmsRepository.upsertSection(key, { content: clean, sortOrder, updatedById: user.id });
      contentChanged(`section:${key}`);
      return service.getSection(key);
    },

    async setSectionVisibility(key, isVisible, user) {
      if (sectionDefinition(key).kind === 'meta') throw badRequest('Esta sección no se puede ocultar');
      const existing = (await service.listSections()).find((s) => s.key === key);
      await cmsRepository.upsertSection(key, {
        content: existing.content,
        isVisible,
        sortOrder: existing.sortOrder,
        updatedById: user.id,
      });
      contentChanged(`section:${key}`);
      return service.getSection(key);
    },

    async reorderSections(keys, user) {
      if (new Set(keys).size !== keys.length) throw badRequest('Hay secciones repetidas en el orden');
      // Asegura que todas existan en la base antes de ordenarlas.
      const current = await service.listSections();
      for (const section of current) {
        await cmsRepository.upsertSection(section.key, {
          content: section.content,
          isVisible: section.isVisible,
          sortOrder: section.sortOrder,
          updatedById: user.id,
        });
      }
      const rest = current.map((s) => s.key).filter((key) => !keys.includes(key));
      await cmsRepository.reorderSections([...keys, ...rest], user.id);
      contentChanged('sections:order');
      return service.listSections();
    },

    // ─────────────── Entidades (panel) ───────────────
    list(entity, query = {}) {
      const where = entity === 'grades' && query.levelId ? { levelId: query.levelId } : {};
      return cmsRepository.list(entity, where);
    },

    async create(entity, input) {
      const data = ENTITY_SCHEMAS[entity].parse(input);
      assertEntityRules(entity, data);
      if (entity === 'grades' && !(await cmsRepository.levelExists(data.levelId))) {
        throw badRequest('El nivel indicado no existe');
      }
      const created = await cmsRepository.create(entity, data);
      contentChanged(entity);
      return created;
    },

    async update(entity, id, input) {
      const existing = await cmsRepository.findById(entity, id);
      if (!existing) throw notFound();
      const data = onlySentFields(ENTITY_SCHEMAS[entity].partial().parse(input), input);
      assertEntityRules(entity, { ...existing, ...data });
      const updated = await cmsRepository.update(entity, id, data);
      contentChanged(entity);
      return updated;
    },

    async remove(entity, id) {
      if (!(await cmsRepository.findById(entity, id))) throw notFound();
      await cmsRepository.remove(entity, id); // si está en uso, Prisma lanza P2003 → 409
      contentChanged(entity);
    },

    async reorder(entity, ids) {
      await cmsRepository.reorder(entity, ids);
      contentChanged(entity);
      return cmsRepository.list(entity);
    },

    // ─────────────── Ajustes ───────────────
    async getSettings() {
      const rows = await cmsRepository.listSettings();
      return Object.fromEntries(rows.map(({ key, value }) => [key, value]));
    },

    async saveSettings(values) {
      await cmsRepository.saveSettings(Object.entries(values));
      contentChanged('settings');
      return service.getSettings();
    },
  };
  return service;
}
