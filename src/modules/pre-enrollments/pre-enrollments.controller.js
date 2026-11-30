// Controllers de pre-matrícula: formulario público y revisión en el panel.
export function createPreEnrollmentsController(service) {
  return {
    async createPublic(req, res) {
      const preEnrollment = await service.createFromPublicForm(req.valid.body);
      res.status(201).json({
        data: {
          id: preEnrollment.id,
          message: '¡Recibimos tu pre-matrícula! Nuestro equipo te contactará para confirmar los datos.',
        },
      });
    },

    async list(req, res) {
      const { items, meta } = await service.list(req.valid.query);
      res.json({ data: items, meta });
    },

    async getById(req, res) {
      res.json({ data: await service.getById(req.valid.params.id) });
    },

    async approve(req, res) {
      const result = await service.approve(req.valid.params.id, req.user);
      res.json({
        data: {
          ...result,
          message: result.credentials.length
            ? 'Matrícula creada. Entrega estas contraseñas temporales a la familia: no se volverán a mostrar.'
            : 'Matrícula creada. El alumno y el apoderado ya tenían usuario.',
        },
      });
    },

    async createFromLead(req, res) {
      const preEnrollment = await service.createFromLead(req.valid.params.leadId, req.valid.body, req.user);
      res.status(201).json({ data: await service.getById(preEnrollment.id) });
    },

    async reject(req, res) {
      res.json({ data: await service.reject(req.valid.params.id, req.valid.body, req.user) });
    },
  };
}
