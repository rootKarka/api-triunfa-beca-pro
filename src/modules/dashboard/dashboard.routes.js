// GET /api/v1/admin/dashboard → todos los números del inicio del panel en una sola llamada.
import { Router } from 'express';
import { prisma } from '../../infra/prisma.js';
import { createDashboardService } from './dashboard.service.js';

const service = createDashboardService({ prisma });

export const dashboardRouter = Router();

dashboardRouter.get('/', async (req, res) => {
  res.json({ data: await service.overview() });
});
