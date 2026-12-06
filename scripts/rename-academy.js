// Cambio de nombre: "Triunfa Beca" → "Academia Newton" en los datos que ya están en la base.
// Solo reemplaza textos (no borra nada) y se puede correr varias veces sin problema.
//
//   node scripts/rename-academy.js           → muestra qué cambiaría (no guarda nada)
//   node scripts/rename-academy.js --apply   → guarda los cambios
//
// No toca el historial (leads, chats, pre-matrículas): eso es lo que se registró en su momento.
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const apply = process.argv.includes('--apply');
const prisma = new PrismaClient();

// El orden importa: primero las frases más largas.
const REPLACEMENTS = [
  ['Triunfa Beca | Academia preuniversitaria en Atalaya', 'Academia Newton | Preuniversitaria en Atalaya'],
  ['Academia Triunfa Beca', 'Academia Newton'],
  ['Triunfa Beca', 'Academia Newton'],
  ['Profe Triunfa', 'Profe Newton'],
  ['triunfabeca@gmail.com', 'academianewton2027@gmail.com'],
  ['@triunfabeca.pe', '@academianewton.pe'],
];

// Arma replace(replace(...col...)) para Postgres.
function replaced(column) {
  return REPLACEMENTS.reduce(
    (sql, [from, to]) => `replace(${sql}, '${from.replace(/'/g, "''")}', '${to.replace(/'/g, "''")}')`,
    column,
  );
}
const matches = (column) =>
  REPLACEMENTS.map(([from]) => `${column} LIKE '%${from.replace(/'/g, "''")}%'`).join(' OR ');

// [tabla, columna, ¿es JSON?]
const TARGETS = [
  ['page_sections', 'content', true],
  ['site_settings', 'value', false],
  ['users', 'email', false],
  ['users', 'full_name', false],
  ['students', 'email', false],
  ['guardians', 'email', false],
  ['faqs', 'question', false],
  ['faqs', 'answer', false],
  ['workshops', 'description', false],
  ['admitted_students', 'quote', false],
  ['levels', 'description', false],
  ['services', 'description', false],
];

async function main() {
  // Un correo nuevo no puede chocar con una cuenta que ya exista.
  const clash = await prisma.$queryRawUnsafe(`
    SELECT u.email FROM users u
    JOIN users n ON n.email = replace(u.email, '@triunfabeca.pe', '@academianewton.pe')
    WHERE u.email LIKE '%@triunfabeca.pe'`);
  if (clash.length) throw new Error(`Ya existen cuentas con el correo nuevo: ${clash.map((r) => r.email).join(', ')}`);

  let total = 0;
  await prisma.$transaction(async (tx) => {
    for (const [table, column, json] of TARGETS) {
      const col = json ? `${column}::text` : column;
      const rows = await tx.$queryRawUnsafe(
        `SELECT ${col} AS before, ${replaced(col)} AS after FROM ${table} WHERE ${matches(col)}`,
      );
      if (!rows.length) continue;
      console.log(`\n${table}.${column}: ${rows.length} fila(s)`);
      for (const { before, after } of rows) {
        console.log(json ? '  (contenido de sección)' : `  "${before}" → "${after}"`);
      }
      total += rows.length;
      if (apply) {
        const set = json ? `${replaced(col)}::jsonb` : replaced(col);
        await tx.$executeRawUnsafe(`UPDATE ${table} SET ${column} = ${set} WHERE ${matches(col)}`);
      }
    }
  }, { timeout: 60_000 });

  if (!total) console.log('No hay nada que cambiar: la base ya usa el nombre nuevo.');
  else if (apply) console.log(`\n✅ ${total} fila(s) actualizadas.`);
  else console.log(`\n(Simulación) ${total} fila(s) cambiarían. Corre con --apply para guardar.`);
}

main()
  .catch((error) => {
    console.error('❌', error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
