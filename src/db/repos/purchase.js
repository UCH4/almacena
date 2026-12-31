import {
  collection, doc, getDoc, getDocs, FieldPath, increment, updateDoc,
  query, orderBy, limit, onSnapshot, writeBatch, serverTimestamp, Timestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import { incrementosDeSaldo, calcularSaldosMensuales } from '../../services/balance';
import { planificarStock } from '../../services/stock';
import { normalizarNombre } from '../../services/categories';
import { formatFecha, fechaADate } from '../../services/fechas';
import { pesos } from '../../services/dinero';
import { datosDeAuditoria, nuevaRefDeAuditoria } from './audit';
import { enviar } from './escritura';
import { armarPago } from '../pago';

export const SALDOS_VERSION = 2;

const refCasa = (houseId) => doc(db, 'houses', houseId);
const colCompras = (houseId) => collection(db, 'houses', houseId, 'purchases');
const colProductos = (houseId) => collection(db, 'houses', houseId, 'products');
const conId = (d) => ({ id: d.id, ...d.data() });
const sinId = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => k !== 'id' && v !== undefined));

export function subscribeToPurchases(houseId, callback) {
  const q = query(colCompras(houseId), orderBy('createdAt', 'desc'), limit(300));
  return onSnapshot(q, (snapshot) => callback(snapshot.docs.map(conId)), (error) => {
    console.error('Error subscribiéndose a compras:', error);
  });
}

/**
 * Agrega al lote los efectos en saldos y stock de pasar una compra de `antes` a `despues`.
 * Usa incrementos atómicos: dos personas cargando a la vez no se pisan, y funciona sin conexión.
 */
async function agregarEfectos(batch, houseId, purchaseId, antes, despues, userMeta) {
  const [casaSnap, productosSnap] = await Promise.all([getDoc(refCasa(houseId)), getDocs(colProductos(houseId))]);
  const casa = casaSnap.data() || {};

  // Si la casa todavía tiene saldos viejos no se tocan: el recálculo los arma desde las compras.
  if (casa.saldosVersion === SALDOS_VERSION) {
    const cambios = incrementosDeSaldo(antes, despues, casa.members || [], casa.membersInfo || {})
      .flatMap(({ ruta, valor }) => [new FieldPath('monthlyBalances', ...ruta), increment(valor)]);
    if (cambios.length) batch.update(refCasa(houseId), ...cambios);
  }

  planificarStock(productosSnap.docs.map(conId), antes, despues).forEach(({ producto, delta, nuevo }) => {
    const ref = producto ? doc(colProductos(houseId), producto.id) : doc(colProductos(houseId));
    if (producto) batch.update(ref, { stock: increment(delta), _editedBy: userMeta });
    else batch.set(ref, { ...nuevo, _editedBy: userMeta, createdAt: serverTimestamp() });
    const previo = producto?.stock || 0;
    batch.set(doc(collection(ref, 'stockMovements')), {
      type: delta > 0 ? 'add' : 'consume',
      amount: Math.abs(delta),
      unit: producto?.unit || nuevo.unit,
      previousStock: previo,
      newStock: Math.round((previo + delta) * 1000) / 1000,
      userId: userMeta?.uid || 'system',
      userName: userMeta?.displayName || 'Sistema',
      source: { type: 'purchase', id: purchaseId },
      timestamp: serverTimestamp()
    });
  });
}

function auditar(batch, houseId, userMeta, action, entityId, summary, entityType = 'purchases') {
  batch.set(nuevaRefDeAuditoria(houseId), datosDeAuditoria({ action, entityType, entityId, summary }, userMeta));
}

export async function addPurchase(houseId, purchase, userMeta) {
  const batch = writeBatch(db);
  const ref = doc(colCompras(houseId));
  batch.set(ref, { ...purchase, _editedBy: userMeta, createdAt: serverTimestamp() });
  await agregarEfectos(batch, houseId, ref.id, null, purchase, userMeta);
  auditar(batch, houseId, userMeta, 'create', ref.id, `Cargó compra de ${pesos(purchase.total)} en ${purchase.comercio}`);
  await enviar(batch.commit());
  return ref.id;
}

async function cambiarCompra(houseId, purchaseId, cambios, userMeta, describir) {
  const ref = doc(colCompras(houseId), purchaseId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Compra no encontrada');
  const antes = snap.data();
  if (antes.estado === 'anulada') throw new Error('La compra ya estaba anulada');
  const despues = { ...antes, ...cambios };

  const batch = writeBatch(db);
  batch.update(ref, { ...cambios, _editedBy: userMeta, updatedAt: serverTimestamp() });
  await agregarEfectos(batch, houseId, purchaseId, antes, despues, userMeta);
  auditar(batch, houseId, userMeta, cambios.estado === 'anulada' ? 'delete' : 'update', purchaseId, describir(despues));
  await enviar(batch.commit());
}

export function updatePurchase(houseId, purchaseId, data, userMeta) {
  return cambiarCompra(houseId, purchaseId, data, userMeta, p => `Editó compra en ${p.comercio}`);
}

export function deletePurchase(houseId, purchaseId, userMeta) {
  return cambiarCompra(houseId, purchaseId, { estado: 'anulada' }, userMeta,
    p => `Anuló compra de ${pesos(p.total)} en ${p.comercio}`);
}

export async function saldarDeudas(houseId, pago, nombres, userMeta) {
  const batch = writeBatch(db);
  const ref = doc(colCompras(houseId));
  const settlement = armarPago(pago, nombres);
  batch.set(ref, { ...settlement, _editedBy: userMeta, createdAt: serverTimestamp() });
  await agregarEfectos(batch, houseId, ref.id, null, settlement, userMeta);
  batch.set(doc(collection(db, 'houses', houseId, 'notifications')), {
    tipo: 'deuda',
    icon: '💰',
    titulo: 'Pago registrado',
    msg: `${nombres.de} le pagó ${pesos(pago.amount)} a ${nombres.a}.`,
    time: formatFecha(),
    leida: false,
    createdAt: serverTimestamp()
  });
  auditar(batch, houseId, userMeta, 'create', ref.id, `${nombres.de} le pagó ${pesos(pago.amount)} a ${nombres.a}`, 'settlement');
  await enviar(batch.commit());
}

/** Rehace los saldos desde todas las compras. Necesita conexión para no calcular con datos parciales. */
export async function recalcularSaldos(houseId) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Necesitás conexión para recalcular.');
  const [casaSnap, comprasSnap] = await Promise.all([getDoc(refCasa(houseId)), getDocs(colCompras(houseId))]);
  if (comprasSnap.metadata.fromCache) throw new Error('Necesitás conexión para recalcular.');
  const casa = casaSnap.data();
  await updateDoc(refCasa(houseId), {
    monthlyBalances: calcularSaldosMensuales(comprasSnap.docs.map(conId), casa.members || [], casa.membersInfo || {}),
    saldosVersion: SALDOS_VERSION
  });
}

/** Trae todo, no solo lo que está en pantalla. */
export async function leerTodo(houseId) {
  const [compras, productos] = await Promise.all([getDocs(colCompras(houseId)), getDocs(colProductos(houseId))]);
  return { purchases: compras.docs.map(conId), products: productos.docs.map(conId).filter(p => !p._deleted) };
}

/** Suma una copia de seguridad. Repetirla no duplica: el id sale del original. */
export async function importar(houseId, { purchases, products }, userMeta) {
  const actual = await leerTodo(houseId);
  const ids = new Set(actual.purchases.map(p => p.id));
  const nombres = new Set(actual.products.map(p => normalizarNombre(p.nombre)));
  const idDe = (p) => (ids.has(String(p.id)) ? String(p.id) : `imp_${String(p.id).replace(/\//g, '_')}`);

  const nuevasCompras = purchases.filter(p => !ids.has(idDe(p)));
  const nuevosProductos = products.filter(p => !nombres.has(normalizarNombre(p.nombre)));
  const escrituras = [
    ...nuevasCompras.map(p => {
      return [doc(colCompras(houseId), idDe(p)), { ...sinId(p), _editedBy: userMeta, createdAt: Timestamp.fromDate(fechaADate(p.fecha) || new Date()) }];
    }),
    ...nuevosProductos.map(p => {
      return [doc(colProductos(houseId)), { ...sinId(p), _editedBy: userMeta, createdAt: serverTimestamp() }];
    })
  ];
  for (let i = 0; i < escrituras.length; i += 400) {
    const batch = writeBatch(db);
    escrituras.slice(i, i + 400).forEach(([ref, datos]) => batch.set(ref, datos));
    await batch.commit();
  }
  await recalcularSaldos(houseId);
  return { compras: nuevasCompras.length, productos: nuevosProductos.length };
}
