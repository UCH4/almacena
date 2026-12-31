// Cómo se guardan los datos en este dispositivo: con cuenta (Firestore) o solo acá.
const CLAVE = 'alacena_modo';

export function modoLocalElegido() {
  try {
    return localStorage.getItem(CLAVE) === 'local';
  } catch {
    return false;
  }
}

/** Recarga la app porque la base de datos se elige al arrancar. Los datos locales no se borran. */
export function elegirModoLocal(activo) {
  if (activo) localStorage.setItem(CLAVE, 'local');
  else localStorage.removeItem(CLAVE);
  window.location.reload();
}
