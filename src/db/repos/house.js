import {
  collection, doc, setDoc, getDoc, updateDoc, onSnapshot, serverTimestamp,
  arrayUnion, FieldPath, deleteField
} from 'firebase/firestore';
import { db } from '../firebase';
import { writeAuditEntry } from './audit';
import { saveUserProfile } from './profile';
import { enviar } from './escritura';
import { SALDOS_VERSION } from './purchase';
import { CATEGORIAS } from '../../data/catalogo';

export async function getHouse(houseId) {
  const docRef = doc(db, 'houses', houseId);
  const docSnap = await getDoc(docRef);
  return docSnap.exists() ? docSnap.data() : null;
}

export async function getUserHouses(userId) {
  const profileRef = doc(db, 'users', userId);
  const profileSnap = await getDoc(profileRef);
  const profile = profileSnap.exists() ? profileSnap.data() : {};
  const houseIds = profile.houseIds || [];
  const houses = [];
  for (const id of houseIds) {
    const houseData = await getHouse(id);
    if (houseData) houses.push({ id, ...houseData });
  }
  return houses;
}

export async function switchHouse(userId, houseId) {
  const houseData = await getHouse(houseId);
  if (!houseData) throw new Error('La casa no existe.');
  if (!houseData.members.includes(userId)) throw new Error('No sos miembro de esta casa.');
  await saveUserProfile(userId, { activeHouseId: houseId });
  return { id: houseId, ...houseData };
}

// Sin caracteres que se confundan al dictarlos (0/O, 1/I).
function generarCodigo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), n => letras[n % letras.length]).join('');
}

export async function createHouse(userId, houseName, userName, userPhoto = '', userEmoji = '') {
  const inviteCode = generarCodigo();
  const houseRef = doc(collection(db, 'houses'));
  const houseId = houseRef.id;

  const memberInfo = { name: userName, photo: userPhoto };
  if (userEmoji) memberInfo.emoji = userEmoji;

  const houseData = {
    id: houseId,
    name: houseName,
    inviteCode,
    owner: userId,
    members: [userId],
    membersInfo: { [userId]: memberInfo },
    categories: CATEGORIAS,
    monthlyBalances: {},
    saldosVersion: SALDOS_VERSION,
    createdAt: serverTimestamp()
  };

  await setDoc(houseRef, houseData);

  const inviteRef = doc(db, 'inviteCodes', inviteCode);
  await setDoc(inviteRef, {
    houseId,
    houseName,
    createdAt: serverTimestamp()
  });

  const profileRef = doc(db, 'users', userId);
  const profileSnap = await getDoc(profileRef);
  const existingProfile = profileSnap.exists() ? profileSnap.data() : {};
  const existingHouseIds = existingProfile.houseIds || [];
  const updatedHouseIds = existingHouseIds.includes(houseId) ? existingHouseIds : [...existingHouseIds, houseId];
  await setDoc(profileRef, {
    activeHouseId: houseId,
    houseIds: updatedHouseIds,
    updatedAt: serverTimestamp()
  }, { merge: true });

  await writeAuditEntry(houseId, {
    action: 'create',
    entityType: 'house',
    entityId: houseId,
    userId,
    userName: userName || 'Usuario',
    summary: `Creó el hogar "${houseName}"`
  });

  return houseData;
}

export async function joinHouse(userId, inviteCodeStr, userName, userPhoto = '', userEmoji = '') {
  const code = inviteCodeStr.toUpperCase().trim();
  const inviteRef = doc(db, 'inviteCodes', code);
  const inviteSnap = await getDoc(inviteRef);

  if (!inviteSnap.exists()) {
    throw new Error('Código de invitación inválido.');
  }

  const { houseId } = inviteSnap.data();
  const houseRef = doc(db, 'houses', houseId);

  const memberInfo = { name: userName, photo: userPhoto };
  if (userEmoji) memberInfo.emoji = userEmoji;

  // Quien todavía no es miembro no puede leer la casa: se agrega a ciegas presentando el
  // código (lo validan las reglas) y recién después la lee.
  const profile = (await getDoc(doc(db, 'users', userId))).data() || {};
  const houseIds = profile.houseIds || [];
  if (!houseIds.includes(houseId)) {
    try {
      await updateDoc(houseRef,
        'members', arrayUnion(userId),
        new FieldPath('membersInfo', userId), memberInfo,
        'codigoUsado', code
      );
    } catch (e) {
      if (e.code === 'permission-denied') throw new Error('No se pudo entrar: el código ya no es válido o la casa está completa.', { cause: e });
      throw e;
    }
    await writeAuditEntry(houseId, {
      action: 'update',
      entityType: 'house',
      entityId: houseId,
      userId,
      userName: userName || 'Usuario',
      summary: `${userName} se unió al hogar`
    });
  }

  await saveUserProfile(userId, {
    activeHouseId: houseId,
    houseIds: houseIds.includes(houseId) ? houseIds : [...houseIds, houseId]
  });
  return { id: houseId, ...(await getHouse(houseId)) };
}

export async function updateHouseCategories(houseId, categories) {
  const houseRef = doc(db, 'houses', houseId);
  await updateDoc(houseRef, { categories });
  await writeAuditEntry(houseId, {
    action: 'update',
    entityType: 'house',
    entityId: houseId,
    userId: 'system',
    userName: 'Sistema',
    summary: 'Actualizó las categorías del hogar'
  });
}

export async function updateMemberInfo(houseId, userId, data) {
  const houseRef = doc(db, 'houses', houseId);
  const updatePath = {};
  if (data.nickname) {
    updatePath[`membersInfo.${userId}.nickname`] = data.nickname;
    updatePath[`membersInfo.${userId}.name`] = data.nickname;
  }
  if (data.emoji) updatePath[`membersInfo.${userId}.emoji`] = data.emoji;
  if (Object.keys(updatePath).length === 0) return;
  await updateDoc(houseRef, updatePath);
}

export async function leaveHouse(houseId, userId, userName) {
  const houseRef = doc(db, 'houses', houseId);
  const houseSnap = await getDoc(houseRef);
  if (!houseSnap.exists()) throw new Error('La casa no existe.');

  const houseData = houseSnap.data();
  if (!houseData.members.includes(userId)) throw new Error('No sos miembro de esta casa.');

  const updatedMembers = houseData.members.filter(uid => uid !== userId);
  const updatedMembersInfo = { ...houseData.membersInfo };
  delete updatedMembersInfo[userId];

  const updateData = { members: updatedMembers, membersInfo: updatedMembersInfo };
  if (houseData.owner === userId && updatedMembers.length > 0) {
    updateData.owner = updatedMembers[0];
  }

  // Antes de salir: después ya no hay permiso para escribir en la casa.
  await writeAuditEntry(houseId, {
    action: 'leave',
    entityType: 'house',
    entityId: houseId,
    userId,
    userName: userName || 'Usuario',
    summary: `${userName} abandonó el hogar`
  });

  await updateDoc(houseRef, updateData);

  const profileRef = doc(db, 'users', userId);
  const profileSnap = await getDoc(profileRef);
  const profile = profileSnap.exists() ? profileSnap.data() : {};
  const existingHouseIds = profile.houseIds || [];
  const updatedHouseIds = existingHouseIds.filter(id => id !== houseId);
  const activeHouseId = profile.activeHouseId === houseId ? (updatedHouseIds[0] || null) : profile.activeHouseId;
  await saveUserProfile(userId, { activeHouseId, houseIds: updatedHouseIds });

  return { left: true, remainingMembers: updatedMembers, activeHouseId };
}

/** Cambia campos puntuales. Cada entrada es [ruta, valor]; undefined borra el campo. */
export async function updateHouseFields(houseId, cambios) {
  const args = cambios.flatMap(([ruta, valor]) => [new FieldPath(...ruta), valor === undefined ? deleteField() : valor]);
  await enviar(updateDoc(doc(db, 'houses', houseId), ...args));
}

export async function syncToWebhook(houseId, data) {
  const house = await getHouse(houseId);
  if (!house?.webhookUrl) throw new Error('No hay webhook configurado');
  const response = await fetch(house.webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...data, timestamp: new Date().toISOString(), houseId })
  });
  if (!response.ok) throw new Error(`Webhook responded with ${response.status}`);
  return response.json();
}

export function subscribeToHouse(houseId, callback) {
  return onSnapshot(doc(db, 'houses', houseId), (snap) => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  }, (error) => {
    console.error('Error subscribiéndose a hogar:', error);
  });
}
