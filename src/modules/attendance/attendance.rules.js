// Reglas de asistencia (funciones puras, sin base de datos): las usa el service y se prueban aparte.
import { addDays, isWeekend, minutesNowInPeru, minutesOf, todayInPeru } from '../../shared/dates.js';

export const LATE_TOLERANCE_MINUTES = 15; // con QR: después de la hora de entrada + 15 min es tardanza
export const TEACHER_EDIT_DAYS = 7;

// ¿Qué puede hacer este usuario con la lista de esta fecha? (el panel lo usa para bloquear la tabla)
export function rollPermissions(date, user, today = todayInPeru()) {
  const result = (reason) => ({ editable: !reason, reason: reason ?? null, canRemoveQr: user.role === 'ADMIN' });
  if (date > today) return result('No se puede marcar asistencia de días que aún no llegan.');
  if (isWeekend(date)) return result('Los sábados y domingos no hay clases.');
  if (user.role !== 'ADMIN' && user.role !== 'DOCENTE') return result('Tu rol puede ver la asistencia, pero no marcarla.');
  if (user.role === 'DOCENTE' && date < addDays(today, -TEACHER_EDIT_DAYS)) {
    return result(`Solo puedes corregir hasta ${TEACHER_EDIT_DAYS} días atrás. Para fechas anteriores, pídeselo al administrador.`);
  }
  return result(null);
}

// Con QR: tardanza si llega después de la hora de entrada de su turno + tolerancia.
export function statusForScan(shiftStartTime, nowMinutes = minutesNowInPeru()) {
  if (!shiftStartTime) return 'PRESENTE';
  return nowMinutes > minutesOf(shiftStartTime) + LATE_TOLERANCE_MINUTES ? 'TARDANZA' : 'PRESENTE';
}
