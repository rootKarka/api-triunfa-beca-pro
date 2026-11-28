// Controllers del panel de contenido (solo ADMIN).
import { AppError, badRequest } from '../../shared/errors.js';
import { createUploadSignature, deleteImage, isCloudinaryConfigured } from '../../infra/storage/cloudinary.js';

const cloudinaryMissing = () =>
  new AppError(503, 'STORAGE_NOT_CONFIGURED', 'La subida de fotos no está configurada. Pega el link de la imagen.');

export function createCmsAdminController(cmsService) {
  return {
    // ── Secciones ──
    async listSections(req, res) {
      res.json({ data: await cmsService.listSections() });
    },
    async getSection(req, res) {
      res.json({ data: await cmsService.getSection(req.valid.params.key) });
    },
    async updateSection(req, res) {
      const { key } = req.valid.params;
      res.json({ data: await cmsService.updateSectionContent(key, req.valid.body.content, req.user) });
    },
    async setSectionVisibility(req, res) {
      const { key } = req.valid.params;
      res.json({ data: await cmsService.setSectionVisibility(key, req.valid.body.isVisible, req.user) });
    },
    async reorderSections(req, res) {
      res.json({ data: await cmsService.reorderSections(req.valid.body.keys, req.user) });
    },

    // ── Entidades: devuelve un controller por entidad ──
    entity(entity) {
      return {
        list: async (req, res) => res.json({ data: await cmsService.list(entity, req.valid.query) }),
        create: async (req, res) => res.status(201).json({ data: await cmsService.create(entity, req.body ?? {}) }),
        update: async (req, res) => {
          if (!req.body || Object.keys(req.body).length === 0) throw badRequest('No se envió ningún cambio');
          res.json({ data: await cmsService.update(entity, req.valid.params.id, req.body) });
        },
        remove: async (req, res) => {
          await cmsService.remove(entity, req.valid.params.id);
          res.status(204).end();
        },
        reorder: async (req, res) => res.json({ data: await cmsService.reorder(entity, req.valid.body.ids) }),
      };
    },

    // ── Ajustes ──
    async getSettings(req, res) {
      res.json({ data: await cmsService.getSettings() });
    },
    async saveSettings(req, res) {
      res.json({ data: await cmsService.saveSettings(req.valid.body) });
    },

    // ── Fotos (Cloudinary) ──
    async mediaSignature(req, res) {
      if (!isCloudinaryConfigured()) throw cloudinaryMissing();
      res.json({ data: createUploadSignature(req.valid.body.folder) });
    },
    async deleteMedia(req, res) {
      if (!isCloudinaryConfigured()) throw cloudinaryMissing();
      const result = await deleteImage(req.valid.body.publicId);
      res.json({ data: result });
    },
  };
}
