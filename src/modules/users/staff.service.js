// Gestión de cuentas del personal desde el panel (solo ADMIN).
// Reglas:
// - Solo se crean y editan cuentas ASESOR y DOCENTE. Las cuentas ADMIN no se tocan desde aquí
//   (así nadie deja a la academia sin administrador por error).
// - No se borra a nadie: se desactiva (el historial de solicitudes guarda quién hizo cada cosa).
// - Desactivar, cambiar el rol o restablecer la contraseña cierra todas sus sesiones.
// - La contraseña temporal se devuelve UNA sola vez; en la base solo queda su hash.
import bcrypt from 'bcryptjs';
import { badRequest, conflict, forbidden, notFound } from '../../shared/errors.js';
import { temporaryPassword } from '../../shared/passwords.js';

export const MANAGED_ROLES = ['ASESOR', 'DOCENTE'];

const staffSelect = {
  id: true, email: true, fullName: true, role: true, isActive: true, lastLoginAt: true, createdAt: true,
  _count: { select: { assignedLeads: { where: { deletedAt: null, status: { notIn: ['MATRICULADO', 'PERDIDO'] } } } } },
};

const shape = ({ _count, ...user }) => ({ ...user, openLeads: _count.assignedLeads, manageable: MANAGED_ROLES.includes(user.role) });

export function createStaffService({ prisma, hash = (p) => bcrypt.hash(p, 10), newPassword = temporaryPassword }) {
  async function getManageable(id, actor) {
    if (id === actor.id) throw forbidden('No puedes modificar tu propia cuenta desde aquí. Usa "Mi cuenta".');
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, isActive: true } });
    if (!user || !['ADMIN', ...MANAGED_ROLES].includes(user.role)) throw notFound('Usuario no encontrado');
    if (!MANAGED_ROLES.includes(user.role)) throw forbidden('Las cuentas de administración no se modifican desde el panel');
    return user;
  }

  const revokeSessions = (userId) =>
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });

  const service = {
    async list({ role, status } = {}) {
      const where = { role: role ? role : { in: ['ADMIN', ...MANAGED_ROLES] } };
      if (status) where.isActive = status === 'ACTIVO';
      const users = await prisma.user.findMany({ where, select: staffSelect, orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }] });
      return users.map(shape);
    },

    async create({ fullName, email, role }) {
      if (!MANAGED_ROLES.includes(role)) throw badRequest('Solo se pueden crear cuentas de asesora o docente');
      if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
        throw conflict('Ya existe una cuenta con ese correo');
      }
      const password = newPassword();
      const user = await prisma.user.create({
        data: { fullName, email, role, passwordHash: await hash(password) },
        select: staffSelect,
      });
      return { user: shape(user), temporaryPassword: password };
    },

    async update(id, data, actor) {
      const { role: previousRole, isActive: wasActive } = await getManageable(id, actor);
      if (data.role && !MANAGED_ROLES.includes(data.role)) throw badRequest('Rol no permitido');
      const user = await prisma.user.update({ where: { id }, data, select: staffSelect });
      // Si pierde acceso o cambia de permisos, sus sesiones abiertas dejan de servir.
      if ((data.isActive === false && wasActive) || (data.role && data.role !== previousRole)) await revokeSessions(id);
      return shape(user);
    },

    async resetPassword(id, actor) {
      const current = await getManageable(id, actor);
      if (!current.isActive) throw badRequest('Activa la cuenta antes de restablecer la contraseña');
      const password = newPassword();
      await prisma.user.update({ where: { id }, data: { passwordHash: await hash(password) } });
      await revokeSessions(id);
      return { temporaryPassword: password };
    },
  };
  return service;
}
