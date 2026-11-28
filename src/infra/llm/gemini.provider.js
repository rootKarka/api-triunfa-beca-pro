// Proveedor Gemini (Google AI Studio) usando su API REST con fetch: sin SDK, sin dependencias extra.
// Documentación: https://ai.google.dev/api/generate-content
import { LlmError } from './llm-error.js';

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export function createGeminiProvider({ apiKey, model, timeoutMs }) {
  return {
    name: 'gemini',
    model,

    async complete({ system, messages, jsonSchema, maxOutputTokens = 512, temperature = 0.4 }) {
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((message) => ({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: message.content }],
        })),
        generationConfig: {
          temperature,
          maxOutputTokens,
          ...(jsonSchema ? { responseMimeType: 'application/json', responseSchema: jsonSchema } : {}),
        },
      };

      let response;
      try {
        response = await fetch(`${BASE_URL}/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        if (error.name === 'TimeoutError') throw new LlmError('TIMEOUT', 'Gemini tardó demasiado', error);
        throw new LlmError('PROVIDER_ERROR', 'No se pudo conectar con Gemini', error);
      }

      if (response.status === 429) {
        throw new LlmError('RATE_LIMITED', 'Se alcanzó el límite de uso gratuito de Gemini');
      }
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 500);
        throw new LlmError('PROVIDER_ERROR', `Gemini respondió ${response.status}: ${detail}`);
      }

      const data = await response.json();
      const candidate = data.candidates?.[0];

      if (!candidate || candidate.finishReason === 'SAFETY' || data.promptFeedback?.blockReason) {
        throw new LlmError('BLOCKED', 'Gemini bloqueó la respuesta por sus filtros de seguridad');
      }

      // Se ignoran las partes de "pensamiento" del modelo; solo interesa el texto final.
      const text = (candidate.content?.parts ?? [])
        .filter((part) => !part.thought && typeof part.text === 'string')
        .map((part) => part.text)
        .join('')
        .trim();

      if (!text) throw new LlmError('INVALID_OUTPUT', 'Gemini devolvió una respuesta vacía');

      return {
        text,
        model,
        usage: {
          inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
        },
      };
    },
  };
}
