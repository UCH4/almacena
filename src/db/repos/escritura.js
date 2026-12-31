/**
 * Firestore encola las escrituras sin conexión, pero su promesa recién se resuelve al
 * sincronizar. Sin esto la interfaz quedaría esperando en el súper sin señal.
 * Un rechazo del servidor (permisos, datos inválidos) sí se propaga si llega a tiempo.
 */
export function enviar(promesa, espera = 6000) {
  promesa.catch(e => console.error('Escritura rechazada:', e));
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve();
  let reloj;
  const encolada = new Promise(resolve => { reloj = setTimeout(resolve, espera); });
  return Promise.race([promesa, encolada]).finally(() => clearTimeout(reloj));
}
