import { formatFecha, fechaADate, normalizarFecha } from './fechas';
import { normalizarNombre } from './categories';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_EN = { jan: 0, apr: 3, aug: 7, dec: 11, set: 8 };
const mesDe = (t) => MESES_EN[t] ?? MESES.indexOf(t);

const armar = (d, m, a) => {
  const anio = a < 100 ? 2000 + a : a;
  // Si el envase trae solo mes y año, vale hasta el último día de ese mes.
  return d === null ? formatFecha(new Date(anio, m, 0)) : normalizarFecha(`${d}/${m}/${anio}`);
};

function fechasEn(texto) {
  const halladas = [];
  const probar = (re, leer) => {
    texto = texto.replace(re, (...m) => {
      const fecha = leer(m);
      if (fecha) halladas.push({ fecha, pos: m.at(-2) });
      return ' '.repeat(m[0].length); // que no la vuelva a tomar otra regla
    });
  };
  probar(/\b(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(\d{4}|\d{2})\b/g, m => armar(+m[1], +m[2], +m[3]));
  probar(/\b(\d{1,2})[\s/.-]?(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic|jan|apr|aug|dec)[a-z]*[\s/.-]?(\d{4}|\d{2})\b/g, m => armar(+m[1], mesDe(m[2]) + 1, +m[3]));
  probar(/\b(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic|jan|apr|aug|dec)[a-z]*[\s/.-]?(\d{4}|\d{2})\b/g, m => armar(null, mesDe(m[1]) + 1, +m[2]));
  probar(/\b(0?[1-9]|1[0-2])\s?[/.-]\s?(20\d{2}|\d{2})\b/g, m => armar(null, +m[1], +m[2]));
  return halladas;
}

/**
 * Vencimiento impreso en un envase, o ''. Prefiere la fecha rotulada; si no, la más lejana,
 * porque la otra suele ser la de elaboración.
 */
export function detectarVencimiento(texto, hoy = new Date()) {
  const t = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const razonables = fechasEn(t).filter(({ fecha }) => {
    const anios = (fechaADate(fecha) - hoy) / 31557600000;
    return anios > -2 && anios < 10;
  });
  const rotulo = /\b(vto|venc\w*|vence|v:|cad\w*|consumir\s+(preferentemente\s+)?antes|exp\w*|best before|use by)/.exec(t);
  const rotulada = rotulo && razonables.filter(f => f.pos >= rotulo.index).sort((a, b) => a.pos - b.pos)[0];
  const elegida = rotulada || razonables.sort((a, b) => fechaADate(b.fecha) - fechaADate(a.fecha))[0];
  return elegida?.fecha || '';
}

/** Días que faltan (negativo si ya venció), o null si no tiene fecha. */
export function diasParaVencer(producto, hoy = new Date()) {
  const fecha = fechaADate(producto?.vence);
  if (!fecha) return null;
  return Math.round((fecha - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 12)) / 86400000);
}

export const estaVencido = (p, hoy) => (diasParaVencer(p, hoy) ?? 0) < 0;
export const porVencer = (p, hoy) => p.stock > 0 && (diasParaVencer(p, hoy) ?? 99) <= 3;

export function textoVencimiento(producto, hoy) {
  const d = diasParaVencer(producto, hoy);
  if (d === null) return '';
  if (d < 0) return 'Vencido';
  if (d === 0) return 'Vence hoy';
  if (d === 1) return 'Vence mañana';
  return d <= 30 ? `Vence en ${d} días` : `Vence ${producto.vence}`;
}

/** Producto del stock que más palabras comparte con el nombre leído en el envase. */
export function emparejar(nombre, products) {
  const buscadas = normalizarNombre(nombre).split(' ').filter(p => p.length > 2);
  let mejor = null;
  products.forEach(p => {
    const propias = normalizarNombre(p.nombre).split(' ').filter(x => x.length > 2);
    const comunes = propias.filter(x => buscadas.some(b => b.startsWith(x) || x.startsWith(b))).length;
    const puntaje = comunes / Math.max(1, propias.length);
    if (puntaje >= 0.5 && (!mejor || puntaje > mejor.puntaje)) mejor = { p, puntaje };
  });
  return mejor?.p || null;
}

/** Dónde se guarda: lo elegido a mano o, si no, lo habitual para ese producto. */
export function lugarDe({ lugar, nombre, cat }) {
  if (lugar) return lugar;
  if (/helado|congelad|freezer|\bhielo/.test(normalizarNombre(nombre))) return 'freezer';
  return ['lácteos', 'carnes', 'verduras', 'bebidas'].includes(cat) ? 'heladera' : 'alacena';
}
