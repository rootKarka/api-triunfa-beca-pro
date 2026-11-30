// Fechas en hora de Perú. El servidor (Render) corre en UTC: a las 8 p. m. en Atalaya ya es "mañana" en UTC,
// así que "hoy" siempre se calcula en America/Lima.
const TIME_ZONE = 'America/Lima';

// "AAAA-MM-DD" del día actual en Perú.
export function todayInPeru(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

// Fecha "AAAA-MM-DD" → Date a medianoche UTC (así se guardan las columnas @db.Date).
export const dateOnly = (isoDate) => new Date(`${isoDate}T00:00:00.000Z`);

// Suma días a una fecha "AAAA-MM-DD".
export function addDays(isoDate, days) {
  const date = dateOnly(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Días hábiles (lunes a viernes) entre dos fechas "AAAA-MM-DD", ambas incluidas.
export function weekdaysBetween(from, to) {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const weekday = dateOnly(day).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.push(day);
  }
  return days;
}

// Minutos transcurridos del día en Perú (08:15 → 495). Sirve para saber si alguien llegó tarde.
export function minutesNowInPeru(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

// "08:00" → 480
export const minutesOf = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + (m || 0);
};

// ¿Es sábado o domingo? (fecha "AAAA-MM-DD")
export const isWeekend = (isoDate) => [0, 6].includes(dateOnly(isoDate).getUTCDay());
