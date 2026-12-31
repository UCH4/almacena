import { deBase64Url } from './base64.js';
import { ErrorHttp } from './errores.js';

const URL_CLAVES = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cache = { claves: [], vence: 0 };

async function obtenerClave(kid) {
  if (Date.now() > cache.vence || !cache.claves.some(k => k.kid === kid)) {
    const res = await fetch(URL_CLAVES);
    if (!res.ok) throw new ErrorHttp(502, 'No se pudo verificar la sesión. Probá de nuevo.');
    const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
    cache = { claves: (await res.json()).keys, vence: Date.now() + maxAge * 1000 };
  }
  return cache.claves.find(k => k.kid === kid);
}

const parteJson = (s) => JSON.parse(new TextDecoder().decode(deBase64Url(s)));

/** Verifica un ID token de Firebase y devuelve el uid. */
export async function verificarToken(token, projectId, buscarClave = obtenerClave, ahora = Date.now() / 1000) {
  const rechazo = () => new ErrorHttp(401, 'Tu sesión no es válida o venció. Volvé a ingresar.');
  if (!projectId) throw new ErrorHttp(500, 'Falta configurar FIREBASE_PROJECT_ID en el Worker.');

  const partes = String(token || '').split('.');
  if (partes.length !== 3) throw rechazo();
  let cabecera, datos, firma;
  try {
    cabecera = parteJson(partes[0]);
    datos = parteJson(partes[1]);
    firma = deBase64Url(partes[2]);
  } catch {
    throw rechazo();
  }

  const vigente = datos.exp > ahora && datos.iat <= ahora + 60;
  const emisor = `https://securetoken.google.com/${projectId}`;
  if (cabecera.alg !== 'RS256' || datos.aud !== projectId || datos.iss !== emisor || !datos.sub || !vigente) throw rechazo();

  const jwk = await buscarClave(cabecera.kid);
  if (!jwk) throw rechazo();
  const clave = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const valida = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', clave, firma, new TextEncoder().encode(`${partes[0]}.${partes[1]}`));
  if (!valida) throw rechazo();
  return datos.sub;
}

export async function exigirUsuario(request, env) {
  const token = /^Bearer (.+)$/.exec(request.headers.get('Authorization') || '')?.[1];
  const uid = await verificarToken(token, env.FIREBASE_PROJECT_ID);
  if (env.LIMITE) {
    const { success } = await env.LIMITE.limit({ key: uid });
    if (!success) throw new ErrorHttp(429, 'Hiciste muchos pedidos seguidos. Esperá un minuto.');
  }
  return { uid, token };
}
