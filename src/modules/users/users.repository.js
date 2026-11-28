// Consultas de usuarios del personal (admin, asesores, docentes).
export const STAFF_ROLES = ['ADMIN', 'ASESOR', 'DOCENTE'];

export function createUsersRepository(prisma) {
  return {
    listStaff({ role } = {}) {
      return prisma.user.findMany({
        where: { isActive: true, role: role ? role : { in: STAFF_ROLES } },
        select: { id: true, fullName: true, email: true, role: true },
        orderBy: { fullName: 'asc' },
      });
    },

    findActiveStaff(id, roles = STAFF_ROLES) {
      return prisma.user.findFirst({
        where: { id, isActive: true, role: { in: roles } },
        select: { id: true, fullName: true, role: true },
      });
    },

    findById(id) {
      return prisma.user.findUnique({ where: { id }, select: { id: true, fullName: true, role: true } });
    },
  };
}
