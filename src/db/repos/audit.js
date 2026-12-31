import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { enviar } from './escritura';

export function datosDeAuditoria(entry, userMeta) {
  return {
    userId: userMeta?.uid || 'system',
    userName: userMeta?.displayName || 'Sistema',
    ...entry,
    timestamp: serverTimestamp()
  };
}

export const nuevaRefDeAuditoria = (houseId) => doc(collection(db, 'houses', houseId, 'auditLog'));

/** El registro de actividad es secundario: si falla no debe hacer fallar la operación. */
export function writeAuditEntry(houseId, entry) {
  return enviar(setDoc(nuevaRefDeAuditoria(houseId), datosDeAuditoria(entry)))
    .catch(e => console.error('No se pudo registrar la actividad:', e));
}
