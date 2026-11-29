// Instancia compartida del servicio de la app (la usan las rutas /me y el tutor IA).
import { prisma } from '../../infra/prisma.js';
import { createMeRepository } from './me.repository.js';
import { createMeService } from './me.service.js';

export const meService = createMeService({ meRepository: createMeRepository(prisma) });
