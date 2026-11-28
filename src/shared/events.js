// Patrón Observer: eventos de dominio dentro del proceso.
// Un módulo avisa "pasó algo" (ej. lead.created) sin saber quién escucha.
// Así el módulo de leads no depende del módulo de IA.
import { EventEmitter } from 'node:events';
import { logger } from '../infra/logger.js';

const emitter = new EventEmitter();

export const DomainEvents = Object.freeze({
  LEAD_CREATED: 'lead.created',
  PRE_ENROLLMENT_APPROVED: 'pre-enrollment.approved',
  CONTENT_CHANGED: 'content.changed',
});

export function publish(eventName, payload) {
  // setImmediate: la respuesta HTTP sale primero; los suscriptores trabajan después.
  setImmediate(() => emitter.emit(eventName, payload));
}

export function subscribe(eventName, handler) {
  emitter.on(eventName, async (payload) => {
    try {
      await handler(payload);
    } catch (err) {
      // Un suscriptor que falla nunca tumba la API ni afecta a quien publicó el evento.
      logger.error({ err, eventName, payload }, 'Error en suscriptor de evento');
    }
  });
}
