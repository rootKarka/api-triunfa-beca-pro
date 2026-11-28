// Convierte cualquier error en una respuesta con el formato:
// { error: { code, message, details? } }
// En Express 5, los errores de funciones async llegan aquí solos (sin try/catch).
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from '../errors.js';
import { env } from '../../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: { code: 'ROUTE_NOT_FOUND', message: `Ruta no encontrada: ${req.method} ${req.path}` },
  });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // 1) Errores de negocio lanzados por nuestros services
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  // 2) Datos que no pasan la validación de Zod
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Hay datos inválidos en la solicitud',
        details: err.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
  }

  // 3) JSON mal formado en el body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'El cuerpo de la solicitud no es un JSON válido' },
    });
  }

  // 4) Errores conocidos de la base de datos
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'Ya existe un registro con esos datos',
          details: { fields: err.meta?.target },
        },
      });
    }
    if (err.code === 'P2003') {
      return res.status(409).json({
        error: {
          code: 'IN_USE',
          message: 'No se puede eliminar porque está en uso. Desactívalo en lugar de eliminarlo.',
        },
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Recurso no encontrado' } });
    }
  }

  // 5) Cualquier otra cosa es un error nuestro: se registra completo y al cliente
  //    solo se le muestra un mensaje genérico (nunca el stack en producción).
  req.log?.error({ err }, 'Error no controlado');
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Ocurrió un error inesperado. Intenta nuevamente.',
      ...(env.isProduction ? {} : { details: err.message }),
    },
  });
}
