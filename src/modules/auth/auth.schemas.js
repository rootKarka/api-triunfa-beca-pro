// Esquemas de validación (DTOs) del módulo de autenticación.
import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido'),
  password: z.string().min(1, 'La contraseña es obligatoria').max(128),
});

// Contraseña nueva: 8 a 72 caracteres (72 es el límite de bcrypt), con al menos una letra y un número.
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Escribe tu contraseña actual').max(128),
    newPassword: z
      .string()
      .min(8, 'Mínimo 8 caracteres')
      .max(72, 'Máximo 72 caracteres')
      .regex(/[A-Za-zÁÉÍÓÚáéíóúÑñ]/, 'Debe tener al menos una letra')
      .regex(/\d/, 'Debe tener al menos un número'),
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'La nueva contraseña debe ser distinta a la actual',
    path: ['newPassword'],
  });

export const refreshSchema = z.object({
  refreshToken: z.string().min(20, 'Refresh token inválido').max(200),
});
