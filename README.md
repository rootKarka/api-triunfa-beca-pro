# API Triunfa Beca

API REST de la plataforma Triunfa Beca: Node.js 22 + Express 5 + PostgreSQL (Neon) + Prisma 6.
Un solo backend para la web pública, el panel administrativo y la app iOS.

## Estructura

```text
api/
├── prisma/
│   ├── schema.prisma        ← modelo de la base de datos
│   ├── migrations/          ← se crea sola al correr la primera migración
│   └── seed.js              ← datos de prueba (BORRA y vuelve a crear todo)
├── src/
│   ├── config/env.js        ← variables de entorno validadas al arrancar
│   ├── infra/               ← prisma (base de datos) y logger
│   ├── shared/
│   │   ├── errors.js        ← errores de negocio (400, 401, 403, 404, 409)
│   │   └── middlewares/     ← auth, roles, validación, rate limit, manejo de errores
│   ├── modules/
│   │   ├── auth/            ← login, refresh, logout, me
│   │   └── cms/             ← contenido público de la web
│   │       (cada módulo: routes → controller → service → repository + schemas)
│   ├── app.js               ← arma Express (middlewares + módulos)
│   └── server.js            ← abre el puerto y apaga de forma ordenada
├── .env.example
└── package.json
```

Regla de oro de las capas: el **controller** solo traduce HTTP, el **service** tiene las reglas de negocio,
el **repository** es el único que usa Prisma. Para agregar un módulo nuevo, copia la forma de `auth/`.

## 1. Requisitos

- Node.js 22 LTS (`node --version`).
- Cuenta gratuita en [Neon](https://neon.tech) (PostgreSQL) y en [Render](https://render.com) (hosting de la API).

## 2. Crear la base de datos en Neon

1. Crea un proyecto llamado `triunfa-beca`. Elige la región más cercana a Perú que te ofrezca.
2. Entra a **Connect** y copia la cadena de conexión con **Connection pooling desactivado**
   (el host NO debe tener `-pooler`). Se ve así:
   `postgresql://usuario:password@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require`

## 3. Levantar la API en tu computadora

Ejecuta todo dentro de la carpeta `api/`:

```bash
# 1. Variables de entorno
cp .env.example .env
#    Abre .env y pega la cadena de Neon en DATABASE_URL y en DIRECT_URL (la misma en las dos).
#    Genera el secreto JWT y pégalo en JWT_ACCESS_SECRET:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

# 2. Dependencias (también genera el cliente de Prisma)
npm install

# 3. Revisar que el esquema no tenga errores
npm run db:validate

# 4. Crear las tablas en Neon (primera migración)
npx prisma migrate dev --name init

# 5. Cargar los datos de prueba
npm run db:seed

# 6. Arrancar en modo desarrollo (se reinicia solo al guardar)
npm run dev
```

Para ver y editar los datos con una interfaz gráfica: `npm run db:studio`.

**Cuando cambies `schema.prisma`:** corre `npx prisma migrate dev --name descripcion-del-cambio`.
Esto crea una migración nueva en `prisma/migrations/`, que **sí** se sube a GitHub.

## 4. Probar que funciona

Usuarios de prueba (contraseña: la de `SEED_DEMO_PASSWORD`, por defecto `TriunfaDemo2026!`):

| Correo | Rol |
| --- | --- |
| admin@triunfabeca.pe | ADMIN |
| asesora@triunfabeca.pe | ASESOR |
| docente@triunfabeca.pe | DOCENTE |
| alumno@triunfabeca.pe | ALUMNO (Diego, preuniversitario, con 5 simulacros) |
| apoderado@triunfabeca.pe | APODERADO (madre de Diego y Valeria) |

```bash
# Salud de la API y de la base de datos
curl http://localhost:4000/health

# Contenido público de la web
curl http://localhost:4000/api/v1/public/content

# Login
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alumno@triunfabeca.pe","password":"TriunfaDemo2026!"}'

# Perfil (reemplaza TOKEN por el accessToken del login)
curl http://localhost:4000/api/v1/auth/me -H "Authorization: Bearer TOKEN"
```

## 5. Endpoints disponibles

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| GET | `/health` | Público | Estado de la API y de la base de datos |
| GET | `/api/v1/public/content` | Público | Niveles, servicios, turnos, talleres, ingresantes, FAQ, contacto |
| POST | `/api/v1/auth/login` | Público (10 intentos / 15 min) | `{ email, password }` → tokens + perfil |
| POST | `/api/v1/auth/refresh` | Público | `{ refreshToken }` → tokens nuevos (el anterior queda inválido) |
| POST | `/api/v1/auth/logout` | Público | `{ refreshToken }` → cierra esa sesión |
| POST | `/api/v1/auth/logout-all` | Con token | Cierra todas las sesiones del usuario |
| GET | `/api/v1/auth/me` | Con token | Perfil del usuario (con alumno o hijos si aplica) |

**Formato de respuesta:** éxito → `{ "data": ... }`; error → `{ "error": { "code", "message", "details" } }`.

**Cómo funciona la sesión:**
- `accessToken` dura 15 minutos y va en el header `Authorization: Bearer <token>`.
- Cuando la API responde `401` con `code: "TOKEN_EXPIRED"`, el cliente llama a `/auth/refresh` con su `refreshToken`
  y reintenta. Cada refresh devuelve un `refreshToken` **nuevo**: guarda siempre el último.
- Si alguien reutiliza un refresh token viejo (posible robo), la API cierra todas las sesiones de ese usuario.
- Dónde guardar los tokens: en la web, en cookies `httpOnly` (lo hace Next.js); en iOS, en el Keychain.

## 6. Desplegar en Render

1. Sube el repositorio a GitHub, **incluido `package-lock.json`** (Render lo necesita para `npm ci`).
   El `.env` NO se sube; ya está en `.gitignore`.
2. En Render: **New → Web Service** → conecta el repositorio.
3. Configura:
   - **Root Directory:** `api`
   - **Runtime:** Node
   - **Build Command:** `npm ci && npm run db:deploy`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
   - **Instance Type:** Free
4. En **Environment**, agrega: `NODE_ENV=production`, `DATABASE_URL`, `DIRECT_URL`, `JWT_ACCESS_SECRET`
   (puedes usar otro distinto al de tu computadora), `ACCESS_TOKEN_TTL=15m`, `REFRESH_TOKEN_TTL_DAYS=30`
   y `CORS_ORIGINS` (por ahora `http://localhost:3000`; luego agregas la URL de Vercel separada por coma).
5. Deploy. Prueba `https://tu-servicio.onrender.com/health`.

Notas:
- En este proyecto la API de tu computadora y la de Render usan la **misma** base de Neon, así que los datos
  del seed ya estarán disponibles en producción.
- El plan gratuito de Render "duerme" la API tras un rato sin uso y la primera petición tarda.
  **El día de la presentación, abre `/health` unos minutos antes.**
