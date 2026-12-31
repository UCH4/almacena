import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dbProvider } from '../db/dbProvider';
import { armarCompra, buscarDuplicado } from '../services/receipts/verificar';
import { reportarError } from '../services/errores';

/**
 * Cola de tickets. Vive en App para que la lectura siga aunque se cambie de página.
 * Estados de un trabajo: espera, leyendo, confirmada, pendiente, duplicada, error, deshecha.
 */
export function useImportador({ house, user, purchases, alCargar }) {
  const [trabajos, setTrabajos] = useState([]);
  const cola = useRef([]);
  const ocupado = useRef(false);
  const contexto = useRef(null);
  const guardadas = useRef([]); // las de esta sesión, por si el listener todavía no las trajo

  useEffect(() => {
    contexto.current = { house, user, purchases, alCargar };
  }, [house, user, purchases, alCargar]);

  useEffect(() => { guardadas.current = []; }, [house?.id]);

  const cambiar = useCallback((id, datos) => {
    setTrabajos(prev => prev.map(t => (t.id === id ? { ...t, ...datos } : t)));
  }, []);

  const guardar = useCallback(async (id, houseId, compra) => {
    const purchaseId = await dbProvider.addPurchase(houseId, compra);
    guardadas.current.push({ ...compra, id: purchaseId });
    cambiar(id, { estado: compra.estado, purchaseId, compra, paso: '' });
    contexto.current.alCargar?.(compra);
  }, [cambiar]);

  const procesar = useCallback(async () => {
    if (ocupado.current) return;
    ocupado.current = true;
    while (cola.current.length) {
      const { id, file, houseId } = cola.current.shift();
      try {
        cambiar(id, { estado: 'leyendo', paso: 'Leyendo…' });
        const { leerArchivo } = await import('../services/receipts/leerArchivo');
        const { borrador, origen } = await leerArchivo(file, paso => cambiar(id, { paso }));
        const { house: casa, user: usuario, purchases: compras } = contexto.current;
        // Si se cambió de casa mientras se leía, no se guarda en la equivocada.
        if (casa?.id !== houseId) throw new Error('Cambiaste de casa mientras se leía. Volvé a elegirlo.');

        const compra = armarCompra(borrador, { quien: usuario.uid, miembros: casa.members, origen });
        const anuladas = new Set(compras.filter(c => c.estado === 'anulada').map(c => c.id));
        const previas = [...compras, ...guardadas.current.filter(c => !anuladas.has(c.id))];
        if (buscarDuplicado(compra, previas)) cambiar(id, { estado: 'duplicada', compra, paso: '' });
        else await guardar(id, houseId, compra);
      } catch (e) {
        console.error('Ticket:', e);
        reportarError('ticket', e.cause || e);
        cambiar(id, { estado: 'error', error: e.message, paso: '' });
      }
    }
    ocupado.current = false;
  }, [cambiar, guardar]);

  const importar = useCallback((archivos) => {
    const houseId = contexto.current?.house?.id;
    const nuevos = Array.from(archivos).map(file => ({ id: crypto.randomUUID(), file, houseId }));
    if (!houseId || !nuevos.length) return;
    setTrabajos(prev => [...nuevos.map(({ id, file }) => ({ id, nombre: file.name || 'Ticket', estado: 'espera', paso: 'En espera…' })), ...prev]);
    cola.current.push(...nuevos);
    procesar();
  }, [procesar]);

  const cargarIgual = useCallback(async (t) => {
    cambiar(t.id, { estado: 'leyendo', paso: 'Guardando…' });
    try {
      await guardar(t.id, contexto.current.house.id, t.compra);
    } catch (e) {
      cambiar(t.id, { estado: 'error', error: e.message, paso: '' });
    }
  }, [cambiar, guardar]);

  const deshacer = useCallback(async (t) => {
    try {
      await dbProvider.deletePurchase(contexto.current.house.id, t.purchaseId);
      guardadas.current = guardadas.current.filter(c => c.id !== t.purchaseId);
      cambiar(t.id, { estado: 'deshecha' });
    } catch (e) {
      cambiar(t.id, { aviso: e.message });
    }
  }, [cambiar]);

  const limpiar = useCallback(() => {
    setTrabajos(prev => prev.filter(t => t.estado === 'espera' || t.estado === 'leyendo'));
  }, []);

  // Si la compra se revisó, editó o anuló desde otro lado, la lista lo refleja.
  const visibles = useMemo(() => {
    const porId = new Map(purchases.map(p => [p.id, p]));
    return trabajos.map(t => {
      const compra = t.purchaseId && porId.get(t.purchaseId);
      return compra ? { ...t, compra, estado: compra.estado === 'anulada' ? 'deshecha' : compra.estado } : t;
    });
  }, [trabajos, purchases]);

  return { trabajos: visibles, importar, cargarIgual, deshacer, limpiar };
}

/** Archivos que otra app compartió con AlacenaApp; los dejó guardados el service worker. */
export async function tomarCompartidos() {
  if (!new URLSearchParams(window.location.search).has('compartido')) return [];
  window.history.replaceState(null, '', '/');
  if (!('caches' in window)) return [];
  const cache = await caches.open('alacena-compartidos');
  const archivos = [];
  for (const pedido of await cache.keys()) {
    const res = await cache.match(pedido);
    const nombre = decodeURIComponent(res.headers.get('X-Nombre') || 'ticket');
    archivos.push(new File([await res.blob()], nombre, { type: res.headers.get('Content-Type') || '' }));
    await cache.delete(pedido);
  }
  return archivos;
}
