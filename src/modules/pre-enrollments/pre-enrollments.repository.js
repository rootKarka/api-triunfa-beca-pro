// Acceso a datos de pre-matrículas y de las entidades que se crean al aprobarlas.
// Se construye con un cliente de Prisma, que puede ser el normal o el de una transacción (tx):
// así el service puede ejecutar varios pasos "todo o nada".
const listSelect = {
  id: true,
  status: true,
  createdAt: true,
  studentFirstName: true,
  studentLastNameFather: true,
  studentLastNameMother: true,
  studentDni: true,
  guardianFullName: true,
  guardianPhone: true,
  level: { select: { id: true, name: true } },
  grade: { select: { id: true, name: true } },
  service: { select: { id: true, name: true } },
  shift: { select: { id: true, name: true, startTime: true, endTime: true } },
};

const ACTIVE_LEAD = { deletedAt: null, status: { notIn: ['MATRICULADO', 'PERDIDO'] } };

export function createPreEnrollmentsRepository(db) {
  return {
    // ── Pre-matrículas ──
    findPendingByStudentDni(studentDni) {
      return db.preEnrollment.findFirst({ where: { studentDni, status: 'PENDIENTE' }, select: { id: true } });
    },

    create(data) {
      return db.preEnrollment.create({ data, select: { id: true, createdAt: true } });
    },

    async list({ where, skip, take }) {
      const [items, total] = await Promise.all([
        db.preEnrollment.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, select: listSelect }),
        db.preEnrollment.count({ where }),
      ]);
      return { items, total };
    },

    countByStatus() {
      return db.preEnrollment.groupBy({ by: ['status'], _count: { _all: true } });
    },

    findById(id) {
      return db.preEnrollment.findUnique({
        where: { id },
        include: {
          level: { select: { id: true, name: true } },
          grade: { select: { id: true, name: true } },
          service: { select: { id: true, name: true } },
          shift: { select: { id: true, name: true, days: true, startTime: true, endTime: true } },
          lead: { select: { id: true, status: true } },
          enrollment: { select: { id: true, studentId: true, period: true } },
        },
      });
    },

    markApproved(id, { reviewedById, enrollmentId }) {
      return db.preEnrollment.update({
        where: { id },
        data: { status: 'APROBADA', reviewedById, reviewedAt: new Date(), enrollmentId },
      });
    },

    markRejected(id, { reviewedById, reason }) {
      return db.preEnrollment.update({
        where: { id },
        data: { status: 'RECHAZADA', reviewedById, reviewedAt: new Date(), rejectionReason: reason },
      });
    },

    // ── Leads vinculados ──
    findLeadForPreEnrollment(id) {
      return db.lead.findFirst({
        where: { id, deletedAt: null },
        select: { id: true, status: true, assignedToId: true, preEnrollment: { select: { id: true } } },
      });
    },

    findActiveLeadByPhones(phones) {
      return db.lead.findFirst({
        where: { ...ACTIVE_LEAD, phone: { in: phones }, preEnrollment: { is: null } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true },
      });
    },

    createLead(data) {
      return db.lead.create({ data, select: { id: true } });
    },

    async moveLead(leadId, { fromStatus, toStatus, userId, note }) {
      await db.lead.update({ where: { id: leadId }, data: { status: toStatus } });
      await db.leadActivity.create({
        data: { leadId, userId, type: 'STATUS_CHANGE', fromStatus, toStatus, note },
      });
    },

    // ── Alumno, apoderado, usuarios y matrícula (al aprobar) ──
    findStudentByDni(dniValue) {
      return db.student.findUnique({ where: { dni: dniValue } });
    },

    createStudent(data) {
      return db.student.create({ data });
    },

    findGuardianByDni(dniValue) {
      return db.guardian.findUnique({ where: { dni: dniValue } });
    },

    createGuardian(data) {
      return db.guardian.create({ data });
    },

    linkStudentGuardian(studentId, guardianId) {
      return db.studentGuardian.upsert({
        where: { studentId_guardianId: { studentId, guardianId } },
        create: { studentId, guardianId },
        update: {},
      });
    },

    findEnrollment(studentId, period) {
      return db.enrollment.findUnique({ where: { studentId_period: { studentId, period } } });
    },

    createEnrollment(data) {
      return db.enrollment.create({ data, select: { id: true } });
    },

    findUserByEmail(emailValue) {
      return db.user.findUnique({ where: { email: emailValue }, select: { id: true } });
    },

    createUser(data) {
      return db.user.create({ data, select: { id: true, email: true, role: true } });
    },

    linkStudentUser(studentId, userId) {
      return db.student.update({ where: { id: studentId }, data: { userId } });
    },

    linkGuardianUser(guardianId, userId) {
      return db.guardian.update({ where: { id: guardianId }, data: { userId } });
    },
  };
}
