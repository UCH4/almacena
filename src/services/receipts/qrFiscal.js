import { normalizarFecha } from '../fechas';

/**
 * QR de factura electrónica argentina: https://www.afip.gob.ar/fe/qr/?p=<JSON en base64>.
 * Devuelve { fecha, numero, total } o null si el texto es otra cosa.
 */
export function leerQrFiscal(contenido) {
  try {
    const url = new URL(contenido);
    if (!/(^|\.)(afip|arca)\.gob\.ar$/.test(url.hostname)) return null;
    // "+" llega como espacio en la query
    const p = (url.searchParams.get('p') || '').replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
    const d = JSON.parse(atob(p));
    const [a, m, dia] = String(d.fecha).split('-');
    const fecha = normalizarFecha(`${dia}/${m}/${a}`);
    const total = Number(d.importe) * (d.moneda && d.moneda !== 'PES' ? Number(d.ctz) || 1 : 1);
    if (!fecha || !(total > 0)) return null;
    return {
      fecha,
      total: Math.round(total * 100) / 100,
      numero: d.nroCmp ? `${String(d.ptoVta || 0).padStart(5, '0')}-${String(d.nroCmp).padStart(8, '0')}` : ''
    };
  } catch {
    return null;
  }
}
