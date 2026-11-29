// Controller: traduce HTTP ↔ service. Sin lógica de negocio.
export function createAuthController(authService) {
  return {
    async login(req, res) {
      const result = await authService.login(req.valid.body);
      res.json({ data: result });
    },

    async refresh(req, res) {
      const result = await authService.refresh(req.valid.body);
      res.json({ data: result });
    },

    async logout(req, res) {
      await authService.logout(req.valid.body);
      res.status(204).end();
    },

    async logoutAll(req, res) {
      await authService.logoutAll(req.user.id);
      res.status(204).end();
    },

    async changePassword(req, res) {
      const session = await authService.changePassword(req.user.id, req.valid.body);
      res.json({ data: { ...session, message: 'Contraseña actualizada. Cerramos tus otras sesiones.' } });
    },

    async me(req, res) {
      const profile = await authService.me(req.user.id);
      res.json({ data: profile });
    },
  };
}
