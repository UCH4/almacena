import { parseReceiptText } from './parser';
import { normalizarBorrador, evaluarBorrador, elegirMejor } from './verificar';
import { leerQrFiscal } from './qrFiscal';
import { pedirAlWorker, iaDisponible } from '../workerClient';

// Convierte un archivo en un borrador de compra. Solo corre en el navegador.
// PDF, QR y Tesseract se descargan recién cuando hacen falta.

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_PAGINAS = 5;

function tipoDe(file) {
  const nombre = (file.name || '').toLowerCase();
  if (file.type === 'application/pdf' || nombre.endsWith('.pdf')) return 'pdf';
  if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/.test(nombre)) return 'foto';
  if (file.type === 'text/html' || /\.html?$/.test(nombre)) return 'html';
  if (file.type.startsWith('text/') || nombre.endsWith('.txt')) return 'texto';
  return null;
}

export function htmlATexto(html) {
  const docu = new DOMParser().parseFromString(html, 'text/html');
  docu.querySelectorAll('script,style,head').forEach(n => n.remove());
  docu.querySelectorAll('td,th').forEach(n => n.append(' '));
  docu.querySelectorAll('br,tr,p,div,li,h1,h2,h3,h4').forEach(n => n.after('\n'));
  // Las tablas de mails traen saltos de línea del código fuente dentro de cada celda.
  docu.querySelectorAll('tr').forEach(tr => {
    if (!tr.querySelector('table')) tr.textContent = tr.textContent.replace(/\s+/g, ' ');
  });
  return docu.body.textContent;
}

// ── Lecturas ──

const deTexto = (texto) => normalizarBorrador(parseReceiptText(texto));

async function conIA(cuerpo) {
  return normalizarBorrador((await pedirAlWorker('/ticket', cuerpo)).ticket);
}

/** Primero nuestro analizador, que es exacto y privado; la IA solo si las cuentas no cierran. */
async function leerTexto(texto, paso) {
  const propio = deTexto(texto);
  if (evaluarBorrador(propio).ok || !iaDisponible()) return propio;
  paso('Interpretando con IA…');
  try {
    return elegirMejor(propio, await conIA({ texto: texto.slice(0, 20000) }));
  } catch (e) {
    console.warn('Lectura con IA:', e.message);
    return propio;
  }
}

async function buscarQr(canvas) {
  try {
    const { default: jsQR } = await import('jsqr');
    const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const qr = jsQR(data, width, height);
    return qr ? leerQrFiscal(qr.data) : null;
  } catch (e) {
    console.warn('Lectura de QR:', e.message);
    return null;
  }
}

async function textoLocal(canvas, paso) {
  paso('Leyendo en el dispositivo…');
  const { default: Tesseract } = await import('tesseract.js');
  const { data } = await Tesseract.recognize(canvas, 'spa', {
    logger: m => { if (m.status === 'recognizing text') paso(`Leyendo en el dispositivo… ${Math.round(m.progress * 100)}%`); }
  });
  return data.text;
}

const ocrLocal = async (canvas, paso) => deTexto(await textoLocal(canvas, paso));

async function leerCanvas(canvas, paso) {
  realzar(canvas);
  let borrador = null;
  if (iaDisponible() && navigator.onLine) {
    paso('Leyendo con IA…');
    try {
      borrador = await conIA({ imagen: canvas.toDataURL('image/jpeg', 0.85) });
    } catch (e) {
      console.warn('Lectura con IA:', e.message);
    }
  }
  // Segunda opinión: gana la lectura que cierra con el total.
  if (!borrador?.items.length || !evaluarBorrador(borrador).cierra) {
    try {
      borrador = elegirMejor(borrador, await ocrLocal(canvas, paso));
    } catch (e) {
      if (!borrador) {
        throw new Error(navigator.onLine
          ? 'No se pudo leer la imagen. Probá con otra foto o cargala a mano.'
          : 'La primera lectura necesita conexión. Probá de nuevo cuando tengas señal.', { cause: e });
      }
    }
  }
  return borrador;
}

/** El QR fiscal es un dato oficial: manda sobre lo leído. */
const aplicarQr = (b, qr) => (qr ? { ...b, fecha: qr.fecha, total: qr.total, numero: qr.numero || b.numero } : b);

// ── Imágenes ──

function nuevoCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

/** Pasa a grises y estira el contraste: mejora mucho las fotos oscuras o de papel gastado. */
function realzar(canvas) {
  const ctx = canvas.getContext('2d');
  const imagen = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const p = imagen.data;
  const histograma = new Uint32Array(256);
  for (let i = 0; i < p.length; i += 4) {
    p[i] = (p[i] * 3 + p[i + 1] * 6 + p[i + 2]) / 10;
    histograma[p[i]]++;
  }
  const pixeles = p.length / 4;
  let negro = 0;
  let blanco = 255;
  for (let n = histograma[0]; n < pixeles * 0.01; n += histograma[++negro]);
  for (let n = histograma[255]; n < pixeles * 0.02; n += histograma[--blanco]);
  const escala = 255 / Math.max(1, blanco - negro);
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = (p[i] - negro) * escala; // el arreglo recorta a 0-255
  ctx.putImageData(imagen, 0, 0);
}

async function imagenACanvas(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (e) {
    throw new Error('Este navegador no puede abrir esa imagen. Guardala como JPG o sacale una captura.', { cause: e });
  }
  // Se limita la superficie y no el alto, para no borronear tickets largos.
  const escala = Math.min(1, 1600 / bitmap.width, Math.sqrt(6e6 / (bitmap.width * bitmap.height)));
  const { canvas, ctx } = nuevoCanvas(bitmap.width * escala, bitmap.height * escala);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

// ── PDF ──

/** Rearma los renglones: el PDF entrega fragmentos sueltos con su posición. */
export function renglonesDePdf(fragmentos) {
  const renglones = [];
  fragmentos.filter(f => f.str?.trim()).forEach(f => {
    const [x, y, alto] = [f.transform[4], f.transform[5], f.height || 8];
    let r = renglones.find(l => Math.abs(l.y - y) < alto * 0.5);
    if (!r) renglones.push(r = { y, partes: [] });
    r.partes.push({ x, fin: x + (f.width || 0), alto, str: f.str });
  });
  return renglones.sort((a, b) => b.y - a.y).map(({ partes }) => {
    let fin = null;
    return partes.sort((a, b) => a.x - b.x).map(p => {
      const separado = fin !== null && p.x - fin > p.alto * 0.15;
      fin = p.fin;
      return (separado ? ' ' : '') + p.str;
    }).join('');
  }).join('\n');
}

async function leerPdf(file, paso) {
  paso('Abriendo PDF…');
  const [pdfjs, { default: workerSrc }] = await Promise.all([
    import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

  const tarea = pdfjs.getDocument({ data: await file.arrayBuffer() });
  let pdf;
  try {
    pdf = await tarea.promise;
  } catch (e) {
    throw new Error(e.name === 'PasswordException'
      ? 'El PDF tiene contraseña. Guardá una copia sin contraseña y probá de nuevo.'
      : 'El PDF está dañado o no se puede abrir.', { cause: e });
  }

  try {
    const paginas = await Promise.all(
      Array.from({ length: Math.min(pdf.numPages, MAX_PAGINAS) }, (_, i) => pdf.getPage(i + 1))
    );
    const textos = await Promise.all(paginas.map(async p => renglonesDePdf((await p.getTextContent()).items)));
    const texto = textos.join('\n');

    let borrador = texto.replace(/\s/g, '').length > 40 ? await leerTexto(texto, paso) : null;
    if (borrador && evaluarBorrador(borrador).ok) return borrador;

    // Escaneado, o el texto no alcanzó: se mira como imagen.
    const vistas = paginas.map(p => p.getViewport({ scale: Math.min(2, 1400 / p.getViewport({ scale: 1 }).width) }));
    const { canvas, ctx } = nuevoCanvas(
      Math.max(...vistas.map(v => v.width)), Math.min(8000, vistas.reduce((h, v) => h + v.height, 0))
    );
    let y = 0;
    for (const [i, p] of paginas.entries()) {
      if (y >= canvas.height) break;
      const hoja = nuevoCanvas(vistas[i].width, vistas[i].height);
      await p.render({ canvas: hoja.canvas, canvasContext: hoja.ctx, viewport: vistas[i] }).promise;
      ctx.drawImage(hoja.canvas, 0, y);
      y += vistas[i].height;
    }
    const qr = await buscarQr(canvas);
    if (borrador) borrador = aplicarQr(borrador, qr);
    if (borrador?.items.length && evaluarBorrador(borrador).cierra) return borrador;
    return elegirMejor(borrador, aplicarQr(await leerCanvas(canvas, paso), qr));
  } finally {
    tarea.destroy();
  }
}

/** Productos y fechas de una foto de envases: [{ nombre, fecha }], con la fecha como está impresa. */
export async function leerEnvases(file) {
  if (tipoDe(file) !== 'foto') throw new Error('Usá una foto.');
  if (file.size > MAX_BYTES) throw new Error('La foto supera los 15 MB.');
  const canvas = await imagenACanvas(file);
  if (iaDisponible() && navigator.onLine) {
    try {
      const { productos } = await pedirAlWorker('/vencimientos', { imagen: canvas.toDataURL('image/jpeg', 0.85) });
      if (productos.length) return productos;
    } catch (e) {
      console.warn('Vencimientos con IA:', e.message);
    }
  }
  realzar(canvas);
  try {
    const texto = await textoLocal(canvas, () => {});
    // La línea con más letras suele ser el nombre.
    const letras = (l) => l.replace(/[^a-záéíóúñ]/gi, '').length;
    const nombre = texto.split('\n').filter(l => !/vto|venc|elab|lote|consumir/i.test(l)).sort((a, b) => letras(b) - letras(a))[0] || '';
    return [{ nombre: letras(nombre) > 3 ? nombre.trim() : '', fecha: texto }];
  } catch (e) {
    throw new Error('No se pudo leer la foto. Escribí la fecha a mano.', { cause: e });
  }
}

/** Devuelve { borrador, origen }. Lanza un error con mensaje para mostrar si no hay nada utilizable. */
export async function leerArchivo(file, paso = () => {}) {
  const tipo = tipoDe(file);
  if (!tipo) throw new Error('Tipo de archivo no admitido. Usá una foto, PDF, HTML o texto.');
  if (file.size > MAX_BYTES) throw new Error('El archivo supera los 15 MB.');
  if (!file.size) throw new Error('El archivo está vacío.');

  let borrador;
  if (tipo === 'pdf') {
    borrador = await leerPdf(file, paso);
  } else if (tipo === 'foto') {
    paso('Preparando imagen…');
    const canvas = await imagenACanvas(file);
    const qr = await buscarQr(canvas);
    borrador = aplicarQr(await leerCanvas(canvas, paso), qr);
  } else {
    const contenido = await file.text();
    borrador = await leerTexto(tipo === 'html' ? htmlATexto(contenido) : contenido, paso);
  }

  if (!borrador?.items.length && !borrador?.total) {
    throw new Error('No se encontraron productos ni un total. Probá con una foto más nítida o cargalo a mano.');
  }
  return { borrador, origen: tipo === 'html' ? 'texto' : tipo };
}
