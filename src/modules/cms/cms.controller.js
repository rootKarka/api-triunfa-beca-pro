// Controller del contenido público.
export function createCmsController(cmsService) {
  return {
    async getPublicContent(req, res) {
      const content = await cmsService.getPublicContent();
      // Caché corto: Next.js igual lo regenera bajo demanda cuando el admin publica cambios.
      res.set('Cache-Control', 'public, max-age=60');
      res.json({ data: content });
    },
  };
}
