// Reglas del contenido público. Por ahora: dar forma a los datos para la web.
export function createCmsService({ cmsRepository }) {
  return {
    async getPublicContent() {
      const content = await cmsRepository.getPublishedContent();
      // Los ajustes llegan como filas clave-valor; la web los quiere como objeto.
      const settings = Object.fromEntries(content.settings.map(({ key, value }) => [key, value]));
      return { ...content, settings };
    },
  };
}
