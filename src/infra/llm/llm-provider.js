// Patrón Strategy: el resto de la API solo conoce esta "interfaz" y no sabe qué proveedor hay detrás.
// Para cambiar de proveedor (Gemini, Claude, OpenAI...) se agrega un archivo *.provider.js
// con los mismos métodos y se elige con la variable LLM_PROVIDER.
//
// Contrato que cumple cada proveedor:
//   complete({ system, messages, jsonSchema?, maxOutputTokens?, temperature?, mock })
//     → Promise<{ text, model, usage: { inputTokens, outputTokens } }>
//   - messages: [{ role: 'user' | 'assistant', content: string }]
//   - jsonSchema: si se envía, el modelo debe responder SOLO un JSON con esa forma.
//   - mock: función que devuelve el texto simulado (lo usa el proveedor "mock").
import { env } from '../../config/env.js';
import { createGeminiProvider } from './gemini.provider.js';
import { createMockProvider } from './mock.provider.js';

export { LlmError } from './llm-error.js';

export function createLlmProvider() {
  if (env.LLM_PROVIDER === 'gemini') {
    return createGeminiProvider({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
      timeoutMs: env.LLM_TIMEOUT_MS,
    });
  }
  return createMockProvider();
}
