import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { enviar } from './escritura';

export async function getUserProfile(userId) {
  const docRef = doc(db, 'users', userId);
  const docSnap = await getDoc(docRef);
  return docSnap.exists() ? docSnap.data() : null;
}

export async function saveUserProfile(userId, data) {
  const docRef = doc(db, 'users', userId);
  await enviar(setDoc(docRef, {
    uid: userId,
    updatedAt: serverTimestamp(),
    ...data
  }, { merge: true }));
}
