// Secciones de la web pública: qué se puede editar en cada una y su contenido inicial.
//
// - "fields": campos editables desde el panel (de aquí sale la validación y el formulario).
// - "dataSource": la sección además muestra registros de una tabla que se editan aparte
//   (ej. la sección "niveles" muestra las filas de la tabla levels).
// - "kind: 'meta'": no es una sección visible, son datos de la página (SEO).
// - "defaults": contenido con el que arranca (lo usa el seed).
//
// Para agregar una sección nueva: se agrega aquí y se diseña su componente en Next.js.
import { button, icon, image, list, text, textarea, url } from './fields.js';

const eyebrow = text('Etiqueta superior', { max: 40 });
const title = text('Título', { max: 80 });
const subtitle = textarea('Subtítulo', { max: 240 });

export const SECTION_DEFINITIONS = {
  hero: {
    label: 'Portada',
    description: 'Lo primero que ve el visitante.',
    fields: {
      badge: text('Etiqueta', { max: 40 }),
      title: text('Título principal', { max: 70 }),
      subtitle: text('Frase de apoyo', { max: 120 }),
      description: textarea('Descripción', { max: 260 }),
      primaryButton: button('Botón principal'),
      secondaryButton: button('Botón secundario', { required: false }),
      stats: list('Cifras destacadas', {
        itemLabel: 'Cifra',
        max: 4,
        fields: { value: text('Valor', { max: 8 }), label: text('Texto', { max: 30 }) },
      }),
      images: list('Fotos', { itemLabel: 'Foto', max: 3, fields: { image: image('Foto', { required: true }) } }),
    },
    defaults: {
      badge: 'Academia Newton',
      title: 'Tu esfuerzo de hoy construye tu futuro.',
      subtitle: 'Prepárate, aprende y alcanza tus metas con Academia Newton.',
      description:
        'Formación académica para estudiantes de Inicial, Primaria, Secundaria y Preuniversitario, además de asesoramiento para postulantes a Beca 18.',
      primaryButton: { label: 'Quiero matricularme', href: '#matricula' },
      secondaryButton: { label: 'Solicitar información', href: '#informes' },
      stats: [
        { value: '4', label: 'Niveles académicos' },
        { value: '2', label: 'Turnos disponibles' },
        { value: '3', label: 'Talleres los sábados' },
      ],
      images: [],
    },
  },

  ingresantes: {
    label: 'Nuestros ingresantes',
    description: 'Los ingresantes se administran en Contenido → Ingresantes.',
    dataSource: 'admittedStudents',
    fields: { eyebrow, title, subtitle },
    defaults: {
      eyebrow: 'Resultados que nos respaldan',
      title: 'Nuestros ingresantes',
      subtitle:
        'Estudiantes que alcanzaron sus metas académicas e ingresaron a prestigiosas universidades con el apoyo de Academia Newton.',
    },
  },

  'por-que-elegirnos': {
    label: '¿Por qué elegirnos?',
    description: 'Tarjetas con los diferenciales de la academia.',
    fields: {
      eyebrow,
      title,
      subtitle,
      cards: list('Tarjetas', {
        itemLabel: 'Tarjeta',
        min: 1,
        max: 6,
        fields: { icon: icon('Ícono'), title: text('Título', { max: 40 }), text: textarea('Texto', { max: 160 }) },
      }),
    },
    defaults: {
      eyebrow: '¿Por qué elegir Academia Newton?',
      title: 'Preparándote para alcanzar tus metas',
      subtitle: 'Una academia cercana, con docentes que acompañan a cada estudiante en su propio ritmo de aprendizaje.',
      cards: [
        { icon: 'book-open-check', title: 'Formación académica', text: 'Refuerzo y preparación adaptada al nivel de cada estudiante.' },
        { icon: 'heart-handshake', title: 'Acompañamiento personalizado', text: 'Orientación para que cada estudiante pueda desarrollar su potencial.' },
        { icon: 'target', title: 'Preparación preuniversitaria', text: 'Fortalece tus conocimientos y prepárate para tu próximo desafío académico.' },
        { icon: 'trophy', title: 'Orientación Beca 18', text: 'Asesoramiento gratuito para estudiantes interesados en postular a Beca 18.' },
      ],
    },
  },

  niveles: {
    label: 'Niveles académicos',
    description: 'Los niveles se administran en Contenido → Niveles y opciones.',
    dataSource: 'levels',
    fields: { eyebrow, title, subtitle, cardButtonLabel: text('Texto del botón de cada nivel', { max: 30 }) },
    defaults: {
      eyebrow: 'Niveles académicos',
      title: 'Encuentra el programa ideal para ti',
      subtitle: 'Reforzamiento en todos los niveles, con turnos de mañana y tarde de lunes a viernes.',
      cardButtonLabel: 'Solicitar información',
    },
  },

  beca18: {
    label: 'Beca 18',
    description: 'Sección destacada del programa de asesoría para Beca 18.',
    fields: {
      badge: text('Etiqueta', { max: 30 }),
      title,
      description: textarea('Descripción', { max: 300 }),
      bullets: list('Puntos clave', { itemLabel: 'Punto', min: 1, max: 6, fields: { text: text('Texto', { max: 90 }) } }),
      button: button('Botón'),
      cards: list('Tarjetas', {
        itemLabel: 'Tarjeta',
        max: 3,
        fields: { icon: icon('Ícono'), title: text('Título', { max: 40 }), text: textarea('Texto', { max: 140 }) },
      }),
      image: image('Foto (opcional)'),
    },
    defaults: {
      badge: 'Asesoría gratuita',
      title: '¿Quieres postular a Beca 18?',
      description:
        'Te acompañamos sin costo en todo el proceso y te orientamos para que conozcas los requisitos y oportunidades disponibles.',
      bullets: [
        { text: 'Orientación sobre requisitos y etapas del concurso' },
        { text: 'Preparación académica para el examen' },
        { text: 'Acompañamiento en la organización de tus documentos' },
      ],
      button: { label: 'Quiero asesoramiento', href: '#informes' },
      cards: [
        { icon: 'file-text', title: 'Requisitos claros', text: 'Te explicamos paso a paso qué necesitas presentar.' },
        { icon: 'users', title: 'Asesoría cercana', text: 'Resolvemos tus dudas junto a tu familia.' },
      ],
    },
  },

  talleres: {
    label: 'Talleres',
    description: 'Los talleres se administran en Contenido → Talleres.',
    dataSource: 'workshops',
    fields: { eyebrow, title, subtitle },
    defaults: {
      eyebrow: 'Talleres / sábados',
      title: 'Aprende también fuera del aula',
      subtitle: 'Actividades complementarias para que cada estudiante descubra sus talentos.',
    },
  },

  horarios: {
    label: 'Horarios',
    description: 'Los turnos se administran en Contenido → Niveles y opciones.',
    dataSource: 'shifts',
    fields: { eyebrow, title, subtitle, note: text('Nota informativa', { max: 140, required: false }) },
    defaults: {
      eyebrow: 'Horarios',
      title: 'Horarios de atención y clases',
      subtitle: 'Turnos de mañana y tarde de lunes a viernes.',
      note: 'Consulta disponibilidad y horarios según el programa académico.',
    },
  },

  'preguntas-frecuentes': {
    label: 'Preguntas frecuentes',
    description: 'Las preguntas se administran en Contenido → Preguntas frecuentes.',
    dataSource: 'faqs',
    fields: { eyebrow, title, subtitle },
    defaults: {
      eyebrow: 'Preguntas frecuentes',
      title: 'Resolvemos tus dudas',
      subtitle: 'Si no encuentras tu respuesta, escríbenos por WhatsApp o pregúntale a nuestro asistente.',
    },
  },

  informes: {
    label: 'Formulario de informes',
    description: 'Textos del formulario "¿Quieres más información?". Las opciones salen de Niveles y opciones.',
    fields: {
      eyebrow,
      title,
      description: textarea('Descripción', { max: 200 }),
      submitLabel: text('Texto del botón enviar', { max: 30 }),
    },
    defaults: {
      eyebrow: 'Informes',
      title: '¿Quieres más información?',
      description: 'Déjanos tus datos y nos pondremos en contacto contigo.',
      submitLabel: 'Solicitar información',
    },
  },

  matricula: {
    label: 'Formulario de pre-matrícula',
    description: 'Textos del formulario "Inicia tu matrícula". Las opciones salen de Niveles y opciones.',
    fields: {
      eyebrow,
      title,
      description: textarea('Descripción', { max: 240 }),
      submitLabel: text('Texto del botón enviar', { max: 40 }),
    },
    defaults: {
      eyebrow: 'Pre-matrícula',
      title: 'Inicia tu matrícula',
      description:
        'Registra tus datos y nuestro equipo te contactará para confirmar la información y darte los siguientes pasos.',
      submitLabel: 'Enviar solicitud de matrícula',
    },
  },

  contacto: {
    label: 'Contacto',
    description: 'Dirección, teléfono y correo se editan en Contenido → Datos de contacto.',
    fields: {
      eyebrow,
      title,
      subtitle,
      mapEmbedUrl: url('Link para incrustar Google Maps (opcional)', {
        placeholder: 'https://www.google.com/maps/embed?pb=...',
      }),
    },
    defaults: {
      eyebrow: 'Contacto',
      title: 'Estamos para ayudarte',
      subtitle: 'Visítanos o escríbenos: con gusto resolvemos todas tus dudas.',
    },
  },

  asistente: {
    label: 'Asistente IA (chat)',
    description: 'Burbuja de chat de la web. Si la ocultas, el asistente se apaga.',
    kind: 'widget',
    fields: {
      title: text('Nombre del asistente', { max: 40 }),
      welcome: textarea('Mensaje de bienvenida', { max: 300 }),
      placeholder: text('Texto de ayuda en la caja de mensaje', { max: 60 }),
      quickReplies: list('Sugerencias iniciales', {
        itemLabel: 'Sugerencia',
        max: 4,
        fields: { text: text('Texto', { max: 30 }) },
      }),
    },
    defaults: {
      title: 'Asistente Academia Newton',
      welcome:
        '¡Hola! 👋 Soy el asistente virtual de Academia Newton. Puedo contarte sobre niveles, horarios, talleres y la asesoría gratuita para Beca 18. ¿En qué te ayudo?',
      placeholder: 'Escribe tu pregunta...',
      quickReplies: [
        { text: 'Ver horarios' },
        { text: 'Asesoría Beca 18' },
        { text: '¿Dónde están?' },
        { text: 'Quiero matricularme' },
      ],
    },
  },

  seo: {
    label: 'SEO y redes sociales',
    description: 'Cómo aparece la web en Google y al compartir el link por WhatsApp o Facebook.',
    kind: 'meta',
    fields: {
      metaTitle: text('Título en Google', { max: 60 }),
      metaDescription: textarea('Descripción en Google', { max: 160 }),
      ogImage: image('Imagen al compartir (1200×630)'),
    },
    defaults: {
      metaTitle: 'Academia Newton | Preuniversitaria en Atalaya',
      metaDescription:
        'Academia en Atalaya, Ucayali: reforzamiento escolar, preparación preuniversitaria y asesoría gratuita para Beca 18.',
    },
  },
};

export const SECTION_KEYS = Object.keys(SECTION_DEFINITIONS);
