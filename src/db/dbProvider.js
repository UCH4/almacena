import { mockDb } from './mockDb';
import { firebaseDb } from './firebaseDb';
import { isConfigured, isInitialized } from './firebase';
import { modoLocalElegido } from './modo';

/** true: datos en Firestore con cuenta. false: datos solo en este dispositivo. */
export const isFirebaseActive = isConfigured && isInitialized && !modoLocalElegido();

export const dbProvider = isFirebaseActive ? firebaseDb : mockDb;
