import {
  collection, doc, setDoc, getDoc, updateDoc,
  query, onSnapshot, increment, writeBatch, serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import { enviar } from './escritura';
import { writeAuditEntry } from './audit';
import { checkAndCreateStockAlert } from './notification';

export function subscribeToProducts(houseId, callback) {
  const q = query(collection(db, 'houses', houseId, 'products'));
  return onSnapshot(q, (snapshot) => {
    const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    callback(list.filter(p => !p._deleted).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
  }, (error) => {
    console.error("Error subscribiéndose a stock:", error);
  });
}

/** Incrementos en vez de transacción: así también se puede consumir sin conexión. */
async function descontar(houseId, consumos, userMeta, origen) {
  const batch = writeBatch(db);
  const hechos = [];
  for (const c of consumos) {
    const ref = doc(db, 'houses', houseId, 'products', c.id);
    const datos = (await getDoc(ref)).data();
    if (!datos) continue;
    const usado = Math.min(c.amount, datos.stock);
    if (!(usado > 0)) continue;
    // Al terminarse, el vencimiento deja de valer: la próxima compra trae otro.
    batch.update(ref, { stock: increment(-usado), _editedBy: userMeta, ...(usado === datos.stock && { vence: '' }) });
    batch.set(doc(collection(ref, 'stockMovements')), {
      type: 'consume',
      amount: usado,
      unit: datos.unit || 'unidades',
      previousStock: datos.stock,
      newStock: Math.round((datos.stock - usado) * 1000) / 1000,
      userId: userMeta?.uid || 'system',
      userName: userMeta?.displayName || 'Sistema',
      source: { type: origen, id: null },
      timestamp: serverTimestamp()
    });
    hechos.push({ id: c.id, nombre: datos.nombre, usado });
  }
  if (!hechos.length) throw new Error('No queda stock para descontar.');
  await enviar(batch.commit());
  hechos.forEach(h => setTimeout(() => checkAndCreateStockAlert(houseId, h.id).catch(e => console.warn('Alerta de stock:', e.message)), 1000));
  return hechos;
}

export async function consumeProduct(houseId, productId, amount, userMeta) {
  const [h] = await descontar(houseId, [{ id: productId, amount }], userMeta, 'manual');
  await writeAuditEntry(houseId, {
    action: 'update',
    entityType: 'products',
    entityId: productId,
    userId: userMeta?.uid || 'system',
    userName: userMeta?.displayName || 'Sistema',
    summary: `Consumió ${h.usado} de "${h.nombre}"`
  });
}

export async function reponerProducto(houseId, productId, amount, userMeta) {
  const ref = doc(db, 'houses', houseId, 'products', productId);
  const datos = (await getDoc(ref)).data();
  if (!datos) throw new Error('El producto no existe.');
  const batch = writeBatch(db);
  batch.update(ref, { stock: increment(amount), _editedBy: userMeta });
  batch.set(doc(collection(ref, 'stockMovements')), {
    type: 'add',
    amount,
    unit: datos.unit || 'unidades',
    previousStock: datos.stock,
    newStock: Math.round((datos.stock + amount) * 1000) / 1000,
    userId: userMeta?.uid || 'system',
    userName: userMeta?.displayName || 'Sistema',
    source: { type: 'manual', id: null },
    timestamp: serverTimestamp()
  });
  await enviar(batch.commit());
}

export async function consumeMultipleProducts(houseId, consumptions, userMeta) {
  const hechos = await descontar(houseId, consumptions, userMeta, 'recipe');
  await writeAuditEntry(houseId, {
    action: 'update',
    entityType: 'products',
    entityId: 'multi',
    userId: userMeta?.uid || 'system',
    userName: userMeta?.displayName || 'Sistema',
    summary: `Cocinó y usó ${hechos.length} ingredientes`
  });
}

export async function addProduct(houseId, product, userMeta) {
  const newProductRef = doc(collection(db, 'houses', houseId, 'products'));
  const stock = product.stock || 0;

  await enviar(setDoc(newProductRef, {
    ...product,
    stock,
    _editedBy: userMeta,
    createdAt: serverTimestamp()
  }));

  const movementRef = doc(collection(db, 'houses', houseId, 'products', newProductRef.id, 'stockMovements'));
  await enviar(setDoc(movementRef, {
    type: 'add',
    amount: stock,
    unit: product.unit || 'unidades',
    previousStock: 0,
    newStock: stock,
    userId: userMeta?.uid || 'system',
    userName: userMeta?.displayName || 'Sistema',
    source: { type: 'manual', id: null },
    timestamp: serverTimestamp()
  }));

  await writeAuditEntry(houseId, {
    action: 'create',
    entityType: 'products',
    entityId: newProductRef.id,
    userId: userMeta?.uid || 'system',
    userName: userMeta?.displayName || 'Sistema',
    summary: `Agregó "${product.nombre}" al stock`
  });
}

export async function updateProduct(houseId, productId, data, userMeta) {
  const productRef = doc(db, 'houses', houseId, 'products', productId);
  await enviar(updateDoc(productRef, {
    ...data,
    _editedBy: userMeta,
    updatedAt: serverTimestamp()
  }));
  await writeAuditEntry(houseId, {
    action: 'update',
    entityType: 'products',
    entityId: productId,
    userId: userMeta?.uid || 'system',
    userName: userMeta?.displayName || 'Sistema',
    summary: `Editó producto "${data.nombre || 'sin nombre'}"`
  });
}

export async function deleteProduct(houseId, productId, userMeta) {
  const productRef = doc(db, 'houses', houseId, 'products', productId);
  const snap = await getDoc(productRef);
  const name = snap.exists() ? snap.data().nombre : 'producto';
  await enviar(updateDoc(productRef, {
    _deleted: true,
    _editedBy: userMeta,
    updatedAt: serverTimestamp(),
    _deletedAt: serverTimestamp()
  }));
  await writeAuditEntry(houseId, {
    action: 'delete',
    entityType: 'products',
    entityId: productId,
    userId: userMeta?.uid || 'system',
    userName: userMeta?.displayName || 'Sistema',
    summary: `Eliminó producto "${name}" del stock`
  });
}
