import { ErrorHttp } from './errores.js';
import { mandarA } from './push.js';
import { diasParaVencer } from '../../src/services/vencimientos.js';

// Avisos y copias por casa, guardados en KV. Claves:
//   v:{casa}         lo que vence pronto y quiénes son miembros
//   s:{casa}:{uid}   dónde avisarle a cada persona
//   c:{casa}:{fecha} copia de seguridad semanal

const DIA = 86400;
const MAX_COPIA = 8 * 1024 * 1024;
const corto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Lee la casa con la sesión de quien pide: si no es miembro, las reglas de Firestore lo rechazan. */
export async function miembrosDe(env, houseId, { uid, token }) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(houseId || ''))) throw new ErrorHttp(400, 'Falta la casa.');
  if (!env.DATOS) throw new ErrorHttp(503, 'Los avisos todavía no están configurados.');
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/houses/${houseId}?mask.fieldPaths=members`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 403 || res.status === 404) throw new ErrorHttp(403, 'No sos parte de esa casa.');
  if (!res.ok) throw new ErrorHttp(502, 'No se pudo comprobar la casa. Probá de nuevo.');
  const miembros = ((await res.json()).fields?.members?.arrayValue?.values || []).map(v => v.stringValue);
  if (!miembros.includes(uid)) throw new ErrorHttp(403, 'No sos parte de esa casa.');
  return miembros;
}

/** Actualiza lo que vence y, si viene, dónde avisarle a esta persona (null = dejar de avisarle). */
export async function sincronizarAvisos(env, body, quien) {
  const miembros = await miembrosDe(env, body.houseId, quien);
  const clave = `s:${body.houseId}:${quien.uid}`;
  if (body.subscription === null) await env.DATOS.delete(clave);
  else if (body.subscription?.endpoint) await env.DATOS.put(clave, JSON.stringify(body.subscription).slice(0, 2000), { expirationTtl: 90 * DIA });
  if (Array.isArray(body.vencen)) {
    const vencen = body.vencen.slice(0, 100).map(p => ({ nombre: corto(p?.nombre, 80), vence: corto(p?.vence, 10) }));
    await env.DATOS.put(`v:${body.houseId}`, JSON.stringify({ miembros, vencen }), { expirationTtl: 45 * DIA });
  }
  return { ok: true };
}

/** Manda un aviso a los miembros con avisos activados. Los destinos que ya no existen se borran. */
async function avisar(env, houseId, miembros, aviso, menos) {
  const { keys } = await env.DATOS.list({ prefix: `s:${houseId}:` });
  const enviados = await Promise.all(keys.map(async ({ name }) => {
    const uid = name.split(':')[2];
    if (!miembros.includes(uid)) return env.DATOS.delete(name);
    if (uid === menos) return false;
    try {
      const estado = await mandarA(env, await env.DATOS.get(name, 'json'), aviso);
      if (estado === 404 || estado === 410) await env.DATOS.delete(name);
      return estado < 300;
    } catch (e) {
      console.error('Aviso:', e.message);
      return false;
    }
  }));
  return enviados.filter(e => e === true).length;
}

/** Compra cargada o deuda saldada: le llega a todos menos a quien la registró. */
export async function avisarCompra(env, body, quien) {
  const miembros = await miembrosDe(env, body.houseId, quien);
  const mensaje = corto(body.mensaje, 160);
  if (!mensaje) throw new ErrorHttp(400, 'Falta el mensaje.');
  return { enviados: await avisar(env, body.houseId, miembros, { ...(body.tipo === 'pago' ? { title: '💸 Pago registrado', tag: 'pago' } : { title: '🛒 Compra nueva', tag: 'compra' }), body: mensaje }, quien.uid) };
}

export function textoDeVencimientos(vencen, hoy) {
  const de = (n) => vencen.filter(p => diasParaVencer(p, hoy) === n).map(p => p.nombre);
  const [hoyVencen, manana] = [de(0), de(1)];
  const listar = (xs) => xs.slice(0, 4).join(', ') + (xs.length > 4 ? ` y ${xs.length - 4} más` : '');
  return [hoyVencen.length && `Hoy: ${listar(hoyVencen)}`, manana.length && `Mañana: ${listar(manana)}`].filter(Boolean).join('. ');
}

/** Una vez por día. */
export async function avisarVencimientos(env, hoy = new Date()) {
  if (!env.DATOS) return;
  let cursor;
  do {
    const pagina = await env.DATOS.list({ prefix: 'v:', cursor });
    for (const { name } of pagina.keys) {
      const datos = await env.DATOS.get(name, 'json');
      const texto = datos && textoDeVencimientos(datos.vencen, hoy);
      if (texto) await avisar(env, name.slice(2), datos.miembros, { title: '⏰ Por vencer', body: texto, tag: 'vence' });
    }
    cursor = pagina.list_complete ? null : pagina.cursor;
  } while (cursor);
}

/** Guarda la copia semanal. Si ya hay una de los últimos 6 días, avisa que no hace falta. */
export async function guardarCopia(env, body, quien) {
  await miembrosDe(env, body.houseId, quien);
  const fechas = await fechasDeCopias(env, body.houseId);
  const hoy = new Date().toISOString().slice(0, 10);
  const reciente = fechas[0] && (Date.parse(hoy) - Date.parse(fechas[0])) / 86400000 < 6;
  if (reciente || !body.copia) return { hace_falta: !reciente };
  if (body.copia.app !== 'alacena') throw new ErrorHttp(400, 'La copia no es válida.');
  const texto = JSON.stringify(body.copia);
  if (texto.length > MAX_COPIA) throw new ErrorHttp(413, 'La copia es demasiado grande.');
  await env.DATOS.put(`c:${body.houseId}:${hoy}`, texto, { expirationTtl: 60 * DIA });
  return { hace_falta: false };
}

const fechasDeCopias = async (env, houseId) =>
  (await env.DATOS.list({ prefix: `c:${houseId}:` })).keys.map(k => k.name.split(':')[2]).sort().reverse();

/** Sin fecha, la lista de copias; con fecha, esa copia. */
export async function leerCopias(env, body, quien) {
  await miembrosDe(env, body.houseId, quien);
  if (!body.fecha) return { fechas: await fechasDeCopias(env, body.houseId) };
  const copia = await env.DATOS.get(`c:${body.houseId}:${corto(body.fecha, 10)}`, 'json');
  if (!copia) throw new ErrorHttp(404, 'Esa copia ya no está.');
  return { copia };
}
