// Service: reglas de negocio de la autenticación. No sabe nada de HTTP ni de Prisma.
import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { unauthorized, notFound } from '../../shared/errors.js';

// Hash falso para comparar cuando el correo no existe: así la respuesta tarda lo mismo
// y nadie puede averiguar qué correos están registrados midiendo el tiempo.
const DUMMY_HASH = bcrypt.hashSync('usuario-inexistente', 10);

export function createAuthService({ authRepository, tokens }) {
  async function issueSession(user) {
    const refresh = tokens.generateRefreshToken();
    await authRepository.createRefreshToken({
      userId: user.id,
      tokenHash: refresh.tokenHash,
      expiresAt: refresh.expiresAt,
    });
    return {
      accessToken: tokens.signAccessToken(user),
      accessTokenExpiresIn: env.ACCESS_TOKEN_TTL,
      refreshToken: refresh.token,
      refreshTokenExpiresAt: refresh.expiresAt.toISOString(),
    };
  }

  return {
    async login({ email, password }) {
      const user = await authRepository.findUserByEmail(email);
      const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

      if (!user || !passwordOk || !user.isActive) {
        // Mismo mensaje en todos los casos: no revelamos si el correo existe.
        throw unauthorized('Correo o contraseña incorrectos');
      }

      await authRepository.updateLastLogin(user.id);
      const session = await issueSession(user);
      const profile = await authRepository.findUserWithProfile(user.id);
      return { ...session, user: profile };
    },

    async refresh({ refreshToken }) {
      const stored = await authRepository.findRefreshToken(tokens.hashToken(refreshToken));

      if (!stored) throw unauthorized('Sesión inválida. Inicia sesión nuevamente.');

      // Si alguien usa un refresh token ya revocado, puede ser un token robado:
      // por seguridad se cierran TODAS las sesiones de ese usuario.
      if (stored.revokedAt) {
        await authRepository.revokeAllForUser(stored.userId);
        throw unauthorized('Sesión inválida. Inicia sesión nuevamente.');
      }

      if (stored.expiresAt < new Date() || !stored.user.isActive) {
        throw unauthorized('La sesión expiró. Inicia sesión nuevamente.');
      }

      const next = tokens.generateRefreshToken();
      await authRepository.rotateRefreshToken(stored.id, {
        userId: stored.userId,
        tokenHash: next.tokenHash,
        expiresAt: next.expiresAt,
      });

      return {
        accessToken: tokens.signAccessToken(stored.user),
        accessTokenExpiresIn: env.ACCESS_TOKEN_TTL,
        refreshToken: next.token,
        refreshTokenExpiresAt: next.expiresAt.toISOString(),
      };
    },

    // Cambia la contraseña y cierra todas las demás sesiones (por si alguien más conocía la anterior).
    async changePassword(userId, { currentPassword, newPassword }) {
      const user = await authRepository.findUserById(userId);
      if (!user || !user.isActive) throw unauthorized();
      if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
        throw unauthorized('La contraseña actual no es correcta');
      }
      await authRepository.updatePassword(userId, await bcrypt.hash(newPassword, 10));
      await authRepository.revokeAllForUser(userId);
      return issueSession(user); // tokens nuevos para el dispositivo desde el que se cambió
    },

    async logout({ refreshToken }) {
      await authRepository.revokeRefreshToken(tokens.hashToken(refreshToken));
    },

    async logoutAll(userId) {
      await authRepository.revokeAllForUser(userId);
    },

    async me(userId) {
      const profile = await authRepository.findUserWithProfile(userId);
      if (!profile) throw notFound('Usuario no encontrado');
      return profile;
    },
  };
}
