import { auth } from '../db/firebase';
import { isFirebaseActive } from '../db/dbProvider';

const WORKER_URL = (import.meta.env.VITE_GEMINI_PROXY_URL || '').replace(/\/$/, '');

/** La IA usa la cuenta para identificar a quién pide. En modo local no se envía nada. */
export const iaDisponible = () => Boolean(isFirebaseActive && WORKER_URL && auth?.currentUser);

export async function pedirAlWorker(ruta, cuerpo, { ms = 80000, keepalive = false } = {}) {
  if (!isFirebaseActive || !auth?.currentUser) throw new Error('Esta función necesita que ingreses con tu cuenta.');
  if (!WORKER_URL) throw new Error('Falta configurar VITE_GEMINI_PROXY_URL.');
  if (!navigator.onLine) throw new Error('Necesitás conexión para usar esta función.');

  const token = await auth.currentUser.getIdToken();
  let res;
  try {
    res = await fetch(`${WORKER_URL}${ruta}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(cuerpo),
      keepalive, // termina de enviarse aunque se cierre la app
      signal: AbortSignal.timeout(ms)
    });
  } catch (e) {
    throw new Error('No se pudo conectar con el servicio de IA.', { cause: e });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `El servicio respondió ${res.status}.`);
  return data;
}
