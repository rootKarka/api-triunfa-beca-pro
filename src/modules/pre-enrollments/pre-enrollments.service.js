// Reglas de negocio de la pre-matrícula.
//
// Flujo:
//   Web: la familia envía el formulario → se crea la pre-matrícula PENDIENTE y se vincula a un lead
//        (si ya había una solicitud activa con ese celular, se reutiliza; si no, se crea una).
//   Panel: la asesora APRUEBA → en una sola transacción se crean alumno, apoderado, sus usuarios
//        y la matrícula; el lead pasa a MATRICULADO. O RECHAZA con un motivo → el lead pasa a PERDIDO.
import bcrypt from 'bcryptjs';
import { badRequest, conflict, notFound } from '../../shared/errors.js';
import { DomainEvents, publish } from '../../shared/events.js';
import { pageMeta, toPrismaPage } from '../../shared/pagination.js';
import { canTransition } from '../leads/leads.state.js';
import { temporaryPassword } from '../../shared/passwords.js';

// Ciclo académico según la fecha: enero–julio = "AAAA-I", agosto–diciembre = "AAAA-II".
export function currentPeriod(date = new Date()) {
  return `${date.getFullYear()}-${date.getMonth() < 7 ? 'I' : 'II'}`;
}

// Contraseña temporal legible, se muestra UNA sola vez a la asesora para que la entregue.

export function createPreEnrollmentsService({ repository, withTransaction, catalogService }) {
  async function getOrFail(id) {
    const preEnrollment = await repository.findById(id);
    if (!preEnrollment) throw notFound('Pre-matrícula no encontrada');
    return preEnrollment;
  }

  const toRecord = ({ student, academic, guardian }, extra) => ({
    studentFirstName: student.firstName,
    studentLastNameFather: student.lastNameFather,
    studentLastNameMother: student.lastNameMother,
    studentDni: student.dni,
    studentBirthDate: student.birthDate,
    studentPhone: student.phone,
    studentEmail: student.email,
    levelId: academic.levelId,
    gradeId: academic.gradeId,
    serviceId: academic.serviceId,
    shiftId: academic.shiftId,
    guardianFullName: guardian.fullName,
    guardianDni: guardian.dni,
    guardianPhone: guardian.phone,
    guardianEmail: guardian.email,
    ...extra,
  });

  return {
    // La asesora completa los datos de una solicitud existente (familia que llegó por
    // WhatsApp, en persona, por el asistente o por "¿Quieres más información?").
    async createFromLead(leadId, input, user) {
      if (await repository.findPendingByStudentDni(input.student.dni)) {
        throw conflict('Ya hay una pre-matrícula pendiente con el DNI de este alumno.');
      }
      await catalogService.assertAcademicSelection(input.academic);

      return withTransaction(async (repo) => {
        const lead = await repo.findLeadForPreEnrollment(leadId);
        if (!lead) throw notFound('Solicitud no encontrada');
        if (lead.preEnrollment) throw conflict('Esta solicitud ya tiene una pre-matrícula.');
        if (lead.status === 'PERDIDO') throw badRequest('Reabre la solicitud (pásala a Contactada) antes de registrar la pre-matrícula.');
        if (lead.status === 'MATRICULADO') throw badRequest('Esta solicitud ya terminó su proceso.');

        const preEnrollment = await repo.create(toRecord(input, { leadId: lead.id, consentAt: new Date() }));
        // Solicitudes que ya decían "pre-matriculada" sin datos (versiones anteriores) solo se completan.
        if (lead.status !== 'PRE_MATRICULADO') {
          await repo.moveLead(lead.id, {
            fromStatus: lead.status,
            toStatus: 'PRE_MATRICULADO',
            userId: user.id,
            note: `Pre-matrícula registrada en el panel por ${user.fullName ?? 'el personal'}.`,
          });
        }
        return preEnrollment;
      });
    },

    async createFromPublicForm({ student, academic, guardian }) {
      if (await repository.findPendingByStudentDni(student.dni)) {
        throw conflict('Ya recibimos una pre-matrícula para este DNI. Te contactaremos pronto.');
      }
      await catalogService.assertAcademicSelection(academic);

      const now = new Date();
      const result = await withTransaction(async (repo) => {
        let lead = await repo.findActiveLeadByPhones([guardian.phone, student.phone]);
        let leadCreated = false;

        if (lead) {
          if (canTransition(lead.status, 'PRE_MATRICULADO')) {
            await repo.moveLead(lead.id, {
              fromStatus: lead.status,
              toStatus: 'PRE_MATRICULADO',
              note: 'Envió la pre-matrícula desde la web.',
            });
          }
        } else {
          lead = await repo.createLead({
            fullName: guardian.fullName,
            dni: guardian.dni,
            phone: guardian.phone,
            email: guardian.email,
            levelId: academic.levelId,
            serviceId: academic.serviceId,
            message: `Pre-matrícula web para ${student.firstName} ${student.lastNameFather}.`,
            source: 'FORMULARIO_WEB',
            status: 'PRE_MATRICULADO',
            consentAt: now,
          });
          leadCreated = true;
        }

        const preEnrollment = await repo.create(toRecord({ student, academic, guardian }, { leadId: lead.id, consentAt: now }));

        return { preEnrollment, leadId: lead.id, leadCreated };
      });

      if (result.leadCreated) publish(DomainEvents.LEAD_CREATED, { leadId: result.leadId });
      return result.preEnrollment;
    },

    async list(query) {
      const where = {};
      if (query.status) where.status = query.status;
      if (query.q) {
        where.OR = [
          { studentFirstName: { contains: query.q, mode: 'insensitive' } },
          { studentLastNameFather: { contains: query.q, mode: 'insensitive' } },
          { studentDni: { contains: query.q } },
          { guardianFullName: { contains: query.q, mode: 'insensitive' } },
        ];
      }
      const [{ items, total }, groups] = await Promise.all([
        repository.list({ where, ...toPrismaPage(query) }),
        repository.countByStatus(),
      ]);
      // Contadores por estado para las pestañas del panel.
      const counts = Object.fromEntries(groups.map((g) => [g.status, g._count._all]));
      return { items, meta: { ...pageMeta(query, total), counts } };
    },

    getById: getOrFail,

    async approve(id, reviewer) {
      const preEnrollment = await getOrFail(id);
      if (preEnrollment.status !== 'PENDIENTE') {
        throw badRequest(`Esta pre-matrícula ya fue ${preEnrollment.status.toLowerCase()}`);
      }

      const period = currentPeriod();
      // Se calculan antes de la transacción (bcrypt es lento) para que la transacción sea corta.
      const studentPassword = temporaryPassword();
      const guardianPassword = temporaryPassword();
      const [studentHash, guardianHash] = await Promise.all([
        bcrypt.hash(studentPassword, 10),
        bcrypt.hash(guardianPassword, 10),
      ]);

      const result = await withTransaction(async (repo) => {
        const p = preEnrollment;
        const credentials = [];

        // 1. Alumno (se reutiliza si ya existe por DNI, por ejemplo si estudió en un ciclo anterior).
        const student = (await repo.findStudentByDni(p.studentDni)) ?? (await repo.createStudent({
          firstName: p.studentFirstName,
          lastNameFather: p.studentLastNameFather,
          lastNameMother: p.studentLastNameMother,
          dni: p.studentDni,
          birthDate: p.studentBirthDate,
          phone: p.studentPhone,
          email: p.studentEmail,
        }));

        // 2. Apoderado (se reutiliza si ya tiene otro hijo en la academia) y su vínculo con el alumno.
        const guardian = (await repo.findGuardianByDni(p.guardianDni)) ?? (await repo.createGuardian({
          fullName: p.guardianFullName,
          dni: p.guardianDni,
          phone: p.guardianPhone,
          email: p.guardianEmail,
        }));
        await repo.linkStudentGuardian(student.id, guardian.id);

        // 3. Matrícula del ciclo actual (una por alumno y ciclo).
        if (await repo.findEnrollment(student.id, period)) {
          throw conflict(`El alumno ya está matriculado en el ciclo ${period}`);
        }
        const enrollment = await repo.createEnrollment({
          studentId: student.id,
          levelId: p.levelId,
          gradeId: p.gradeId,
          serviceId: p.serviceId,
          shiftId: p.shiftId,
          period,
        });

        // 4. Usuarios para la app (si aún no tienen y el correo no está en uso).
        if (!student.userId && !(await repo.findUserByEmail(p.studentEmail))) {
          const user = await repo.createUser({
            email: p.studentEmail,
            fullName: `${p.studentFirstName} ${p.studentLastNameFather} ${p.studentLastNameMother}`,
            role: 'ALUMNO',
            passwordHash: studentHash,
          });
          await repo.linkStudentUser(student.id, user.id);
          credentials.push({ role: 'ALUMNO', email: user.email, temporaryPassword: studentPassword });
        }
        if (p.guardianEmail && !guardian.userId && !(await repo.findUserByEmail(p.guardianEmail))) {
          const user = await repo.createUser({
            email: p.guardianEmail,
            fullName: p.guardianFullName,
            role: 'APODERADO',
            passwordHash: guardianHash,
          });
          await repo.linkGuardianUser(guardian.id, user.id);
          credentials.push({ role: 'APODERADO', email: user.email, temporaryPassword: guardianPassword });
        }

        // 5. Cerrar la pre-matrícula y el lead.
        await repo.markApproved(p.id, { reviewedById: reviewer.id, enrollmentId: enrollment.id });
        if (p.lead && canTransition(p.lead.status, 'MATRICULADO')) {
          await repo.moveLead(p.lead.id, {
            fromStatus: p.lead.status,
            toStatus: 'MATRICULADO',
            userId: reviewer.id,
            note: `Matriculado en el ciclo ${period}.`,
          });
        }

        return { enrollmentId: enrollment.id, studentId: student.id, period, credentials };
      });

      publish(DomainEvents.PRE_ENROLLMENT_APPROVED, { preEnrollmentId: id, ...result, credentials: undefined });
      return result;
    },

    async reject(id, { reason }, reviewer) {
      const preEnrollment = await getOrFail(id);
      if (preEnrollment.status !== 'PENDIENTE') {
        throw badRequest(`Esta pre-matrícula ya fue ${preEnrollment.status.toLowerCase()}`);
      }

      await withTransaction(async (repo) => {
        await repo.markRejected(id, { reviewedById: reviewer.id, reason });
        if (preEnrollment.lead && canTransition(preEnrollment.lead.status, 'PERDIDO')) {
          await repo.moveLead(preEnrollment.lead.id, {
            fromStatus: preEnrollment.lead.status,
            toStatus: 'PERDIDO',
            userId: reviewer.id,
            note: `Pre-matrícula rechazada: ${reason}`,
          });
        }
      });
      return getOrFail(id);
    },
  };
}
