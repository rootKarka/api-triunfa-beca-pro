// Rutas del panel de contenido. Se montan en /api/v1/admin/cms (solo ADMIN).
import { Router } from 'express';
import { validate } from '../../shared/middlewares/validate.js';
import { cmsService } from './index.js';
import { createCmsAdminController } from './cms.admin.controller.js';
import { ENTITIES } from './cms.repository.js';
import {
  SETTINGS_SCHEMA,
  deleteMediaBody,
  entityIdParams,
  entityListQuery,
  reorderBody,
  sectionContentBody,
  sectionKeyParams,
  sectionVisibilityBody,
  sectionsOrderBody,
  signatureBody,
} from './cms.schemas.js';

const controller = createCmsAdminController(cmsService);

export const cmsAdminRouter = Router();

// ── Secciones de la página ──
// GET  /sections                 → todas, con su definición (campos) para dibujar el formulario
// PUT  /sections/order           → { keys: [...] } nuevo orden
// GET  /sections/:key
// PUT  /sections/:key            → { content: {...} } validado con el esquema de la sección
// PATCH /sections/:key           → { isVisible }
cmsAdminRouter.get('/sections', controller.listSections);
cmsAdminRouter.put('/sections/order', validate({ body: sectionsOrderBody }), controller.reorderSections);
cmsAdminRouter.get('/sections/:key', validate({ params: sectionKeyParams }), controller.getSection);
cmsAdminRouter.put('/sections/:key', validate({ params: sectionKeyParams, body: sectionContentBody }), controller.updateSection);
cmsAdminRouter.patch('/sections/:key', validate({ params: sectionKeyParams, body: sectionVisibilityBody }), controller.setSectionVisibility);

// ── Entidades: levels, grades, services, shifts, workshops, admittedStudents, faqs ──
// GET /:entity  ·  POST /:entity  ·  PUT /:entity/order { ids }  ·  PATCH /:entity/:id  ·  DELETE /:entity/:id
// El body de POST/PATCH lo valida el service con el esquema de cada entidad.
for (const entity of Object.keys(ENTITIES)) {
  const c = controller.entity(entity);
  const byId = validate({ params: entityIdParams });
  cmsAdminRouter.get(`/${entity}`, validate({ query: entityListQuery }), c.list);
  cmsAdminRouter.post(`/${entity}`, c.create);
  cmsAdminRouter.put(`/${entity}/order`, validate({ body: reorderBody }), c.reorder);
  cmsAdminRouter.patch(`/${entity}/:id`, byId, c.update);
  cmsAdminRouter.delete(`/${entity}/:id`, byId, c.remove);
}

// ── Datos de contacto y redes ──
cmsAdminRouter.get('/settings', controller.getSettings);
cmsAdminRouter.put('/settings', validate({ body: SETTINGS_SCHEMA }), controller.saveSettings);

// ── Fotos ──
cmsAdminRouter.post('/media/signature', validate({ body: signatureBody }), controller.mediaSignature);
cmsAdminRouter.post('/media/delete', validate({ body: deleteMediaBody }), controller.deleteMedia);
