// Proveedor simulado: responde al instante con el texto que define cada caso de uso.
// Sirve para desarrollar sin API key, para tests y como plan B si Gemini falla en la demo.
export function createMockProvider() {
  return {
    name: 'mock',
    model: 'mock',

    async complete({ mock }) {
      const text = typeof mock === 'function' ? mock() : 'Respuesta simulada.';
      return {
        text: typeof text === 'string' ? text : JSON.stringify(text),
        model: 'mock',
        usage: { inputTokens: 0, outputTokens: 0 },
      };
    },
  };
}
