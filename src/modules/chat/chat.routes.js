// Asistente de la web (público). Se monta en /api/v1/public/chat.
//   POST /        { sessionId?, message }  → respuesta de la IA (+ datos de contacto sugeridos si hay interés)
//   POST /lead    { sessionId, fullName, phone, levelId?, serviceId?, consent } → crea la solicitud (origen CHATBOT)
import { Router } from 'express';
import { validate } from '../../shared/middlewares/validate.js';
import { chatLimiter, publicFormLimiter } from '../../shared/middlewares/rate-limit.js';
import { aiService } from '../ai/index.js';
import { leadsService } from '../leads/leads.routes.js';
import { chatLeadSchema, chatMessageSchema } from './chat.schemas.js';

export const chatPublicRouter = Router();

chatPublicRouter.post('/', chatLimiter, validate({ body: chatMessageSchema }), async (req, res) => {
  res.json({ data: await aiService.chatReply(req.valid.body) });
});

chatPublicRouter.post('/lead', publicFormLimiter, validate({ body: chatLeadSchema }), async (req, res) => {
  const { sessionId, fullName, phone, levelId, serviceId } = req.valid.body;
  const transcript = await aiService.chatTranscript(sessionId);
  const message = `Conversación con el asistente: ${transcript.join(' | ')}`.slice(0, 1000);

  const { created } = await leadsService.createFromChatbot(
    { fullName, phone, levelId: levelId ?? undefined, serviceId: serviceId ?? undefined, message },
    { sessionId },
  );
  res.status(created ? 201 : 200).json({
    data: { message: '¡Listo! Una asesora te escribirá muy pronto por WhatsApp.' },
  });
});
