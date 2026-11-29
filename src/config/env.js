// Carga y valida las variables de entorno UNA vez al arrancar.
// Si falta algo o está mal, la API no arranca y te dice exactamente qué variable falla.
import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET debe tener al menos 32 caracteres'),
    ACCESS_TOKEN_TTL: z.string().default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    CORS_ORIGINS: z.string().default('http://localhost:3000'),

    // IA: "gemini" usa la API real; "mock" responde con textos simulados (sin internet ni API key).
    LLM_PROVIDER: z.enum(['gemini', 'mock']).default('mock'),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
    LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),

    // Cloudinary (fotos de la web). Opcional: sin estas variables, el panel solo acepta links de imagen.
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),

    // Aviso a Next.js para regenerar la web cuando cambia el contenido. Opcional hasta desplegar la web.
    WEB_REVALIDATE_URL: z.string().url().optional(),
    REVALIDATE_SECRET: z.string().min(16, 'REVALIDATE_SECRET debe tener al menos 16 caracteres').optional(),

    // Secreto compartido con la web: permite que Next.js reenvíe la IP real del visitante (límites por IP).
    BFF_SECRET: z.string().min(16, 'BFF_SECRET debe tener al menos 16 caracteres').optional(),
  })
  .superRefine((value, ctx) => {
    if (value.LLM_PROVIDER === 'gemini' && !value.GEMINI_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['GEMINI_API_KEY'],
        message: 'Es obligatoria cuando LLM_PROVIDER=gemini',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = Object.freeze({
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === 'production',
  corsOrigins: parsed.data.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
});
