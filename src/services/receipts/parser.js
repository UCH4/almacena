import { parseImporte, parseCantidad, redondear, unificarGuiones } from '../dinero';
import { normalizarFecha } from '../fechas';

// Interpreta el texto de un ticket argentino, venga de un PDF, de un mail o de OCR.

const COMERCIOS = [
  ['Carrefour', /carrefour|\binc s\.?a/i],
  ['Coto', /\bcoto\b/i],
  ['Día', /supermercados? d[ií]a|d[ií]a argentina|^\s*d[ií]a\s*%?\s*$/im],
  ['Jumbo', /\bjumbo\b/i],
  ['Disco', /supermercados? disco|^\s*disco\b/im],
  ['Vea', /supermercados? vea|^\s*vea\b/im],
  ['ChangoMás', /chango\s?m[aá]s|\bdorinka\b/i],
  ['La Anónima', /la an[oó]nima/i],
  ['Makro', /\bmakro\b/i],
  ['Maxiconsumo', /maxi\s?consumo/i],
  ['Vital', /supermayorista vital/i],
  ['Diarco', /\bdiarco\b/i],
  ['Yaguar', /\byaguar\b/i],
  ['Cooperativa Obrera', /cooperativa obrera/i],
  ['Toledo', /supermercados? toledo/i],
  ['PedidosYa', /pedidos\s?ya/i],
  ['Rappi', /\brappi\b/i],
  ['Mercado Libre', /mercado\s?libre/i],
];

const NUM = String.raw`(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,]\d{1,2})?`;
const UNIDAD = String.raw`(?:kgs?|kilos?|grs?|g|lts?|l|ml|cc|unid(?:ades)?|uni?|u)\b\.?`;
const RE_IMPORTE_FIN = new RegExp(String.raw`(?:^|\s)((?:-\s?)?\$?\s?-?\s?${NUM}-?)\s*[A-Z*]?\s*$`);
const RE_CANT_X_PRECIO = new RegExp(String.raw`(\d+(?:[.,]\d+)?)\s*(${UNIDAD})?\s*[xX×*]\s*\$?\s*(${NUM})(?:\s*/?\s*(?:${UNIDAD}))?`, 'i');
const RE_SOLO_CANT = new RegExp(`^${RE_CANT_X_PRECIO.source}$`, 'i');

const RE_TOTAL = /^\W*(?:importe\s+)?total\b/i;
const RE_NO_ES_TOTAL = /total\s*(?:de\s+)?(?:desc|dto|ahorr|promo|bonif|iva|imp|art|items|ítems|unid|neto|bultos|productos\s*\(?\d+\)?\s*$)/i;
const RE_IGNORAR = /sub\s?-?total|\bcuit\b|\bi\.?v\.?a\b|ing(?:resos)?\.?\s*brutos|vuelto|cambio\b|tarjeta|\bvisa\b|master\s?card|maestro|cabal\b|\bd[eé]bito|\bcr[eé]dito|efectivo|mercado\s?pago|modo\b|cuenta\s?dni|cuotas?\b|\bcae\b|\bcai\b|transparencia fiscal|otros impuestos|nacionales indirectos|cajero|\bcaja\b|\bhora\b|tel[eé]?f?|gracias|orientaci[oó]n|defensa (?:al|del) consumidor|ahorr(?:aste|[oó])|usted ahorr|\bpago\b|\bpagaste|cupones|puntos/i;
const RE_ENCABEZADO = /fecha|factura|ti(?:ck|qu)et?|consumidor|comprobante|direcci[oó]n|domicilio|\bcantidad\b|\bn(?:ro|[°º])\b|https?:|www\./i;
const RE_DESCUENTO = /\bdesc(?:uento)?s?\b|\bdto\b|\bbonif\w*|\bpromo\w*|\brebaja|\boferta\b|\bcup[oó]n\b|\breintegro|\bahorro\b|\d\s?x\s?\d\s*$/i;

function tieneFormatoDeImporte(s) {
  return /[.,]\d{2}-?$/.test(s) || s.includes('$') || /\d[.,]\d{3}/.test(s);
}

function limpiarNombre(s) {
  return s
    .replace(/\(\s*\d{1,2}(?:[.,]\d+)?\s*%?\s*\)/g, ' ')   // alícuota (21,00)
    .replace(/\b\d{7,14}\b/g, ' ')                          // código de barras
    .replace(/[$|_~"“”]+/g, ' ')
    .replace(/^[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9]+/, '')
    .replace(/[\s.:\-*]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const tieneLetras = (s) => (s.match(/[A-Za-zÁÉÍÓÚÑáéíóúñ]/g) || []).length >= 2;
const cerca = (a, b) => Math.abs(a - b) <= Math.max(0.05, Math.abs(b) * 0.001);

export function normalizarUnidad(u) {
  const s = String(u || '').toLowerCase().replace('.', '');
  if (/^(kg|kgs|kilo|kilos)$/.test(s)) return 'kg';
  if (/^(g|gr|grs)$/.test(s)) return 'g';
  if (/^(l|lt|lts)$/.test(s)) return 'L';
  if (/^(ml|cc)$/.test(s)) return 'ml';
  return 'un';
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function detectarFecha(texto) {
  const lineas = texto.split('\n').filter(l => !/vto|venc|inicio de act|v[aá]lid/i.test(l));
  const enLinea = (l) => {
    let m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(l);
    if (m) return normalizarFecha(`${m[3]}/${m[2]}/${m[1]}`);
    m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(l);
    if (m) return normalizarFecha(`${m[1]}/${m[2]}/${m[3].length === 2 ? `20${m[3]}` : m[3]}`);
    m = /\b(\d{1,2}) de ([a-zé]+)(?: de(?:l)?)? (\d{4})/i.exec(l);
    const mes = m ? MESES.indexOf(m[2].toLowerCase()) + 1 : 0;
    return mes ? normalizarFecha(`${m[1]}/${mes}/${m[3]}`) : '';
  };
  const conRotulo = lineas.filter(l => /fecha/i.test(l)).map(enLinea).find(Boolean);
  return conRotulo || lineas.map(enLinea).find(Boolean) || '';
}

export function detectarNumero(texto) {
  const m = /\b(\d{4,5})\s?-\s?(\d{8})\b/.exec(texto);
  if (m) return `${m[1]}-${m[2]}`;
  const p = /(?:pedido|orden|ticket|tique|comprobante)\s*(?:n(?:ro|[°ºo])?\.?)?\s*[:#]?\s*(\d{5,})/i.exec(texto);
  return p ? p[1] : '';
}

export function detectarComercio(texto) {
  const conocido = COMERCIOS.find(([, re]) => re.test(texto));
  if (conocido) return conocido[0];
  const linea = texto.split('\n').map(l => l.trim()).slice(0, 8).find(l =>
    (l.match(/[A-Za-zÁÉÍÓÚÑáéíóúñ]/g) || []).length >= 4 &&
    !RE_IGNORAR.test(l) && !/fecha|factura|ticket|tique|consumidor|direcci|original|\d{4,}/i.test(l) && !RE_IMPORTE_FIN.test(l)
  );
  return linea ? limpiarNombre(linea).slice(0, 80) : '';
}

export function parseReceiptText(texto) {
  const limpio = unificarGuiones(String(texto || '')).replace(/\r/g, '').replace(/[\u00a0\t]/g, ' ');
  const lineas = limpio.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);

  const items = [];
  const descuentos = [];
  let total = null;
  let nombrePrevio = '';     // renglón de producto sin precio, a la espera del siguiente
  let cantidadPrevia = null; // "3 x 1.850,00" que antecede al producto

  let primeroDudoso = false; // el primer ítem pudo tomar como nombre una línea del encabezado

  const agregar = (nombre, qty, unit, importe) => {
    const n = limpiarNombre(nombre);
    if (!tieneLetras(n) || importe <= 0) return false;
    if (primeroDudoso && items.length === 1 && qty === 1 && cerca(items[0].importe, importe)) {
      primeroDudoso = false;
      items[0].nombre = n.slice(0, 120);
      return true;
    }
    const item = { nombre: n.slice(0, 120), qty, unit, importe: redondear(importe) };
    if (cantidadPrevia && qty === 1 && cerca(cantidadPrevia.importe, importe)) {
      item.qty = cantidadPrevia.qty;
      item.unit = cantidadPrevia.unit;
    }
    cantidadPrevia = null;
    nombrePrevio = '';
    items.push(item);
    return true;
  };

  for (const original of lineas) {
    const linea = original.replace(/\(\s*\d{1,2}(?:[.,]\d+)?\s*%?\s*\)/g, ' ').replace(/\s+/g, ' ').trim();
    const mImporte = RE_IMPORTE_FIN.exec(linea);
    const crudo = mImporte?.[1].trim();
    const importe = mImporte && tieneFormatoDeImporte(crudo) ? parseImporte(crudo) : null;

    if (RE_TOTAL.test(linea) && !RE_NO_ES_TOTAL.test(linea)) {
      if (importe !== null && importe > 0) total = importe;
      continue;
    }
    if (total !== null) continue; // después del total vienen medios de pago y leyendas
    if (RE_IGNORAR.test(linea) || RE_NO_ES_TOTAL.test(linea)) { nombrePrevio = ''; continue; }

    if (importe !== null && (importe < 0 || RE_DESCUENTO.test(linea.slice(0, mImporte.index)))) {
      descuentos.push({
        nombre: limpiarNombre(linea.slice(0, mImporte.index)) || 'Descuento',
        importe: redondear(Math.abs(importe))
      });
      continue;
    }

    // "3 x 1.850,00" solo en el renglón, sin total de línea
    const solo = RE_SOLO_CANT.exec(linea);
    if (solo) {
      const qty = parseCantidad(solo[1]);
      const unit = normalizarUnidad(solo[2]);
      const calculado = redondear(qty * parseImporte(solo[3]));
      const anterior = items[items.length - 1];
      if (nombrePrevio) {
        agregar(nombrePrevio, qty, unit, calculado);
        primeroDudoso = items.length === 1;
      }
      else if (anterior && anterior.qty === 1 && cerca(calculado, anterior.importe)) Object.assign(anterior, { qty, unit });
      else cantidadPrevia = { qty, unit, importe: calculado };
      continue;
    }

    if (importe === null) {
      if (RE_ENCABEZADO.test(linea)) nombrePrevio = '';
      else if (tieneLetras(limpiarNombre(linea))) nombrePrevio = linea;
      continue;
    }

    const resto = linea.slice(0, mImporte.index).trim();

    // "BANANA 0,745 kg x 2.400,00   1.788,00", con el nombre en este renglón o en el anterior
    const mCant = RE_CANT_X_PRECIO.exec(resto);
    if (mCant && cerca(parseCantidad(mCant[1]) * parseImporte(mCant[3]), importe)) {
      const propio = limpiarNombre(resto.replace(mCant[0], ' '));
      if (agregar(tieneLetras(propio) ? propio : nombrePrevio, parseCantidad(mCant[1]), normalizarUnidad(mCant[2]), importe)) continue;
    }

    // Columnas de factura: "Leche entera  3 un  1.850,00  5.550,00" o "3  Leche entera  1.850,00  5.550,00"
    const mUnit = RE_IMPORTE_FIN.exec(resto);
    if (mUnit) {
      const unitario = parseImporte(mUnit[1]);
      const izquierda = resto.slice(0, mUnit.index).trim();
      const alFinal = new RegExp(String.raw`^(.*\S)\s+(\d+(?:[.,]\d+)?)\s*(${UNIDAD})?$`, 'i').exec(izquierda);
      const alInicio = new RegExp(String.raw`^(\d+(?:[.,]\d+)?)\s*(${UNIDAD})?\s+(.*\S)$`, 'i').exec(izquierda);
      const opciones = [
        alFinal && { nombre: alFinal[1], qty: parseCantidad(alFinal[2]), unit: alFinal[3] },
        alInicio && { nombre: alInicio[3], qty: parseCantidad(alInicio[1]), unit: alInicio[2] },
      ].filter(o => o && o.qty > 0 && cerca(o.qty * unitario, importe));
      if (opciones.length && agregar(opciones[0].nombre, opciones[0].qty, normalizarUnidad(opciones[0].unit), importe)) continue;
      if (cerca(unitario, importe) && agregar(izquierda, 1, 'un', importe)) continue;
    }

    // "2x Gaseosa cola 2.25L  $6.200"
    const mPrefijo = /^(\d{1,3})\s*[xX×]\s+(?=\D)(.+)$/.exec(resto);
    if (mPrefijo && agregar(mPrefijo[2], Number(mPrefijo[1]), 'un', importe)) continue;

    agregar(tieneLetras(limpiarNombre(resto)) ? resto : nombrePrevio, 1, 'un', importe);
  }

  return {
    comercio: detectarComercio(limpio),
    fecha: detectarFecha(limpio),
    numero: detectarNumero(limpio),
    items,
    descuentos,
    total
  };
}

