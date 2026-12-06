// Sube las fotos iniciales de la academia a Cloudinary y las coloca en la web.
// Uso (desde la carpeta api/):   npm run photos:upload -- ../fotos-web
//
// - Portada: 3 fotos del collage.     - Beca 18: foto de la charla.
// - Talleres: Manualidades y Fútbol.   - El resto (retratos, otras fotos) se sube y se lista su URL.
// Se puede ejecutar varias veces: las fotos se reemplazan, no se duplican.
import { openAsBlob } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { isCloudinaryConfigured, uploadImageFromServer } from '../src/infra/storage/cloudinary.js';
import { parseSectionContent, defaultSections } from '../src/modules/cms/sections/index.js';
import { revalidateWeb } from '../src/infra/web-revalidator.js';

const HERO = [
  ['portada-aula-primaria', 'Estudiantes de primaria trabajando en el aula de Academia Newton'],
  ['portada-aula-secundaria', 'Estudiantes de secundaria resolviendo ejercicios en clase'],
  ['portada-clase-con-docente', 'Docente acompañando a sus estudiantes en una clase'],
];
const BECA18 = ['beca18-charla', 'Charla informativa sobre Beca 18 con estudiantes'];
const WORKSHOPS = { Manualidades: 'taller-manualidades', 'Fútbol': 'taller-futbol-cancha' };
// Retratos → ingresantes de ejemplo del seed (por nombre).
const ADMITTED = {
  'Luis Ríos Mozombite': 'retrato-fondo-rojo',
  'Jhon Pérez Shuña': 'retrato-fondo-azul',
  'Kevin Cárdenas Vela': 'retrato-fondo-amarillo',
};

const folderFor = (name) =>
  name.startsWith('retrato') ? 'ingresantes' : name.startsWith('taller') ? 'talleres' : 'secciones';

async function main() {
  const dir = path.resolve(process.argv[2] ?? '../fotos-web');
  if (!isCloudinaryConfigured()) {
    throw new Error('Configura CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET en .env');
  }

  const files = (await readdir(dir)).filter((f) => /\.(webp|jpe?g|png)$/i.test(f));
  if (files.length === 0) throw new Error(`No hay imágenes en ${dir}`);

  console.log(`📤 Subiendo ${files.length} fotos desde ${dir}...`);
  const uploaded = {};
  for (const fileName of files) {
    const name = path.parse(fileName).name;
    const result = await uploadImageFromServer({
      file: await openAsBlob(path.join(dir, fileName)),
      fileName,
      subfolder: folderFor(name),
      publicId: name,
    });
    uploaded[name] = result;
    console.log(`   ✓ ${name}`);
  }

  const prisma = new PrismaClient();
  try {
    const defaults = Object.fromEntries(defaultSections().map((s) => [s.key, s]));
    const getSection = async (key) =>
      (await prisma.pageSection.findUnique({ where: { key } })) ?? defaults[key];
    const saveSection = (key, content, sortOrder) =>
      prisma.pageSection.upsert({
        where: { key },
        create: { key, content, sortOrder },
        update: { content },
      });

    // Portada
    const heroImages = HERO.filter(([n]) => uploaded[n]).map(([n, alt]) => ({
      image: { url: uploaded[n].url, publicId: uploaded[n].publicId, alt },
    }));
    if (heroImages.length) {
      const hero = await getSection('hero');
      await saveSection('hero', parseSectionContent('hero', { ...hero.content, images: heroImages }), hero.sortOrder);
      console.log(`🖼  Portada: ${heroImages.length} fotos asignadas`);
    }

    // Beca 18
    const [becaName, becaAlt] = BECA18;
    if (uploaded[becaName]) {
      const beca = await getSection('beca18');
      const image = { url: uploaded[becaName].url, publicId: uploaded[becaName].publicId, alt: becaAlt };
      await saveSection('beca18', parseSectionContent('beca18', { ...beca.content, image }), beca.sortOrder);
      console.log('🖼  Beca 18: foto asignada');
    }

    // Talleres
    for (const [workshopName, photo] of Object.entries(WORKSHOPS)) {
      if (!uploaded[photo]) continue;
      const { count } = await prisma.workshop.updateMany({
        where: { name: workshopName },
        data: { imageUrl: uploaded[photo].url },
      });
      console.log(`🖼  Taller ${workshopName}: ${count ? 'foto asignada' : 'no existe en la base, se omitió'}`);
    }

    // Ingresantes
    for (const [fullName, photo] of Object.entries(ADMITTED)) {
      if (!uploaded[photo]) continue;
      const { count } = await prisma.admittedStudent.updateMany({ where: { fullName }, data: { photoUrl: uploaded[photo].url } });
      console.log(`🖼  Ingresante ${fullName}: ${count ? 'foto asignada' : 'no existe en la base, se omitió'}`);
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log('\n📋 URLs de todas las fotos (para usarlas en el panel o en ingresantes):');
  for (const [name, { url }] of Object.entries(uploaded)) console.log(`   ${name}: ${url}`);

  await revalidateWeb(['content']);
  console.log('\n🎉 Listo.');
}

main().catch((error) => {
  console.error('❌', error.message);
  process.exitCode = 1;
});
