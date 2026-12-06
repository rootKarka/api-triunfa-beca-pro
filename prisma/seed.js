// Datos de prueba de Academia Newton.
// ⚠️ BORRA todos los datos y los vuelve a crear. Todo es ficticio (nombres, DNI, correos).
// Uso: npm run db:seed
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { defaultSections } from '../src/modules/cms/sections/index.js';

const prisma = new PrismaClient();

if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SEED !== 'true') {
  console.error('❌ El seed borra la base de datos. En producción requiere ALLOW_SEED=true.');
  process.exit(1);
}

// ───────────── Utilidades: aleatorio con semilla (siempre genera los mismos datos) ─────────────
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(2026);
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (min, max) => min + rand() * (max - min);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const daysAgo = (days, hour = 10) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, Math.floor(rand() * 60), 0, 0);
  return date;
};
const dateOnly = (iso) => new Date(`${iso}T00:00:00.000Z`);
const phone = () => `9${String(Math.floor(rand() * 1e8)).padStart(8, '0')}`;
const slugify = (text) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]+/g, '.');

const FIRST_NAMES = [
  'Diego', 'Valeria', 'Mateo', 'Camila', 'Sebastián', 'Lucía', 'Thiago', 'Mariana', 'Santiago',
  'Fernanda', 'Joaquín', 'Daniela', 'Adrián', 'Ximena', 'Gabriel', 'Alessandra', 'Rodrigo',
  'Nicole', 'Fabricio', 'Andrea', 'Leonardo', 'Brigitte', 'Renato', 'Kiara', 'Piero', 'Abigail',
];
const LAST_NAMES = [
  'Quispe', 'Flores', 'Huamán', 'Mamani', 'Rojas', 'Sánchez', 'Torres', 'Ramírez', 'Chávez',
  'Vargas', 'Gutiérrez', 'Castillo', 'Mendoza', 'Ccori', 'Espinoza', 'Paredes', 'Salazar', 'Ríos',
];
const GUARDIAN_NAMES = [
  'Rosa', 'Juan', 'Carmen', 'Luis', 'Elena', 'Jorge', 'Patricia', 'Víctor', 'Gladys', 'César',
  'Maribel', 'Óscar', 'Silvia', 'Raúl',
];

// Cursos del simulacro (10 preguntas cada uno → puntaje máximo 100).
const COURSES = [
  'Aritmética', 'Álgebra', 'Geometría', 'Trigonometría', 'Razonamiento Matemático',
  'Razonamiento Verbal', 'Física', 'Química', 'Biología', 'Historia del Perú',
];
const QUESTIONS_PER_COURSE = 10;

async function reset() {
  // Orden inverso a las dependencias.
  await prisma.chatMessage.deleteMany();
  await prisma.chatSession.deleteMany();
  await prisma.aiUsage.deleteMany();
  await prisma.leadActivity.deleteMany();
  await prisma.preEnrollment.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.examCourseScore.deleteMany();
  await prisma.examResult.deleteMany();
  await prisma.exam.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.studentGuardian.deleteMany();
  await prisma.student.deleteMany();
  await prisma.guardian.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
  await prisma.grade.deleteMany();
  await prisma.level.deleteMany();
  await prisma.service.deleteMany();
  await prisma.shift.deleteMany();
  await prisma.workshop.deleteMany();
  await prisma.admittedStudent.deleteMany();
  await prisma.faq.deleteMany();
  await prisma.siteSetting.deleteMany();
  await prisma.pageSection.deleteMany();
}

async function seedCatalog() {
  const levelData = [
    {
      slug: 'inicial',
      icon: 'blocks',
      name: 'Inicial',
      description: 'Primeros pasos para desarrollar habilidades y aprender jugando.',
      grades: ['3 años', '4 años', '5 años'],
    },
    {
      slug: 'primaria',
      icon: 'pencil-ruler',
      name: 'Primaria',
      description: 'Refuerzo académico y acompañamiento para fortalecer conocimientos.',
      grades: ['1er grado', '2do grado', '3er grado', '4to grado', '5to grado', '6to grado'],
    },
    {
      slug: 'secundaria',
      icon: 'library',
      name: 'Secundaria',
      description: 'Refuerzo y preparación para afrontar con éxito cada etapa escolar.',
      grades: ['1ro de secundaria', '2do de secundaria', '3ro de secundaria', '4to de secundaria', '5to de secundaria'],
    },
    {
      slug: 'preuniversitario',
      icon: 'graduation-cap',
      name: 'Preuniversitario',
      description: 'Preparación académica para estudiantes que buscan ingresar a la universidad.',
      grades: ['Ciclo regular', 'Ciclo intensivo', 'Ciclo repaso'],
    },
  ];

  const levels = {};
  for (const [index, level] of levelData.entries()) {
    levels[level.slug] = await prisma.level.create({
      data: {
        slug: level.slug,
        icon: level.icon,
        name: level.name,
        description: level.description,
        sortOrder: index,
        grades: { create: level.grades.map((name, i) => ({ name, sortOrder: i })) },
      },
      include: { grades: { orderBy: { sortOrder: 'asc' } } },
    });
  }

  const services = {};
  for (const [sortOrder, service] of [
    { slug: 'reforzamiento', name: 'Reforzamiento escolar', description: 'Refuerzo para Inicial, Primaria y Secundaria.' },
    { slug: 'preuniversitario', name: 'Preparación preuniversitaria', description: 'Preparación para exámenes de admisión.' },
    { slug: 'asesoria-beca18', name: 'Asesoría Beca 18', description: 'Orientación gratuita sobre requisitos, etapas y documentos del concurso.' },
    { slug: 'talleres', name: 'Talleres de sábado', description: 'Ajedrez, manualidades y fútbol.' },
  ].entries()) {
    services[service.slug] = await prisma.service.create({ data: { ...service, sortOrder } });
  }

  const shifts = {
    manana: await prisma.shift.create({
      data: { slug: 'manana', name: 'Turno Mañana', days: 'Lunes a viernes', startTime: '08:00', endTime: '12:00', sortOrder: 0 },
    }),
    tarde: await prisma.shift.create({
      data: { slug: 'tarde', name: 'Turno Tarde', days: 'Lunes a viernes', startTime: '15:00', endTime: '18:00', sortOrder: 1 },
    }),
  };

  return { levels, services, shifts };
}

async function seedUsers(passwordHash) {
  const create = (email, fullName, role) =>
    prisma.user.create({ data: { email, fullName, role, passwordHash } });

  return {
    admin: await create('admin@academianewton.pe', 'Administración Academia Newton', 'ADMIN'),
    asesora: await create('asesora@academianewton.pe', 'Rosa Quispe', 'ASESOR'),
    asesor2: await create('asesor@academianewton.pe', 'Carlos Huamán', 'ASESOR'),
    docente: await create('docente@academianewton.pe', 'Miguel Paredes', 'DOCENTE'),
    alumnoUser: await create('alumno@academianewton.pe', 'Diego Mamani Flores', 'ALUMNO'),
    apoderadoUser: await create('apoderado@academianewton.pe', 'Elena Flores Ríos', 'APODERADO'),
  };
}

async function seedStudents({ levels, services, shifts }, users) {
  // Distribución: 12 preuniversitario, 8 secundaria, 6 primaria, 4 inicial.
  const plan = [
    ...Array(12).fill('preuniversitario'),
    ...Array(8).fill('secundaria'),
    ...Array(6).fill('primaria'),
    ...Array(4).fill('inicial'),
  ];
  const birthYearByLevel = { preuniversitario: 2008, secundaria: 2011, primaria: 2016, inicial: 2021 };

  // El alumno demo (índice 0) y su hermana (índice 12, secundaria) comparten apoderada.
  const demoGuardian = await prisma.guardian.create({
    data: {
      fullName: 'Elena Flores Ríos',
      dni: '40123456',
      phone: '987654321',
      email: 'apoderado@academianewton.pe',
      userId: users.apoderadoUser.id,
    },
  });

  const students = [];
  for (const [i, levelSlug] of plan.entries()) {
    const isDemo = i === 0;
    const isDemoSibling = i === 12;

    const firstName = isDemo ? 'Diego' : isDemoSibling ? 'Valeria' : FIRST_NAMES[i % FIRST_NAMES.length];
    const lastNameFather = isDemo || isDemoSibling ? 'Mamani' : pick(LAST_NAMES);
    const lastNameMother = isDemo || isDemoSibling ? 'Flores' : pick(LAST_NAMES);
    const level = levels[levelSlug];
    const grade = pick(level.grades);
    const birthYear = birthYearByLevel[levelSlug] - Math.floor(rand() * 2);

    const student = await prisma.student.create({
      data: {
        firstName,
        lastNameFather,
        lastNameMother,
        dni: String(71000000 + i * 137),
        birthDate: dateOnly(`${birthYear}-${String(1 + (i % 12)).padStart(2, '0')}-15`),
        phone: isDemo ? '912345678' : phone(),
        email: isDemo ? 'alumno@academianewton.pe' : `${slugify(firstName)}.${slugify(lastNameFather)}${i}@example.com`,
        userId: isDemo ? users.alumnoUser.id : undefined,
      },
    });

    // Apoderado: la demo para los hermanos Mamani, uno nuevo para los demás.
    const guardian =
      isDemo || isDemoSibling
        ? demoGuardian
        : await prisma.guardian.create({
            data: {
              fullName: `${pick(GUARDIAN_NAMES)} ${lastNameFather} ${pick(LAST_NAMES)}`,
              dni: String(42000000 + i * 211),
              phone: phone(),
              email: `apoderado${i}@example.com`,
            },
          });

    await prisma.studentGuardian.create({
      data: {
        studentId: student.id,
        guardianId: guardian.id,
        relationship: isDemo || isDemoSibling ? 'Madre' : pick(['Padre', 'Madre', 'Tío', 'Abuela']),
      },
    });

    const enrollment = await prisma.enrollment.create({
      data: {
        studentId: student.id,
        levelId: level.id,
        gradeId: isDemo ? level.grades[0].id : grade.id,
        serviceId: levelSlug === 'preuniversitario' ? services.preuniversitario.id : services.reforzamiento.id,
        shiftId: isDemo || rand() < 0.5 ? shifts.tarde.id : shifts.manana.id,
        period: '2026-II',
        // Matriculados hace ~4 meses: así su asistencia de los últimos 30 días cuenta completa.
        createdAt: daysAgo(120),
      },
    });

    students.push({ ...student, levelSlug, isDemo, enrollment, guardian });
  }
  return students;
}

async function seedExams({ levels }, students) {
  const preuStudents = students.filter((s) => s.levelSlug === 'preuniversitario');
  const examData = [
    { name: 'Simulacro N.° 1 — Tipo San Marcos', date: '2026-09-05' },
    { name: 'Simulacro N.° 2 — Tipo UNI', date: '2026-09-26' },
    { name: 'Simulacro N.° 3 — Tipo San Marcos', date: '2026-10-17' },
    { name: 'Simulacro N.° 4 — Tipo Villarreal', date: '2026-11-07' },
    { name: 'Simulacro N.° 5 — Tipo San Marcos', date: '2026-11-21' },
  ];

  // Perfil de cada alumno: habilidad base + fortaleza/debilidad por curso.
  const profiles = new Map(
    preuStudents.map((s) => {
      if (s.isDemo) {
        // Diego: fuerte en números, débil en Geometría, Química y Razonamiento Verbal. Va mejorando.
        return [s.id, {
          base: 0.58,
          bias: {
            'Aritmética': 0.2, 'Álgebra': 0.15, 'Razonamiento Matemático': 0.12,
            'Geometría': -0.28, 'Química': -0.25, 'Razonamiento Verbal': -0.2,
          },
          growth: 0.035,
        }];
      }
      const bias = Object.fromEntries(COURSES.map((c) => [c, between(-0.18, 0.18)]));
      return [s.id, { base: between(0.4, 0.75), bias, growth: between(0, 0.03) }];
    }),
  );

  for (const [examIndex, exam] of examData.entries()) {
    const created = await prisma.exam.create({
      data: {
        name: exam.name,
        date: dateOnly(exam.date),
        levelId: levels.preuniversitario.id,
        maxScore: COURSES.length * QUESTIONS_PER_COURSE,
      },
    });

    const results = [];
    for (const student of preuStudents) {
      const profile = profiles.get(student.id);
      const courseScores = COURSES.map((course) => {
        const probability = clamp(
          profile.base + (profile.bias[course] ?? 0) + profile.growth * examIndex + between(-0.08, 0.08),
          0.05,
          0.98,
        );
        const correct = Math.round(probability * QUESTIONS_PER_COURSE);
        return { course, correct, total: QUESTIONS_PER_COURSE, score: correct };
      });
      const totalScore = courseScores.reduce((sum, c) => sum + c.score, 0);
      results.push({ studentId: student.id, totalScore, courseScores });
    }

    // Puesto en el ranking: mayor puntaje = puesto 1.
    results.sort((a, b) => b.totalScore - a.totalScore);
    for (const [rankIndex, result] of results.entries()) {
      await prisma.examResult.create({
        data: {
          examId: created.id,
          studentId: result.studentId,
          totalScore: result.totalScore,
          rank: rankIndex + 1,
          courseScores: { create: result.courseScores },
        },
      });
    }
  }
}

// Últimos 15 días hábiles (sin hoy) para todos: ~88 % de asistencia y algunas tardanzas.
// Diego (la cuenta demo) tiene un historial fijo: 2 faltas y 2 tardanzas.
async function seedAttendance(students, users) {
  const days = [];
  for (let offset = 1; days.length < 15; offset++) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - offset);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.push(date.toISOString().slice(0, 10));
  }
  const records = [];
  for (const student of students) {
    days.forEach((day, index) => {
      const counted = index + 1;
      let status;
      if (student.isDemo) {
        if (counted === 4 || counted === 11) return; // faltas
        status = counted === 2 || counted === 9 ? 'TARDANZA' : 'PRESENTE';
      } else {
        if (rand() < 0.12) return; // falta
        status = rand() < 0.1 ? 'TARDANZA' : 'PRESENTE';
      }
      const manual = !student.isDemo && rand() < 0.15;
      records.push({
        studentId: student.id,
        date: dateOnly(day),
        method: manual ? 'MANUAL' : 'QR',
        status,
        markedById: users.docente.id,
      });
    });
  }
  await prisma.attendanceRecord.createMany({ data: records });
}

async function seedLeads({ levels, services }, users) {
  const messages = {
    reforzamiento: [
      'Mi hijo tiene problemas con matemáticas, ¿tienen reforzamiento en la tarde?',
      'Quisiera saber los horarios para primaria.',
      'Mi hija necesita apoyo en comunicación, ¿cómo funciona el reforzamiento?',
    ],
    preuniversitario: [
      'Quiero postular a San Marcos el próximo año, ¿cuándo empieza el ciclo?',
      'Busco preparación para la UNI, ¿tienen ciclo intensivo?',
      'Estoy en 5to de secundaria y quiero prepararme para la universidad.',
    ],
    'asesoria-beca18': [
      'Quiero postular a Beca 18, ¿me ayudan con los documentos?',
      'No sé si cumplo los requisitos de Beca 18, ¿pueden orientarme?',
    ],
    talleres: ['¿El taller de ajedrez es para niños de 8 años?', 'Información del taller de fútbol de los sábados.'],
  };
  const levelForService = {
    reforzamiento: ['inicial', 'primaria', 'secundaria'],
    preuniversitario: ['preuniversitario'],
    'asesoria-beca18': ['secundaria', 'preuniversitario'],
    talleres: ['inicial', 'primaria'],
  };
  const aiByService = {
    reforzamiento: {
      summary: 'Busca reforzamiento escolar y pregunta por horarios.',
      next: 'Enviar horarios de ambos turnos e invitar a una clase de prueba.',
    },
    preuniversitario: {
      summary: 'Quiere prepararse para el examen de admisión; intención clara.',
      next: 'Llamar hoy, explicar ciclos y fechas de inicio.',
    },
    'asesoria-beca18': {
      summary: 'Interesado en postular a Beca 18; necesita orientación sobre requisitos.',
      next: 'Agendar asesoría con el apoderado para revisar requisitos.',
    },
    talleres: {
      summary: 'Consulta por talleres de sábado para un niño.',
      next: 'Enviar información de cupos y horario del taller.',
    },
  };

  // PRE_MATRICULADO y MATRICULADO NO se crean aquí: los pone el sistema junto con su
  // pre-matrícula (ver seedPreEnrollments), igual que en la app real.
  const statusPlan = [
    ...Array(7).fill('NUEVO'),
    ...Array(5).fill('CONTACTADO'),
    ...Array(5).fill('INTERESADO'),
    ...Array(2).fill('PERDIDO'),
  ];
  const sources = ['FORMULARIO_WEB', 'FORMULARIO_WEB', 'CHATBOT', 'CHATBOT', 'WHATSAPP', 'PRESENCIAL'];
  const flow = ['NUEVO', 'CONTACTADO', 'INTERESADO', 'PRE_MATRICULADO', 'MATRICULADO'];

  for (const [i, status] of statusPlan.entries()) {
    const serviceSlug = pick(Object.keys(messages));
    const levelSlug = pick(levelForService[serviceSlug]);
    // Los nuevos son recientes; los avanzados, más antiguos.
    const createdAt = status === 'NUEVO' ? daysAgo(Math.floor(rand() * 3), 9 + (i % 9)) : daysAgo(3 + Math.floor(rand() * 27));
    const classified = status !== 'NUEVO' || i % 2 === 0; // algunos nuevos aún sin analizar por la IA
    const priority = serviceSlug === 'preuniversitario' || serviceSlug === 'asesoria-beca18'
      ? (rand() < 0.7 ? 'ALTA' : 'MEDIA')
      : (rand() < 0.5 ? 'MEDIA' : 'BAJA');
    const assignee = status === 'NUEVO' ? null : (rand() < 0.6 ? users.asesora : users.asesor2);
    const firstName = pick(FIRST_NAMES);
    const lastName = `${pick(LAST_NAMES)} ${pick(LAST_NAMES)}`;

    const lead = await prisma.lead.create({
      data: {
        fullName: `${firstName} ${lastName}`,
        dni: rand() < 0.6 ? String(73000000 + i * 389) : null,
        phone: phone(),
        email: rand() < 0.8 ? `${slugify(firstName)}.contacto${i}@example.com` : null,
        message: pick(messages[serviceSlug]),
        levelId: levels[levelSlug].id,
        serviceId: services[serviceSlug].id,
        source: pick(sources),
        status,
        assignedToId: assignee?.id ?? null,
        consentAt: createdAt,
        aiPriority: classified ? priority : null,
        aiSummary: classified ? aiByService[serviceSlug].summary : null,
        aiNextAction: classified ? aiByService[serviceSlug].next : null,
        aiClassifiedAt: classified ? new Date(createdAt.getTime() + 5000) : null,
        createdAt,
      },
    });

    // Historial: un cambio de estado por cada paso hasta el estado actual.
    const steps = status === 'PERDIDO' ? ['CONTACTADO', 'PERDIDO'] : flow.slice(1, flow.indexOf(status) + 1);
    let previous = 'NUEVO';
    for (const [stepIndex, step] of steps.entries()) {
      await prisma.leadActivity.create({
        data: {
          leadId: lead.id,
          userId: assignee?.id ?? users.asesora.id,
          type: 'STATUS_CHANGE',
          fromStatus: previous,
          toStatus: step,
          note: step === 'PERDIDO' ? 'Eligió otra academia más cerca de su casa.' : null,
          createdAt: new Date(createdAt.getTime() + (stepIndex + 1) * 86400000),
        },
      });
      previous = step;
    }
  }
}

// Solicitud + su historial de estados (cada paso como actividad, como lo registra la API).
async function createLeadWithHistory(data, { steps, userId, createdAt, notes = {} }) {
  const lead = await prisma.lead.create({ data: { ...data, consentAt: createdAt, createdAt } });
  let previous = 'NUEVO';
  for (const [index, step] of steps.entries()) {
    await prisma.leadActivity.create({
      data: {
        leadId: lead.id, userId, type: 'STATUS_CHANGE', fromStatus: previous, toStatus: step,
        note: notes[step] ?? null, createdAt: new Date(createdAt.getTime() + (index + 1) * 3600000),
      },
    });
    previous = step;
  }
  return lead;
}

// Cada pre-matrícula tiene su solicitud, y cada estado de la solicitud tiene datos que lo respaldan:
// - PENDIENTE  → solicitud PRE_MATRICULADO
// - RECHAZADA  → solicitud PERDIDO (con el motivo)
// - APROBADA   → solicitud MATRICULADO + alumno con matrícula real
async function seedPreEnrollments({ levels, services, shifts }, users, students) {
  const pending = [
    ['Mariana', 'Rojas', 'Salazar', 'preuniversitario', 'preuniversitario', 'tarde', 'FORMULARIO_WEB'],
    ['Thiago', 'Quispe', 'Ccori', 'secundaria', 'reforzamiento', 'manana', 'FORMULARIO_WEB'],
    ['Abigail', 'Torres', 'Mendoza', 'primaria', 'reforzamiento', 'tarde', 'WHATSAPP'],
    ['Renato', 'Chávez', 'Paredes', 'preuniversitario', 'preuniversitario', 'manana', 'FORMULARIO_WEB'],
    ['Kiara', 'Espinoza', 'Vargas', 'inicial', 'reforzamiento', 'manana', 'PRESENCIAL'],
    ['Piero', 'Gutiérrez', 'Huamán', 'secundaria', 'asesoria-beca18', 'tarde', 'CHATBOT'],
  ];
  const rejected = ['Nicole', 'Ramírez', 'Castillo', 'primaria', 'reforzamiento', 'tarde', 'FORMULARIO_WEB'];
  const birthYear = { preuniversitario: 2008, secundaria: 2011, primaria: 2016, inicial: 2021 };
  const rejectionReason = 'Solicitud duplicada: la familia ya se matriculó presencialmente.';

  const rows = [...pending.map((r) => [...r, 'PENDIENTE']), [...rejected, 'RECHAZADA']];
  for (const [i, [first, father, mother, levelSlug, serviceSlug, shiftSlug, source, status]] of rows.entries()) {
    const level = levels[levelSlug];
    const createdAt = daysAgo(i + 1);
    const guardianName = `${pick(GUARDIAN_NAMES)} ${father} ${pick(LAST_NAMES)}`;
    const guardianPhone = phone();
    const guardianEmail = `familia.${slugify(father)}@example.com`;
    const assignee = i % 2 === 0 ? users.asesora : users.asesor2;

    const lead = await createLeadWithHistory(
      {
        fullName: guardianName, phone: guardianPhone, email: guardianEmail,
        message: source === 'FORMULARIO_WEB' ? `Pre-matrícula web para ${first} ${father}.` : `Quiere matricular a ${first} en ${level.name}.`,
        levelId: level.id, serviceId: services[serviceSlug].id, source,
        status: status === 'RECHAZADA' ? 'PERDIDO' : 'PRE_MATRICULADO',
        assignedToId: assignee.id,
      },
      {
        steps: status === 'RECHAZADA' ? ['PRE_MATRICULADO', 'PERDIDO'] : source === 'FORMULARIO_WEB' ? ['PRE_MATRICULADO'] : ['CONTACTADO', 'PRE_MATRICULADO'],
        userId: assignee.id, createdAt,
        notes: { PRE_MATRICULADO: source === 'FORMULARIO_WEB' ? 'Envió la pre-matrícula desde la web.' : 'Pre-matrícula registrada en el panel.', PERDIDO: `Pre-matrícula rechazada: ${rejectionReason}` },
      },
    );

    await prisma.preEnrollment.create({
      data: {
        status, leadId: lead.id,
        studentFirstName: first, studentLastNameFather: father, studentLastNameMother: mother,
        studentDni: String(75000000 + i * 523),
        studentBirthDate: dateOnly(`${birthYear[levelSlug]}-0${1 + i}-10`),
        studentPhone: phone(), studentEmail: `${slugify(first)}.${slugify(father)}@example.com`,
        levelId: level.id, gradeId: pick(level.grades).id, serviceId: services[serviceSlug].id, shiftId: shifts[shiftSlug].id,
        guardianFullName: guardianName, guardianDni: String(43000000 + i * 617), guardianPhone, guardianEmail,
        consentAt: createdAt,
        rejectionReason: status === 'RECHAZADA' ? rejectionReason : null,
        reviewedById: status === 'RECHAZADA' ? users.admin.id : null,
        reviewedAt: status === 'RECHAZADA' ? new Date() : null,
        createdAt,
      },
    });
  }

  // Aprobadas: 3 alumnos ya matriculados llegaron por una solicitud (alimenta la tasa de conversión).
  const approved = students.filter((s) => !s.isDemo && s.firstName !== 'Valeria').slice(2, 5);
  for (const [i, student] of approved.entries()) {
    const createdAt = daysAgo(20 + i * 3);
    const e = student.enrollment;
    const lead = await createLeadWithHistory(
      {
        fullName: student.guardian.fullName, dni: student.guardian.dni, phone: student.guardian.phone, email: student.guardian.email,
        message: `Información para matricular a ${student.firstName}.`, levelId: e.levelId, serviceId: e.serviceId,
        source: pick(['FORMULARIO_WEB', 'WHATSAPP', 'PRESENCIAL']), status: 'MATRICULADO', assignedToId: users.asesora.id,
      },
      {
        steps: ['CONTACTADO', 'INTERESADO', 'PRE_MATRICULADO', 'MATRICULADO'], userId: users.asesora.id, createdAt,
        notes: { MATRICULADO: `Matriculado en el ciclo ${e.period}.` },
      },
    );
    await prisma.preEnrollment.create({
      data: {
        status: 'APROBADA', leadId: lead.id, enrollmentId: e.id,
        studentFirstName: student.firstName, studentLastNameFather: student.lastNameFather, studentLastNameMother: student.lastNameMother,
        studentDni: student.dni, studentBirthDate: student.birthDate, studentPhone: student.phone, studentEmail: student.email,
        levelId: e.levelId, gradeId: e.gradeId, serviceId: e.serviceId, shiftId: e.shiftId,
        guardianFullName: student.guardian.fullName, guardianDni: student.guardian.dni, guardianPhone: student.guardian.phone, guardianEmail: student.guardian.email,
        consentAt: createdAt, reviewedById: users.asesora.id, reviewedAt: new Date(createdAt.getTime() + 4 * 3600000), createdAt,
      },
    });
  }
}

async function seedCms() {
  // Secciones de la web con su contenido inicial (validado con el mismo esquema que usa el panel).
  await prisma.pageSection.createMany({ data: defaultSections() });

  await prisma.workshop.createMany({
    data: [
      { name: 'Ajedrez', description: 'Desarrolla concentración, estrategia y pensamiento lógico.', sortOrder: 0 },
      { name: 'Manualidades', description: 'Creatividad y motricidad a través del arte y el juego.', sortOrder: 1 },
      { name: 'Fútbol', description: 'Trabajo en equipo, disciplina y vida activa.', sortOrder: 2 },
    ],
  });

  // ⚠️ Nombres, carreras y frases DE EJEMPLO para la demo. Las fotos (retratos) son de ingresantes reales:
  // reemplazar estos datos por los verdaderos desde el panel antes de usar la web públicamente.
  // Las fotos las asigna `npm run photos:upload` según el campo "photoKey" de abajo.
  await prisma.admittedStudent.createMany({
    data: [
      { fullName: 'Luis Ríos Mozombite', university: 'UPC', career: 'Arquitectura', year: 2026, quote: 'Los simulacros semanales me dieron confianza para el examen.', sortOrder: 0 },
      { fullName: 'Jhon Pérez Shuña', university: 'UPC', career: 'Derecho', year: 2026, quote: 'Aquí aprendí a organizar mi tiempo y a no rendirme.', sortOrder: 1 },
      { fullName: 'Kevin Cárdenas Vela', university: 'UCSS', career: 'Ingeniería Agraria', year: 2025, quote: 'Gracias a la asesoría de Beca 18 hoy estudio lo que quería.', sortOrder: 2 },
      { fullName: 'María Huamán Torres', university: 'Universidad Continental', career: 'Ingeniería Civil', year: 2025, quote: 'Los profesores siempre tenían tiempo para resolver mis dudas.', sortOrder: 3 },
    ],
  });

  await prisma.faq.createMany({
    data: [
      { question: '¿Qué niveles atienden?', answer: 'Inicial, Primaria, Secundaria y Preuniversitario. También brindamos asesoría para postular a Beca 18.', sortOrder: 0 },
      { question: '¿Cuáles son los horarios?', answer: 'Turno mañana de 8:00 a. m. a 12:00 p. m. y turno tarde de 3:00 p. m. a 6:00 p. m., de lunes a viernes. Los talleres son los sábados.', sortOrder: 1 },
      { question: '¿Cómo ayudan con Beca 18?', answer: 'La asesoría es gratuita: te orientamos sobre requisitos y etapas del concurso, te preparamos para el examen y te acompañamos en la organización de tus documentos.', sortOrder: 2 },
      { question: '¿Qué talleres tienen?', answer: 'Ajedrez, manualidades y fútbol, todos los sábados.', sortOrder: 3 },
      { question: '¿Cómo me matriculo?', answer: 'Llena el formulario de pre-matrícula en nuestra web. Nuestro equipo te contactará para confirmar los datos y darte los siguientes pasos.', sortOrder: 4 },
      { question: '¿Dónde están ubicados?', answer: 'En la calle Nicolás Vela, por el Parque de Pascual Alegre, en Atalaya (Ucayali).', sortOrder: 5 },
    ],
  });

  await prisma.siteSetting.createMany({
    data: [
      { key: 'phone', value: '947 377 284' },
      { key: 'whatsapp', value: '51947377284' },
      { key: 'email', value: 'academianewton2027@gmail.com' },
      { key: 'address', value: 'Calle Nicolás Vela' },
      { key: 'addressReference', value: 'Por el Parque de Pascual Alegre' },
      { key: 'city', value: 'Atalaya, Ucayali' },
      { key: 'slogan', value: 'Tu esfuerzo de hoy construye tu futuro.' },
    ],
  });
}

async function main() {
  const password = process.env.SEED_DEMO_PASSWORD ?? 'TriunfaDemo2026!';
  console.log('🧹 Borrando datos anteriores...');
  await reset();

  console.log('📚 Catálogo académico...');
  const catalog = await seedCatalog();

  console.log('👤 Usuarios demo...');
  const users = await seedUsers(await bcrypt.hash(password, 10));

  console.log('🎒 Alumnos, apoderados y matrículas...');
  const students = await seedStudents(catalog, users);

  console.log('📝 Simulacros y resultados...');
  await seedExams(catalog, students);

  console.log('✅ Asistencia...');
  await seedAttendance(students, users);

  console.log('📨 Solicitudes (leads) e historial...');
  await seedLeads(catalog, users);

  console.log('🧾 Pre-matrículas...');
  await seedPreEnrollments(catalog, users, students);

  console.log('🌐 Contenido de la web...');
  await seedCms();

  await refreshWebCache();

  console.log('\n🎉 Listo. Usuarios de prueba (contraseña: la de SEED_DEMO_PASSWORD):');
  console.table([
    { correo: 'admin@academianewton.pe', rol: 'ADMIN' },
    { correo: 'asesora@academianewton.pe', rol: 'ASESOR' },
    { correo: 'docente@academianewton.pe', rol: 'DOCENTE' },
    { correo: 'alumno@academianewton.pe', rol: 'ALUMNO (Diego, preuniversitario)' },
    { correo: 'apoderado@academianewton.pe', rol: 'APODERADO (madre de Diego y Valeria)' },
  ]);
}

// El seed crea niveles, servicios y turnos con ids NUEVOS. La web guarda el catálogo en caché
// (hasta 1 h), así que hay que avisarle; si no, sus formularios envían ids que ya no existen.
async function refreshWebCache() {
  const url = process.env.WEB_REVALIDATE_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!url || !secret) {
    console.warn('⚠️  Falta WEB_REVALIDATE_URL o REVALIDATE_SECRET en el .env: la web seguirá con el catálogo viejo.');
    console.warn('    Para refrescarla, guarda cualquier sección en Contenido del panel.');
    return;
  }
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': secret },
      body: JSON.stringify({ tags: ['content'] }),
      signal: AbortSignal.timeout(10000),
    });
    console.log(response.ok ? `🔄 Caché de la web refrescada (${url})` : `⚠️  La web respondió ${response.status} al refrescar la caché (¿secreto distinto?)`);
  } catch (error) {
    console.warn(`⚠️  No se pudo avisar a la web (${error.message}). Guarda cualquier sección en Contenido para refrescarla.`);
  }
}

main()
  .catch((error) => {
    console.error('❌ Error en el seed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
