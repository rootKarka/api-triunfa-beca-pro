// Error común a todos los proveedores de IA.
export class LlmError extends Error {
  constructor(code, message, cause) {
    super(message);
    this.name = 'LlmError';
    this.code = code; // RATE_LIMITED | TIMEOUT | BLOCKED | PROVIDER_ERROR | INVALID_OUTPUT
    this.cause = cause;
  }
}
