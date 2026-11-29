// Protección de datos antes de enviar texto a la IA.
// La capa gratuita de Gemini puede usar lo que recibe para mejorar sus productos: por eso
// celulares, DNI y correos NUNCA salen de nuestra API. Se reemplazan por marcadores.

const PHONE = /(?<!\d)(?:\+?51[\s-]?)?9\d{2}[\s-]?\d{3}[\s-]?\d{3}(?!\d)/g;
const DNI = /(?<!\d)\d{8}(?!\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

export function redactPersonalData(text) {
  return text.replace(EMAIL, '[correo]').replace(PHONE, '[celular]').replace(DNI, '[número]');
}

// Último celular peruano válido escrito por el visitante (lo extrae nuestra API, no la IA).
export function extractPhone(texts) {
  for (let i = texts.length - 1; i >= 0; i--) {
    const matches = texts[i].match(PHONE);
    if (matches?.length) {
      const digits = matches.at(-1).replace(/\D/g, '');
      return digits.slice(-9);
    }
  }
  return null;
}
