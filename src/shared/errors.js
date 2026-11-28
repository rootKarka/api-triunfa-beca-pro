// Errores de negocio con su código HTTP. Los services lanzan estos errores
// y el middleware errorHandler los convierte en una respuesta JSON uniforme.

export class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message = 'Solicitud inválida', details) =>
  new AppError(400, 'BAD_REQUEST', message, details);

export const unauthorized = (message = 'No autenticado') =>
  new AppError(401, 'UNAUTHORIZED', message);

export const forbidden = (message = 'No tienes permiso para esta acción') =>
  new AppError(403, 'FORBIDDEN', message);

export const notFound = (message = 'Recurso no encontrado') =>
  new AppError(404, 'NOT_FOUND', message);

export const conflict = (message = 'El recurso ya existe') =>
  new AppError(409, 'CONFLICT', message);
