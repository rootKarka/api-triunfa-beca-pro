// Esquemas de validación (DTOs) del módulo de autenticación.
import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido'),
  password: z.string().min(1, 'La contraseña es obligatoria').max(128),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20, 'Refresh token inválido').max(200),
});
