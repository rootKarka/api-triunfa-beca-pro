// Máquina de estados del lead: define qué cambios de estado están permitidos.
//
//   NUEVO → CONTACTADO → INTERESADO → PRE_MATRICULADO → MATRICULADO
//     └──────────┴────────────┴──────────────┴──→ PERDIDO ──→ CONTACTADO (se reabre)
//
// - Se puede avanzar saltando pasos (ej. arrastrar en el kanban de NUEVO a INTERESADO).
// - No se puede retroceder, salvo reabrir un lead PERDIDO.
// - MATRICULADO es final y solo se alcanza al aprobar una pre-matrícula o manualmente desde PRE_MATRICULADO.
export const LEAD_FLOW = ['NUEVO', 'CONTACTADO', 'INTERESADO', 'PRE_MATRICULADO', 'MATRICULADO'];
export const LEAD_STATUSES = [...LEAD_FLOW, 'PERDIDO'];

export function canTransition(from, to) {
  if (from === to) return false;
  if (from === 'MATRICULADO') return false;
  if (to === 'PERDIDO') return true;
  if (from === 'PERDIDO') return to === 'CONTACTADO';
  if (to === 'MATRICULADO') return from === 'PRE_MATRICULADO';
  return LEAD_FLOW.indexOf(to) > LEAD_FLOW.indexOf(from);
}

export function allowedTransitions(from) {
  return LEAD_STATUSES.filter((to) => canTransition(from, to));
}
