# API Academia Newton

API REST de la plataforma Academia Newton: Node.js 22 + Express 5 + PostgreSQL (Neon) + Prisma 6.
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
│   ├── infra/llm/           ← proveedores de IA (Gemini y simulado), patrón Strategy
│   ├── shared/events.js     ← eventos de dominio (patrón Observer)
│   ├── modules/
│   │   ├── auth/            ← login, refresh, logout, me
│   │   ├── cms/             ← contenido de la web: lectura pública y edición (CMS)
│   │   │   └── sections/    ← definición de campos editables de cada sección (→ esquemas Zod)
│   │   ├── catalog/         ← validación de niveles, grados, servicios y turnos
│   │   ├── leads/           ← solicitudes de información + CRM (máquina de estados)
│   │   ├── pre-enrollments/ ← pre-matrícula y aprobación (transacción)
│   │   ├── ai/              ← clasificación de leads y borrador de WhatsApp
│   │   └── users/           ← listado del personal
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
#    Abre .env y pega la cadena de Neon en DATABASE_URL.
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
| admin@academianewton.pe | ADMIN |
| asesora@academianewton.pe | ASESOR |
| docente@academianewton.pe | DOCENTE |
| alumno@academianewton.pe | ALUMNO (Diego, preuniversitario, con 5 simulacros) |
| apoderado@academianewton.pe | APODERADO (madre de Diego y Valeria) |

```bash
# Salud de la API y de la base de datos
curl http://localhost:4000/health

# Contenido público de la web
curl http://localhost:4000/api/v1/public/content

# Login
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alumno@academianewton.pe","password":"TriunfaDemo2026!"}'

# Perfil (reemplaza TOKEN por el accessToken del login)
curl http://localhost:4000/api/v1/auth/me -H "Authorization: Bearer TOKEN"
```

## 5. Endpoints disponibles

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| GET | `/health` | Público | Estado de la API y de la base de datos |
| GET | `/api/v1/public/content` | Público | Niveles (con grados), servicios, turnos, talleres, ingresantes, FAQ, contacto |
| POST | `/api/v1/public/leads` | Público (20 / hora) | Formulario "¿Quieres más información?". Header opcional `Idempotency-Key` |
| POST | `/api/v1/public/pre-enrollments` | Público (20 / hora) | Formulario "Inicia tu matrícula" (3 pasos) |
| POST | `/api/v1/public/chat` | Público (20 / 10 min) | Asistente IA: `{ sessionId?, message }` → `{ sessionId, reply, quickReplies, suggestedLead }` |
| POST | `/api/v1/public/chat/lead` | Público | El visitante confirma sus datos en el chat: `{ sessionId, fullName, phone, levelId?, serviceId?, consent }` → solicitud con origen CHATBOT (una por conversación) |
| POST | `/api/v1/auth/login` | Público (10 / 15 min) | `{ email, password }` → tokens + perfil |
| POST | `/api/v1/auth/refresh` | Público | `{ refreshToken }` → tokens nuevos (el anterior queda inválido) |
| POST | `/api/v1/auth/logout` | Público | `{ refreshToken }` → cierra esa sesión |
| POST | `/api/v1/auth/logout-all` | Con token | Cierra todas las sesiones del usuario |
| GET | `/api/v1/auth/me` | Con token | Perfil del usuario (con alumno o hijos si aplica) |
| GET | `/api/v1/admin/leads` | ADMIN, ASESOR | Lista con filtros: `status, source, priority, levelId, assignedToId (o none), q, sort (-createdAt, createdAt, priority), page, limit` |
| POST | `/api/v1/admin/leads` | ADMIN, ASESOR | Registrar una solicitud presencial o de WhatsApp |
| GET | `/api/v1/admin/leads/:id` | ADMIN, ASESOR | Detalle con historial y `allowedTransitions` (estados a los que puede pasar) |
| PATCH | `/api/v1/admin/leads/:id/status` | ADMIN, ASESOR | `{ status, note? }` (note obligatoria si es PERDIDO). `PRE_MATRICULADO` y `MATRICULADO` **no se ponen a mano**: los pone el sistema al registrar y al aprobar la pre-matrícula |
| PATCH | `/api/v1/admin/leads/:id/assign` | ADMIN, ASESOR | `{ assignedToId }` (o `null` para quitar) |
| POST | `/api/v1/admin/leads/:id/activities` | ADMIN, ASESOR | `{ type: NOTE \| CALL \| WHATSAPP, note }` |
| POST | `/api/v1/admin/leads/:id/ai/classify` | ADMIN, ASESOR | Vuelve a clasificar con IA (prioridad, resumen, siguiente acción) |
| POST | `/api/v1/admin/leads/:id/ai/whatsapp-draft` | ADMIN, ASESOR | Borrador de WhatsApp + link `wa.me` listo para abrir |
| GET | `/api/v1/admin/pre-enrollments` | ADMIN, ASESOR | Lista (`status, q, page, limit`) con contadores por estado en `meta.counts` |
| GET | `/api/v1/admin/pre-enrollments/:id` | ADMIN, ASESOR | Detalle |
| POST | `/api/v1/admin/pre-enrollments/from-lead/:leadId` | ADMIN, ASESOR | La asesora completa la pre-matrícula de una solicitud (`{ student, academic, guardian }`, mismas reglas que la web). La solicitud pasa sola a PRE_MATRICULADO |
| POST | `/api/v1/admin/pre-enrollments/:id/approve` | ADMIN, ASESOR | Crea alumno, apoderado, usuarios y matrícula. Devuelve contraseñas temporales **una sola vez** |
| POST | `/api/v1/admin/pre-enrollments/:id/reject` | ADMIN, ASESOR | `{ reason }` |
| GET | `/api/v1/admin/users` | ADMIN, ASESOR | Personal activo (`?role=ASESOR`) para el selector "Asignar a" |
| GET | `/api/v1/admin/staff` | ADMIN | Cuentas del personal (`?role=ASESOR\|DOCENTE\|ADMIN&status=ACTIVO\|INACTIVO`) con último ingreso y solicitudes abiertas |
| POST | `/api/v1/admin/staff` | ADMIN | `{ fullName, email, role: ASESOR \| DOCENTE }` → devuelve la contraseña temporal **una sola vez** |
| PATCH | `/api/v1/admin/staff/:id` | ADMIN | `{ fullName?, role?, isActive? }`. Desactivar o cambiar el rol cierra sus sesiones. Las cuentas ADMIN y la propia no se modifican |
| POST | `/api/v1/admin/staff/:id/reset-password` | ADMIN | Nueva contraseña temporal y cierre de sesiones |
| GET | `/api/v1/admin/dashboard` | ADMIN, ASESOR | Inicio del panel: resumen (semana vs. anterior, conversión 90 días, pendientes), solicitudes por día (30 d), por nivel, por canal, embudo, alta prioridad y uso de IA del mes |
| GET | `/api/v1/admin/students` | ADMIN, ASESOR, DOCENTE | `q, levelId, shiftId, status (ACTIVA \| RETIRADA \| FINALIZADA), page, limit`; incluye asistencia de 30 días y último simulacro |
| GET | `/api/v1/admin/students/:id` | ADMIN, ASESOR, DOCENTE | Ficha: matrícula, apoderados, acceso a la app, asistencia, historial de simulacros y cursos a reforzar |
| GET | `/api/v1/admin/exams` | ADMIN, ASESOR, DOCENTE | Simulacros (`?levelId=`) con participantes, promedio y mejor puntaje |
| GET | `/api/v1/admin/exams/templates` | ADMIN, ASESOR, DOCENTE | Cursos sugeridos por nivel |
| POST | `/api/v1/admin/exams` | ADMIN, ASESOR, DOCENTE | `{ name, date: "AAAA-MM-DD", levelId, maxScore? }` (100 por defecto) |
| GET | `/api/v1/admin/exams/:id` | ADMIN, ASESOR, DOCENTE | Ranking, plantilla de cursos y alumnos del nivel aún sin resultado |
| PATCH | `/api/v1/admin/exams/:id` | ADMIN, ASESOR, DOCENTE | Editar; si cambia `maxScore` se reescalan puntajes y ranking |
| DELETE | `/api/v1/admin/exams/:id` | ADMIN, ASESOR, DOCENTE | Elimina el simulacro y sus resultados |
| PUT | `/api/v1/admin/exams/:id/results` | ADMIN, ASESOR, DOCENTE | `{ studentId, courses: [{ course, correct, total }] }` registra o corrige; recalcula puesto (empates comparten puesto) |
| DELETE | `/api/v1/admin/exams/:id/results/:studentId` | ADMIN, ASESOR, DOCENTE | Quita un resultado y recalcula el ranking |

### App iOS (alumnos y apoderados) — prefijo `/api/v1/me`, con token de ALUMNO o APODERADO

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/students` | Alumno: él mismo. Apoderado: sus hijos (con `relationship`). Cada uno trae su matrícula actual (nivel, grado, turno con horas) |
| GET | `/students/:studentId/summary` | Inicio de la app: matrícula, asistencia (últimos 30 días: tasa, racha, si ya marcó hoy), último simulacro (puntaje, puesto, participantes, variación) y cursos a reforzar |
| GET | `/students/:studentId/exams` | Simulacros en orden cronológico con puntaje por curso + promedio por curso (para el gráfico) |
| GET | `/students/:studentId/attendance?days=30` | Asistencia día por día (7 a 120 días) + estadísticas |
| POST | `/attendance/qr-token` | (Solo alumno) `{ token, expiresAt, ttlSeconds: 30 }`. La app muestra el token como QR y pide uno nuevo cada ~25 s |
| GET | `/tutor` | (Solo alumno) Conversación previa, cursos a reforzar y mensajes que le quedan hoy (40 por día) |
| POST | `/tutor` | (Solo alumno) `{ sessionId?, message }` → `{ sessionId, reply, remainingToday }`. La respuesta puede traer **negritas** en markdown |

Un alumno solo puede ver su propio `studentId` y un apoderado solo el de sus hijos: cualquier otro → `403`.

### Asistencia — prefijo `/api/v1/attendance`, con token de DOCENTE o ADMIN

| Método | Ruta | Descripción |
| --- | --- | --- |
| POST | `/scan` | `{ token }` (el texto del QR) → registra la asistencia de hoy. Responde `REGISTRADA` o `YA_REGISTRADA` con el nombre, nivel y grado del alumno |
| POST | `/manual` | `{ studentId }` → plan B sin cámara (ej. el simulador de iOS) |

"Hoy" se calcula en hora de Perú (America/Lima), no en la hora del servidor. Con QR, si el alumno llega después de la hora de entrada de su turno + 15 minutos, queda como **tardanza** (`attendanceStatus`). Los fines de semana no se registra asistencia.

### Lista de asistencia (panel) — prefijo `/api/v1/admin/attendance`

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/roll?date=&levelId=&gradeId=&shiftId=&q=` | (ADMIN, ASESOR, DOCENTE) Alumnos matriculados ese día con su estado (`record: { status, method, markedBy }` o `null` = ausente), resumen y permisos (`editable`, `reason`, `canRemoveQr`) |
| PUT | `/roll` | (DOCENTE, ADMIN) `{ date, changes: [{ studentId, status: PRESENTE \| TARDANZA \| AUSENTE }] }` → guarda todo en una transacción |

Reglas: nadie marca días futuros ni sábados/domingos; el docente corrige hasta 7 días atrás y el admin cualquier fecha; una asistencia registrada con QR solo la quita el admin. La tardanza cuenta como asistencia en el porcentaje y se informa aparte (`lateDays`).

### Cuenta

| Método | Ruta | Descripción |
| --- | --- | --- |
| POST | `/api/v1/auth/change-password` | (Con token) `{ currentPassword, newPassword }` → tokens nuevos. Mínimo 8 caracteres con letra y número. Cierra las demás sesiones |

**Flujo recomendado en la app iOS:**
1. `POST /auth/login` → guarda `accessToken` y `refreshToken` en el Keychain. `user.role` dice si es ALUMNO o APODERADO.
2. `GET /me/students` → si hay más de uno (apoderado), muestra un selector de hijo.
3. Inicio: `GET /me/students/:id/summary`. Simulacros: `/exams`. Asistencia: `/attendance`.
4. Carnet (alumno): `POST /me/attendance/qr-token` al abrir la pantalla y cada 25 s mientras esté visible.
5. Si una petición responde `401` con `code: "TOKEN_EXPIRED"` → `POST /auth/refresh`, guarda los tokens nuevos y reintenta una vez.

### Contenido de la web (CMS) — solo ADMIN, prefijo `/api/v1/admin/cms`

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/sections` | Todas las secciones con su contenido y su **definición de campos** (para dibujar el formulario) |
| GET | `/sections/:key` | Una sección (`hero`, `ingresantes`, `por-que-elegirnos`, `niveles`, `beca18`, `talleres`, `horarios`, `preguntas-frecuentes`, `informes`, `matricula`, `contacto`, `asistente`, `seo`). Ocultar `asistente` apaga el chat de la web |
| PUT | `/sections/:key` | `{ content: {...} }` — se valida con el esquema de esa sección |
| PATCH | `/sections/:key` | `{ isVisible }` — mostrar u ocultar |
| PUT | `/sections/order` | `{ keys: ["hero", "beca18", ...] }` — nuevo orden |
| GET / POST | `/:entity` | Listar o crear. Entidades: `levels`, `grades` (`?levelId=`), `services`, `shifts`, `workshops`, `admittedStudents`, `faqs` |
| PATCH | `/:entity/:id` | Editar solo los campos enviados. Para borrar un campo opcional, envía `null` |
| DELETE | `/:entity/:id` | Eliminar. Si está en uso (ej. un turno con alumnos), responde `409 IN_USE`: desactívalo con `isActive: false` |
| PUT | `/:entity/order` | `{ ids: [...] }` — nuevo orden |
| GET / PUT | `/settings` | Teléfono, WhatsApp, correo, dirección, redes. `""` borra un dato |
| POST | `/media/signature` | `{ folder: secciones \| talleres \| ingresantes \| niveles \| general }` → firma para subir a Cloudinary |
| POST | `/media/delete` | `{ publicId }` — borra una foto de Cloudinary |

`GET /api/v1/public/content` ahora también devuelve `sections` (solo las visibles, en orden) y `seo`.

**Cómo sube una foto el panel:**

1. `POST /admin/cms/media/signature` → `{ uploadUrl, apiKey, timestamp, folder, signature }`.
2. El navegador envía la foto directo a Cloudinary (`FormData` con `file`, `api_key`, `timestamp`, `folder`, `signature` a `uploadUrl`).
3. Cloudinary responde con `secure_url` y `public_id`; el panel los guarda en la sección o entidad
   (en una sección, como `{ "url": secure_url, "publicId": public_id, "alt": "descripción" }`).

### Ejemplos de cuerpo

`POST /api/v1/public/leads` (los ids salen de `/public/content`):

```json
{
  "fullName": "Ana Quispe Ramos",
  "phone": "987654321",
  "email": "ana@example.com",
  "levelId": "<id de un nivel>",
  "serviceId": "<id de un servicio>",
  "message": "Quiero postular a San Marcos el próximo año",
  "consent": true
}
```

`POST /api/v1/public/pre-enrollments`:

```json
{
  "student": {
    "firstName": "Lucía", "lastNameFather": "Rojas", "lastNameMother": "Paredes",
    "dni": "76543210", "birthDate": "2009-04-12", "phone": "912345678", "email": "lucia@example.com"
  },
  "academic": { "levelId": "<id>", "gradeId": "<id de un grado de ese nivel>", "serviceId": "<id>", "shiftId": "<id>" },
  "guardian": { "fullName": "Carmen Paredes Ríos", "dni": "41234567", "phone": "998877665", "email": "carmen@example.com" },
  "consent": true
}
```

**Formato de respuesta:** éxito → `{ "data": ... }`; error → `{ "error": { "code", "message", "details" } }`.

**Cómo funciona la sesión:**
- `accessToken` dura 15 minutos y va en el header `Authorization: Bearer <token>`.
- Cuando la API responde `401` con `code: "TOKEN_EXPIRED"`, el cliente llama a `/auth/refresh` con su `refreshToken`
  y reintenta. Cada refresh devuelve un `refreshToken` **nuevo**: guarda siempre el último.
- Si alguien reutiliza un refresh token viejo (posible robo), la API cierra todas las sesiones de ese usuario.
- Dónde guardar los tokens: en la web, en cookies `httpOnly` (lo hace Next.js); en iOS, en el Keychain.

## 6. Activar la IA (Gemini, capa gratuita)

1. Entra a [Google AI Studio](https://aistudio.google.com), inicia sesión y crea una API key (**Get API key**).
2. En tu `.env` (y en Render → Environment):
   ```
   LLM_PROVIDER=gemini
   GEMINI_API_KEY=tu-api-key
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
3. Reinicia la API. En la consola verás: `IA lista con el proveedor "gemini"`.
4. Prueba: crea un lead desde `POST /public/leads` y, unos segundos después, consulta
   `GET /admin/leads/:id`: debe tener `aiPriority`, `aiSummary` y `aiNextAction`.

Notas:
- Con `LLM_PROVIDER=mock` todo funciona igual, con respuestas simuladas. Úsalo para desarrollar y como plan B
  si Gemini falla el día de la demo (basta cambiar la variable en Render).
- En la capa gratuita, Google puede usar lo que se le envía para mejorar sus productos. Por eso a la IA
  solo le llega el primer nombre y el mensaje: nunca DNI, celular, correo ni apellidos.
- Si se supera la cuota gratuita, la API responde `503 AI_RATE_LIMITED` y el resto del sistema sigue funcionando.
- El consumo de tokens queda registrado en la tabla `ai_usage`.

**Asistente de la web (`POST /public/chat`):**
- Responde solo con los datos del CMS (niveles, turnos, talleres, FAQ, contacto). Si no sabe algo, ofrece contacto.
- Antes de enviar a Gemini se reemplazan celulares, DNI y correos por `[celular]`, `[número]`, `[correo]`.
  El celular lo extrae nuestra API (`ai/privacy.js`), no la IA.
- La IA nunca crea solicitudes: devuelve `suggestedLead` y el visitante confirma y acepta la política en la web.
- Límites: 20 mensajes cada 10 min por visitante y 30 por conversación. Conversaciones en `chat_sessions` y `chat_messages`.

## 7. Fotos con Cloudinary

1. Crea una cuenta gratuita en [Cloudinary](https://cloudinary.com) (no pide tarjeta).
2. En **Settings → API Keys** copia `Cloud name`, `API Key` y `API Secret`.
3. Agrégalos a tu `.env` y a Render como `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
4. Prueba `POST /api/v1/admin/cms/media/signature` con el usuario admin: debe devolver una firma.

El **API Secret** nunca sale de la API: el navegador solo recibe la firma, válida por 1 hora.

## 8. Desplegar en Render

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
4. En **Environment**, agrega: `NODE_ENV=production`, `DATABASE_URL`, `JWT_ACCESS_SECRET`
   (puedes usar otro distinto al de tu computadora), `ACCESS_TOKEN_TTL=15m`, `REFRESH_TOKEN_TTL_DAYS=30`,
   `LLM_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
   `CLOUDINARY_API_SECRET` y, cuando la web esté desplegada, `WEB_REVALIDATE_URL`, `REVALIDATE_SECRET` y `BFF_SECRET`
   y `CORS_ORIGINS` (por ahora `http://localhost:3000`; luego agregas la URL de Vercel separada por coma).
5. Deploy. Prueba `https://tu-servicio.onrender.com/health`.

Notas:
- En este proyecto la API de tu computadora y la de Render usan la **misma** base de Neon, así que los datos
  del seed ya estarán disponibles en producción.
- El plan gratuito de Render "duerme" la API tras un rato sin uso y la primera petición tarda.
  **El día de la presentación, abre `/health` unos minutos antes.**
