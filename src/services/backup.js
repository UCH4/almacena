import { z } from 'zod';
import { normalizarFecha } from './fechas';

const VERSION = 1;

const itemSchema = z.object({
  nombre: z.string().min(1).max(200), qty: z.number().positive(), unit: z.string().default('un'),
  precio: z.number().min(0), consumidores: z.array(z.string()).default([]), shared: z.boolean().default(false),
  cat: z.string().optional()
});

const backupSchema = z.object({
  app: z.literal('alacena'),
  version: z.literal(VERSION),
  creado: z.string(),
  house: z.object({ name: z.string(), members: z.array(z.string()), membersInfo: z.record(z.string(), z.object({ name: z.string().optional() }).loose()) }).loose(),
  purchases: z.array(z.object({
    id: z.union([z.string(), z.number()]), fecha: z.string(), comercio: z.string(), quien: z.string(),
    total: z.number().min(0), estado: z.enum(['pendiente', 'confirmada', 'anulada']), items: z.array(itemSchema),
    isSettlement: z.boolean().optional(), destinatario: z.string().optional(),
    ticket: z.object({ origen: z.string(), numero: z.string(), huella: z.string(), motivos: z.array(z.string()) }).optional()
  })).max(20000),
  products: z.array(z.object({
    id: z.union([z.string(), z.number()]), nombre: z.string().min(1), cat: z.string(), unit: z.string(),
    stock: z.number().min(0), minStock: z.number().min(0), consumidores: z.array(z.string()).default([]),
    vence: z.string().optional(), lugar: z.enum(['heladera', 'freezer', 'alacena']).optional()
  })).max(20000)
});

const sinCamposInternos = (o) => Object.fromEntries(
  Object.entries(o).filter(([k]) => !k.startsWith('_') && k !== 'createdAt' && k !== 'updatedAt')
);

export function crearBackup(house, { purchases, products }) {
  const { name, members, membersInfo, categories, presupuesto } = house;
  return {
    app: 'alacena',
    version: VERSION,
    creado: new Date().toISOString(),
    house: {
      name, members, categories, presupuesto,
      membersInfo: Object.fromEntries(Object.entries(membersInfo || {}).map(([uid, i]) => [uid, { name: i.name, emoji: i.emoji }]))
    },
    purchases: purchases.map(sinCamposInternos),
    products: products.map(sinCamposInternos)
  };
}

/**
 * Valida una copia y traduce sus miembros a los de la casa destino: por id, si no por nombre,
 * y si no a quien importa. `sinEquivalente` lista los nombres que cayeron en ese último caso.
 */
export function prepararImportacion(texto, house, currentUid) {
  let datos;
  try {
    datos = backupSchema.parse(JSON.parse(texto));
  } catch {
    throw new Error('El archivo no es una copia de AlacenaApp o está dañado.');
  }

  const porNombre = new Map(house.members.map(uid => [(house.membersInfo[uid]?.name || '').toLowerCase(), uid]));
  const sinEquivalente = new Set();
  const traducir = (uid) => {
    if (house.members.includes(uid)) return uid;
    const nombre = datos.house.membersInfo[uid]?.name || uid;
    const mismo = porNombre.get(nombre.toLowerCase());
    if (!mismo) sinEquivalente.add(nombre);
    return mismo || currentUid;
  };
  const traducirLista = (uids) => [...new Set(uids.map(traducir))];

  return {
    purchases: datos.purchases.map(p => ({
      ...p,
      fecha: normalizarFecha(p.fecha) || p.fecha,
      quien: traducir(p.quien),
      ...(p.destinatario && { destinatario: traducir(p.destinatario) }),
      items: p.items.map(i => ({ ...i, consumidores: traducirLista(i.consumidores) }))
    })),
    products: datos.products.map(p => ({ ...p, consumidores: traducirLista(p.consumidores) })),
    sinEquivalente: [...sinEquivalente]
  };
}
