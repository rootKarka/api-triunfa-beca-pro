// Controllers de solicitudes: públicos (formulario web) y del panel administrativo.
import { idempotencyKeySchema } from './leads.schemas.js';

export function createLeadsController({ leadsService, aiService }) {
  return {
    // ── Público ──
    async createPublic(req, res) {
      const { lead, created } = await leadsService.createFromPublicForm(
        req.valid.body,
        idempotencyKeySchema.parse(req.get('Idempotency-Key')),
      );
      // Al público no se le devuelven datos: solo la confirmación.
      res.status(created ? 201 : 200).json({
        data: { id: lead.id, message: '¡Gracias! Nos pondremos en contacto contigo muy pronto.' },
      });
    },

    // ── Panel ──
    async createAdmin(req, res) {
      const { lead } = await leadsService.createFromAdmin(req.valid.body);
      res.status(201).json({ data: await leadsService.getById(lead.id) });
    },

    async list(req, res) {
      const { items, meta } = await leadsService.list(req.valid.query);
      res.json({ data: items, meta });
    },

    async getById(req, res) {
      res.json({ data: await leadsService.getById(req.valid.params.id) });
    },

    async changeStatus(req, res) {
      res.json({ data: await leadsService.changeStatus(req.valid.params.id, req.valid.body, req.user) });
    },

    async assign(req, res) {
      res.json({ data: await leadsService.assign(req.valid.params.id, req.valid.body, req.user) });
    },

    async addActivity(req, res) {
      const activity = await leadsService.addActivity(req.valid.params.id, req.valid.body, req.user);
      res.status(201).json({ data: activity });
    },

    async classifyWithAi(req, res) {
      const result = await aiService.classifyLead(req.valid.params.id, { userId: req.user.id });
      res.json({ data: result });
    },

    async whatsappDraft(req, res) {
      const agent = { id: req.user.id, fullName: req.user.fullName };
      res.json({ data: await aiService.draftWhatsappReply(req.valid.params.id, agent) });
    },
  };
}
