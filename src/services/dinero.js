export const redondear = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Lee importes como se escriben en Argentina: 1.234,56 · 1.234 · 1234,5 · $ -995,00.
 * También acepta 1,234.56. Devuelve null si no hay un número.
 */
/** El OCR y algunos PDF escriben el signo menos con rayas (—, –, −). */
export const unificarGuiones = (s) => s.replace(/-*[\u2010-\u2015\u2212][-\u2010-\u2015\u2212]*/g, '-');

export function parseImporte(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  let s = unificarGuiones(String(raw ?? '')).replace(/[$\s]/g, '').replace(/ARS/i, '');
  if (!s) return null;
  const negativo = /^-|-$/.test(s);
  s = s.replace(/-/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const ultimo = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  let n;
  if (ultimo === -1) {
    n = Number(s);
  } else {
    const decimales = s.length - ultimo - 1;
    // Un separador seguido de tres dígitos es de miles; de uno o dos, decimal.
    n = decimales === 1 || decimales === 2
      ? Number(`${s.slice(0, ultimo).replace(/[.,]/g, '')}.${s.slice(ultimo + 1)}`)
      : Number(s.replace(/[.,]/g, ''));
  }
  if (!Number.isFinite(n)) return null;
  return negativo ? -n : n;
}

/** En cantidades el separador siempre es decimal: 0,745 kg. */
export function parseCantidad(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const s = String(raw ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

export function pesos(n) {
  return `$${Math.round(n || 0).toLocaleString('es-AR')}`;
}
