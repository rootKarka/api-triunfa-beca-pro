// Casos de uso de IA. Todos pasan por run(), que llama al proveedor, registra el consumo
// y traduce los fallos del proveedor a errores HTTP claros. La IA nunca tumba la API.
import { z } from 'zod';
import { AppError, notFound } from '../../shared/errors.js';
import { LlmError } from '../../infra/llm/llm-provider.js';
import {
  classifyLeadJsonSchema,
  classifyLeadMock,
  classifyLeadSystem,
  classifyLeadUserMessage,
  whatsappDraftMock,
  whatsappDraftSystem,
  whatsappDraftUserMessage,
} from './ai.prompts.js';

const classificationSchema = z.object({
  priority: z.enum(['ALTA', 'MEDIA', 'BAJA']),
  summary: z.string().trim().min(1).transform((s) => s.slice(0, 200)),
  nextAction: z.string().trim().min(1).transform((s) => s.slice(0, 200)),
});

// Algunos modelos envuelven el JSON en ```json ... ```: se limpia antes de parsear.
function parseJson(text) {
  const clean = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return JSON.parse(clean);
}

function toHttpError(error) {
  if (error instanceof LlmError) {
    if (error.code === 'RATE_LIMITED') {
      return new AppError(503, 'AI_RATE_LIMITED', 'La IA alcanzó su límite de uso. Intenta en un minuto.');
    }
    if (error.code === 'TIMEOUT') return new AppError(504, 'AI_TIMEOUT', 'La IA tardó demasiado. Intenta nuevamente.');
    if (error.code === 'BLOCKED') return new AppError(422, 'AI_BLOCKED', 'La IA no pudo responder a este contenido.');
    return new AppError(502, 'AI_UNAVAILABLE', 'El servicio de IA no está disponible en este momento.');
  }
  return error;
}

export function createAiService({ llm, aiRepository, leadsRepository, cmsService, logger }) {
  async function run({ feature, userId, ...params }) {
    try {
      const result = await llm.complete(params);
      await aiRepository.recordUsage({ userId, feature, model: result.model, ...result.usage });
      return result.text;
    } catch (error) {
      logger.warn({ err: error, feature }, 'Fallo en llamada a IA');
      throw toHttpError(error);
    }
  }

  async function getLeadOrFail(leadId) {
    const lead = await leadsRepository.findForAi(leadId);
    if (!lead) throw notFound('Solicitud no encontrada');
    return lead;
  }

  return {
    // Prioridad + resumen + siguiente acción. Se ejecuta sola al crear un lead (evento) o a pedido.
    async classifyLead(leadId, { userId } = {}) {
      const lead = await getLeadOrFail(leadId);

      let classification;
      for (let attempt = 1; attempt <= 2; attempt++) {
        const text = await run({
          feature: 'CLASIFICACION_LEAD',
          userId,
          system: classifyLeadSystem,
          messages: [{ role: 'user', content: classifyLeadUserMessage(lead) }],
          jsonSchema: classifyLeadJsonSchema,
          temperature: 0.2,
          maxOutputTokens: 300,
          mock: () => classifyLeadMock(lead),
        });
        try {
          classification = classificationSchema.parse(parseJson(text));
          break;
        } catch (error) {
          // Si la IA devuelve algo que no cumple el esquema, se reintenta una vez.
          if (attempt === 2) {
            throw new AppError(502, 'AI_INVALID_OUTPUT', 'La IA devolvió una respuesta inválida.');
          }
          logger.warn({ err: error, leadId }, 'Clasificación IA inválida, reintentando');
        }
      }

      await leadsRepository.saveAiClassification(leadId, classification);
      return classification;
    },

    // Mensaje de WhatsApp listo para que la asesora lo revise, edite y envíe.
    async draftWhatsappReply(leadId, agent) {
      const lead = await getLeadOrFail(leadId);
      const content = await cmsService.getPublicContent();

      const draft = await run({
        feature: 'BORRADOR_WHATSAPP',
        userId: agent.id,
        system: whatsappDraftSystem(content),
        messages: [{ role: 'user', content: whatsappDraftUserMessage(lead, agent.fullName) }],
        temperature: 0.7,
        maxOutputTokens: 400,
        mock: () => whatsappDraftMock(lead, agent.fullName, content),
      });

      return {
        draft,
        whatsappUrl: `https://wa.me/51${lead.phone}?text=${encodeURIComponent(draft)}`,
      };
    },
  };
}
