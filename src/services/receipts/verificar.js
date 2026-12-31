import { parseImporte, parseCantidad, redondear, pesos } from '../dinero';
import { fechaADate, normalizarFecha, formatFecha } from '../fechas';
import { guessCategory, normalizarNombre } from '../categories';
import { normalizarUnidad } from './parser';

// Lo usan el navegador y el Worker: un solo criterio para decidir si un ticket cierra.

const MAX_ITEMS = 300;
// Por debajo de esto casi seguro se leyó "20.000" como 20.
const TOTAL_MINIMO_CREIBLE = 100;

const texto = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Reduce cualquier entrada (por ejemplo, la respuesta de una IA) a un borrador con la forma del contrato. */
export function normalizarBorrador(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const lista = (v) => (Array.isArray(v) ? v.slice(0, MAX_ITEMS) : []).filter(x => x && typeof x === 'object');
  const items = [];
  const descuentos = lista(r.descuentos)
    .map(d => ({ nombre: texto(d.nombre, 120) || 'Descuento', importe: redondear(Math.abs(parseImporte(d.importe) || 0)) }))
    .filter(d => d.importe > 0);

  lista(r.items).forEach(i => {
    const nombre = texto(i.nombre, 120);
    const importe = parseImporte(i.importe);
    if (!nombre || !importe) return;
    if (importe < 0) {
      descuentos.push({ nombre, importe: redondear(-importe) });
      return;
    }
    const qty = parseCantidad(i.qty ?? i.cantidad);
    items.push({
      nombre,
      qty: qty > 0 && qty < 10000 ? qty : 1,
      unit: normalizarUnidad(i.unit ?? i.unidad),
      importe: redondear(importe)
    });
  });

  const total = parseImporte(r.total);
  return {
    comercio: texto(r.comercio, 80),
    fecha: normalizarFecha(texto(r.fecha, 20)),
    numero: texto(r.numero, 40),
    items,
    descuentos,
    total: total > 0 ? redondear(total) : null
  };
}

const suma = (xs) => redondear(xs.reduce((acc, x) => acc + x.importe, 0));

/** Descuentos que hacen cerrar el ticket. Algunos comercios los informan pero ya los restaron del renglón. */
function descuentosQueCierran({ items, descuentos, total }) {
  const bruto = suma(items);
  // Estricta a propósito: con un margen porcentual, un importe mal leído podía cerrar igual.
  const tolerancia = 1.001;
  const opciones = [descuentos, [], ...descuentos.map((_, i) => descuentos.filter((__, j) => j !== i))];
  return opciones.find(d => Math.abs(bruto - suma(d) - total) <= tolerancia) || null;
}

/** Devuelve { ok, motivos, cierra, descuentos }. ok = se puede confirmar sin intervención. */
export function evaluarBorrador(b, hoy = new Date()) {
  const motivos = [];
  let cierra = false;
  let descuentos = b.descuentos;

  if (!b.items.length) motivos.push('No se pudieron leer los productos');
  if (!b.total) motivos.push('No se encontró el total');
  if (b.items.length && b.total) {
    const d = descuentosQueCierran(b);
    if (d) {
      cierra = true;
      descuentos = d;
    } else {
      const leido = suma(b.items) - suma(b.descuentos);
      motivos.push(`Los productos suman ${pesos(leido)} y el ticket dice ${pesos(b.total)}`);
    }
    if (b.total < TOTAL_MINIMO_CREIBLE) motivos.push('El total es demasiado bajo; revisá los importes');
  }

  const fecha = fechaADate(b.fecha);
  if (!fecha) {
    motivos.push('No se encontró la fecha');
  } else {
    const dias = (hoy - fecha) / 86400000;
    if (dias < -1) motivos.push('La fecha es futura');
    else if (dias > 366) motivos.push('La fecha es de hace más de un año');
  }
  if (!b.comercio) motivos.push('No se identificó el comercio');

  return { ok: motivos.length === 0, motivos, cierra, descuentos };
}

export function elegirMejor(a, b) {
  if (!a) return b;
  if (!b) return a;
  const [ea, eb] = [evaluarBorrador(a), evaluarBorrador(b)];
  if (ea.ok !== eb.ok) return ea.ok ? a : b;
  if (ea.cierra !== eb.cierra) return ea.cierra ? a : b;
  return b.items.length > a.items.length ? b : a;
}

export function huellaTicket({ comercio, fecha, numero, total, items }) {
  const digitos = String(numero || '').replace(/\D/g, '').replace(/^0+/, '');
  const base = `${fecha}|${Math.round((total || 0) * 100)}`;
  return digitos.length >= 5
    ? `n:${digitos}|${base}`
    : `c:${normalizarNombre(comercio)}|${base}|${items.length}`;
}

/** Compra ya cargada que corresponde a la misma operación, o null. */
export function buscarDuplicado(compra, compras) {
  return compras.find(p => {
    if (p.estado === 'anulada' || p.isSettlement) return false;
    if (p.ticket?.huella && p.ticket.huella === compra.ticket.huella) return true;
    if (p.ticket?.numero && compra.ticket.numero) return false; // dos comprobantes distintos
    return p.fecha === compra.fecha &&
      Math.abs(p.total - compra.total) < 0.01 &&
      normalizarNombre(p.comercio) === normalizarNombre(compra.comercio);
  }) || null;
}

/** Convierte el borrador en una compra lista para guardar, con los descuentos repartidos en los ítems. */
export function armarCompra(b, { quien, miembros, origen, hoy = new Date() }) {
  const ev = evaluarBorrador(b, hoy);
  const bruto = suma(b.items);
  const factor = ev.cierra && bruto > 0 ? b.total / bruto : 1;
  const base = b.items.length
    ? b.items
    : b.total ? [{ nombre: 'Compra sin detalle', qty: 1, unit: 'un', importe: b.total }] : [];

  const items = base.map(i => ({
    nombre: i.nombre,
    qty: i.qty,
    unit: i.unit,
    precio: redondear((i.importe * factor) / i.qty),
    cat: guessCategory(i.nombre),
    consumidores: [...miembros],
    shared: true
  }));

  const total = b.total || suma(b.items);
  const fecha = b.fecha || formatFecha(hoy);
  return {
    fecha,
    comercio: b.comercio || 'Sin identificar',
    quien,
    items,
    total,
    estado: ev.ok ? 'confirmada' : 'pendiente',
    ticket: {
      origen,
      numero: b.numero || '',
      huella: huellaTicket({ ...b, fecha, total }),
      motivos: ev.motivos
    }
  };
}
