// Repository: único lugar del módulo que habla con la base de datos.
export function createAuthRepository(prisma) {
  return {
    findUserByEmail(email) {
      return prisma.user.findUnique({ where: { email } });
    },

    findUserWithProfile(id) {
      return prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          student: {
            select: { id: true, firstName: true, lastNameFather: true, lastNameMother: true },
          },
          guardian: {
            select: {
              id: true,
              fullName: true,
              students: {
                select: {
                  relationship: true,
                  student: { select: { id: true, firstName: true, lastNameFather: true } },
                },
              },
            },
          },
        },
      });
    },

    findUserById(id) {
      return prisma.user.findUnique({ where: { id } });
    },

    updatePassword(id, passwordHash) {
      return prisma.user.update({ where: { id }, data: { passwordHash } });
    },

    updateLastLogin(id) {
      return prisma.user.update({ where: { id }, data: { lastLoginAt: new Date() } });
    },

    createRefreshToken({ userId, tokenHash, expiresAt }) {
      return prisma.refreshToken.create({ data: { userId, tokenHash, expiresAt } });
    },

    findRefreshToken(tokenHash) {
      return prisma.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: { select: { id: true, fullName: true, role: true, isActive: true } } },
      });
    },

    // Rotación: revoca el token usado y crea uno nuevo en una sola transacción.
    rotateRefreshToken(oldId, { userId, tokenHash, expiresAt }) {
      return prisma.$transaction([
        prisma.refreshToken.update({ where: { id: oldId }, data: { revokedAt: new Date() } }),
        prisma.refreshToken.create({ data: { userId, tokenHash, expiresAt } }),
      ]);
    },

    revokeRefreshToken(tokenHash) {
      return prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },

    revokeAllForUser(userId) {
      return prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    },
  };
}
