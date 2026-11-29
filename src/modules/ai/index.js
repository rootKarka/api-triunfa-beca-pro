// Ensambla el módulo de IA y registra sus suscriptores a eventos de dominio.
import { prisma } from '../../infra/prisma.js';
import { logger } from '../../infra/logger.js';
import { createLlmProvider } from '../../infra/llm/llm-provider.js';
import { DomainEvents, subscribe } from '../../shared/events.js';
import { createLeadsRepository } from '../leads/leads.repository.js';
import { cmsService } from '../cms/index.js';
import { meService } from '../me/index.js';
import { createAiRepository } from './ai.repository.js';
import { createAiService } from './ai.service.js';

const llm = createLlmProvider();

export const aiService = createAiService({
  llm,
  aiRepository: createAiRepository(prisma),
  leadsRepository: createLeadsRepository(prisma),
  cmsService,
  meService,
  logger,
});

export function registerAiSubscribers() {
  // Cada lead nuevo se clasifica solo, en segundo plano, sin hacer esperar al formulario.
  subscribe(DomainEvents.LEAD_CREATED, async ({ leadId }) => {
    await aiService.classifyLead(leadId);
  });
  logger.info(`🤖 IA lista con el proveedor "${llm.name}" (modelo: ${llm.model})`);
}
