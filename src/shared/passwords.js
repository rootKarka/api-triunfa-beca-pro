// Contraseñas temporales para cuentas creadas por el personal (se muestran una sola vez).
// 6 bytes aleatorios → 8 caracteres base64url (48 bits), con prefijo para reconocerlas.
import { randomBytes } from 'node:crypto';

export function temporaryPassword() {
  return `Tb-${randomBytes(6).toString('base64url')}`;
}
