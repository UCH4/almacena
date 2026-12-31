import { normalizarNombre } from './categories';
import { fechaADate } from './fechas';

// Con inflación, un precio viejo siempre parece "más barato": entre comercios solo se comparan recientes.
const DIAS_COMPARABLES = 45;
const DIA = 86400000;
const VACIAS = new Set(['de', 'del', 'la', 'el', 'x', 'con', 'por']);
const A_BASE = { kg: ['g', 1000], g: ['g', 1], l: ['ml', 1000], ml: ['ml', 1] };
const unidadCorta = (u) => (/^k/.test(u) ? 'kg' : /^g/.test(u) ? 'g' : /^l/.test(u) ? 'l' : 'ml');

/** Mismo producto aunque cambien el orden de las palabras o la forma del tamaño ("1 Lt" = "1000ml"). */
export function claveDePrecio(nombre, unidad = 'un') {
  const texto = normalizarNombre(nombre).replace(/(\d+(?:[.,]\d+)?)\s*(kgs?|grs?|g|lts?|l|ml|cc)\b/g, (_, n, u) => {
    const [base, factor] = A_BASE[unidadCorta(u)];
    return ` ${Math.round(Number(n.replace(',', '.')) * factor)}${base} `;
  });
  const palabras = [...new Set(texto.split(' ').filter(p => p && !VACIAS.has(p)))].sort();
  return palabras.length ? `${palabras.join(' ')}|${enUnidadGrande(1, unidad)[1]}` : '';
}

/** Precio por kilo o litro cuando se vende suelto. */
function enUnidadGrande(precio, unidad) {
  if (unidad === 'g') return [precio * 1000, 'kg'];
  if (unidad === 'ml') return [precio * 1000, 'L'];
  return [precio, unidad === 'kg' || unidad === 'L' ? unidad : 'un'];
}

/** Sigue las uniones hechas a mano ("es el mismo producto"). */
export function resolver(clave, iguales = {}) {
  const vistas = new Set();
  let actual = clave;
  while (iguales[actual] && !vistas.has(actual)) {
    vistas.add(actual);
    actual = iguales[actual];
  }
  return actual;
}

const variacion = (nuevo, viejo) => (nuevo - viejo) / viejo;

/** Un registro por producto, con su historia de precios. Lo comprado más recientemente primero. */
export function calcularPrecios(purchases, iguales = {}, hoy = new Date()) {
  const porClave = new Map();
  purchases.filter(c => c.estado === 'confirmada' && !c.isSettlement).forEach(c => {
    const cuando = fechaADate(c.fecha);
    if (!cuando) return;
    (c.items || []).forEach(i => {
      const propia = claveDePrecio(i.nombre, i.unit);
      if (!propia || !(i.precio > 0)) return;
      const clave = resolver(propia, iguales);
      const [precio, unidad] = enUnidadGrande(i.precio, i.unit);
      if (!porClave.has(clave)) porClave.set(clave, { clave, unidad, compras: [], claves: new Set() });
      const p = porClave.get(clave);
      p.claves.add(propia);
      p.compras.push({ nombre: i.nombre, precio, comercio: c.comercio, fecha: c.fecha, cuando, qty: i.qty });
    });
  });

  return [...porClave.values()].map(({ clave, unidad, compras, claves }) => {
    compras.sort((a, b) => b.cuando - a.cuando);
    const ultimo = compras[0];
    const previo = compras.find(x => x.cuando < ultimo.cuando) || null;
    const porComercio = new Map();
    compras.filter(x => (hoy - x.cuando) / DIA <= DIAS_COMPARABLES).forEach(x => {
      const k = normalizarNombre(x.comercio);
      if (!porComercio.has(k)) porComercio.set(k, x); // el más reciente de cada uno
    });
    const comercios = [...porComercio.values()].sort((a, b) => a.precio - b.precio);
    return {
      clave, unidad, compras, ultimo, previo,
      nombre: ultimo.nombre,
      unidos: [...claves].filter(k => k !== clave),
      cambio: previo ? variacion(ultimo.precio, previo.precio) : null,
      comercios,
      ahorro: comercios.length > 1 ? 1 - comercios[0].precio / comercios.at(-1).precio : 0
    };
  }).sort((a, b) => b.ultimo.cuando - a.ultimo.cuando || a.nombre.localeCompare(b.nombre, 'es'));
}

/**
 * Cuánto cambió lo que esta casa compra, comparando cada producto con su compra de hace 20 a 75 días.
 * null si hay menos de 3 productos: con menos no dice nada.
 */
export function cambioDeCanasta(precios, hoy = new Date()) {
  let antes = 0;
  let ahora = 0;
  let productos = 0;
  precios.forEach(({ ultimo, compras }) => {
    if ((hoy - ultimo.cuando) / DIA > DIAS_COMPARABLES) return;
    const base = compras.find(x => { const d = (ultimo.cuando - x.cuando) / DIA; return d >= 20 && d <= 75; });
    if (!base) return;
    antes += base.precio * ultimo.qty;
    ahora += ultimo.precio * ultimo.qty;
    productos++;
  });
  return productos >= 3 ? { cambio: variacion(ahora, antes), productos } : null;
}

/** Precio conocido para un ítem de la lista de compras. */
export function precioPara(nombre, precios, iguales = {}) {
  const claves = ['un', 'kg', 'L'].map(u => resolver(claveDePrecio(nombre, u), iguales));
  return precios.find(p => claves.includes(p.clave)) || null;
}

export const porcentaje = (n) => `${n > 0 ? '+' : ''}${(n * 100).toFixed(Math.abs(n) < 0.1 ? 1 : 0).replace('.', ',')} %`;
