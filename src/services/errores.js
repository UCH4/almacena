import { iaDisponible, pedirAlWorker } from './workerClient';

// Fallas de la app, para poder corregirlas. Nunca viajan compras, nombres ni importes.

const MAX_POR_SESION = 5;
const enviados = new Set();

/** Saca del mensaje lo que pueda venir de los datos: textos entre comillas, mails y números. */
export const anonimizar = (texto) => String(texto || '')
  .replace(/"[^"]*"|“[^”]*”|'[^']*'|`[^`]*`/g, '"…"')
  .replace(/\S+@\S+/g, '…')
  .replace(/\d[\d.,/]*/g, '#')
  .slice(0, 200);

/** Solo dónde falló: la primera línea de la pila repite el mensaje original. */
export const lugares = (pila) => String(pila || '').split('\n')
  .filter(l => /^\s*at |@.*:\d+/.test(l)).slice(0, 5)
  .map(l => l.trim().replace(/https?:\/\/[^/]+/g, '').slice(0, 160));

export function reportarError(origen, error) {
  const mensaje = anonimizar(error?.message || error);
  const clave = `${origen}|${mensaje}`;
  if (!iaDisponible() || !navigator.onLine || enviados.has(clave) || enviados.size >= MAX_POR_SESION) return;
  enviados.add(clave);
  pedirAlWorker('/error', { origen, mensaje, pila: lugares(error?.stack) }, { ms: 8000 }).catch(() => {});
}

export function escucharErrores() {
  window.addEventListener('error', (e) => reportarError('ventana', e.error || e.message));
  window.addEventListener('unhandledrejection', (e) => reportarError('promesa', e.reason));
}
