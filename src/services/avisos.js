import { fechaADate } from './fechas';
import { pesos } from './dinero';
import { diasParaVencer } from './vencimientos';
import { crearBackup } from './backup';
import { iaDisponible, pedirAlWorker } from './workerClient';

const SEMANA = 7 * 86400000;
const callado = (e) => console.warn('Avisos y copias:', e.message);

/** Lo que vence en los próximos 45 días: el aviso sale aunque nadie abra la app. */
export const proximosAVencer = (products, hoy) => products
  .filter(p => { const d = p.stock > 0 ? diasParaVencer(p, hoy) : null; return d !== null && d >= 0 && d <= 45; })
  .sort((a, b) => fechaADate(a.vence) - fechaADate(b.vence))
  .slice(0, 100)
  .map(({ nombre, vence }) => ({ nombre, vence }));

/** Envía solo si algo cambió, o una vez por semana para que no caduque. */
export async function sincronizarAvisos(houseId, products, subscription) {
  if (!iaDisponible() || !navigator.onLine) return;
  const vencen = proximosAVencer(products);
  const clave = `alacena_avisos:${houseId}`;
  const huella = JSON.stringify([vencen, subscription?.endpoint || '']);
  const previo = JSON.parse(localStorage.getItem(clave) || '{}');
  if (previo.huella === huella && Date.now() - previo.cuando < SEMANA) return;
  await pedirAlWorker('/avisos', { houseId, vencen, ...(subscription && { subscription }) }, { ms: 10000 });
  localStorage.setItem(clave, JSON.stringify({ huella, cuando: Date.now() }));
}

/** Al desactivar, salir de la casa o cerrar sesión: que no sigan llegando avisos a este equipo. */
export async function dejarDeAvisar(houseId) {
  localStorage.removeItem(`alacena_avisos:${houseId}`);
  if (iaDisponible() && navigator.onLine) await pedirAlWorker('/avisos', { houseId, subscription: null }, { ms: 5000 }).catch(callado);
}

export const mensajeDeCompras = (quien, compras) => (compras.length === 1
  ? `${quien} cargó ${pesos(compras[0].total)} en ${compras[0].comercio}`
  : `${quien} cargó ${compras.length} compras por ${pesos(compras.reduce((a, c) => a + c.total, 0))}`);

const avisarCasa = (houseId, mensaje, tipo) =>
  pedirAlWorker('/compra', { houseId, mensaje, tipo }, { ms: 10000, keepalive: true }).catch(callado);

let pendientes = [];
let destino = null;
let reloj;
function enviarPendientes() {
  clearTimeout(reloj);
  if (!pendientes.length) return;
  const mensaje = mensajeDeCompras(destino.quien, pendientes);
  pendientes = [];
  avisarCasa(destino.houseId, mensaje, 'compra');
}

/** Junta las compras cargadas seguidas para mandar un solo aviso. Si se cierra la app, sale en el momento. */
export function avisarCompra(house, quien, compra) {
  if (!iaDisponible() || house.members.length < 2 || compra.estado !== 'confirmada') return;
  if (destino && destino.houseId !== house.id) enviarPendientes();
  destino = { houseId: house.id, quien };
  pendientes.push(compra);
  clearTimeout(reloj);
  reloj = setTimeout(enviarPendientes, 8000);
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enviarPendientes(); });
}

/** Cuando alguien salda una deuda. */
export function avisarPago(house, de, a, monto) {
  if (!iaDisponible() || house.members.length < 2) return;
  avisarCasa(house.id, `${de} le pagó ${pesos(monto)} a ${a}`, 'pago');
}

/** Copia semanal en la nube. Pregunta antes para no leer toda la base si otra persona ya la hizo. */
export async function copiaSemanal(house, leerTodo) {
  const clave = `alacena_copia:${house.id}`;
  if (!iaDisponible() || !navigator.onLine || Date.now() - Number(localStorage.getItem(clave) || 0) < 86400000) return;
  const { hace_falta: haceFalta } = await pedirAlWorker('/copia', { houseId: house.id }, { ms: 10000 });
  if (haceFalta) {
    const datos = await leerTodo(house.id);
    if (datos.parcial) return; // sin conexión real no se guarda una copia incompleta
    await pedirAlWorker('/copia', { houseId: house.id, copia: crearBackup(house, datos) }, { ms: 30000 });
  }
  localStorage.setItem(clave, String(Date.now()));
}

export const listarCopias = async (houseId) => (await pedirAlWorker('/copias', { houseId }, { ms: 15000 })).fechas;
export const traerCopia = async (houseId, fecha) => JSON.stringify((await pedirAlWorker('/copias', { houseId, fecha }, { ms: 30000 })).copia);
