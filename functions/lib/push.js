import { deBase64Url, aBase64Url, unir } from './base64.js';
import { ErrorHttp } from './errores.js';

// Web Push: cifrado aes128gcm (RFC 8291 y 8188) e identificación VAPID (RFC 8292).

const enc = new TextEncoder();
const CURVA = { name: 'ECDH', namedCurve: 'P-256' };
const HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/;

async function hkdf(salt, ikm, info, largo) {
  const clave = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, clave, largo * 8));
}

/** `par` y `salt` se pasan solo en las pruebas; en uso real son aleatorios. */
export async function cifrarMensaje(texto, { p256dh, auth }, { par, salt } = {}) {
  const claveNavegador = deBase64Url(p256dh);
  const efimera = par || await crypto.subtle.generateKey(CURVA, true, ['deriveBits']);
  const sal = salt || crypto.getRandomValues(new Uint8Array(16));

  const publica = new Uint8Array(await crypto.subtle.exportKey('raw', efimera.publicKey)); // 65 bytes
  const remota = await crypto.subtle.importKey('raw', claveNavegador, CURVA, false, []);
  const secreto = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: remota }, efimera.privateKey, 256));

  const ikm = await hkdf(deBase64Url(auth), secreto, unir(enc.encode('WebPush: info\0'), claveNavegador, publica), 32);
  const cek = await hkdf(sal, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sal, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce }, aes, unir(enc.encode(texto), new Uint8Array([2])) // 2 = último registro
  ));
  const largoRegistro = new Uint8Array([0, 0, 16, 0]); // 4096
  return unir(sal, largoRegistro, new Uint8Array([publica.length]), publica, cifrado);
}

export async function firmarVapid({ publica, privada, asunto }, audiencia, ahora = Date.now() / 1000) {
  const punto = deBase64Url(publica);
  const clave = await crypto.subtle.importKey('jwk', {
    kty: 'EC', crv: 'P-256', d: privada, x: aBase64Url(punto.slice(1, 33)), y: aBase64Url(punto.slice(33, 65))
  }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const parte = (o) => aBase64Url(enc.encode(JSON.stringify(o)));
  const base = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({ aud: audiencia, exp: Math.floor(ahora) + 43200, sub: asunto })}`;
  // Web Crypto ya entrega la firma como R||S, que es lo que pide JWT.
  const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, clave, enc.encode(base));
  return `${base}.${aBase64Url(firma)}`;
}

/** Envía un aviso a un dispositivo y devuelve el estado HTTP del servicio de push. */
export async function mandarA(env, subscription, { title, body: mensaje, url, tag }) {
  if (!subscription?.keys?.p256dh || !subscription.keys.auth || !title) throw new ErrorHttp(400, 'Faltan datos del aviso.');
  let destino;
  try { destino = new URL(subscription.endpoint); } catch { destino = null; }
  if (destino?.protocol !== 'https:' || !HOSTS.test(destino.hostname)) throw new ErrorHttp(400, 'El destino del aviso no es válido.');
  if (!env.VAPID_PRIVATE_KEY || !env.VAPID_PUBLIC_KEY) throw new ErrorHttp(500, 'Falta configurar las claves VAPID en el Worker.');

  const contenido = JSON.stringify({
    title: String(title).slice(0, 100), body: String(mensaje || '').slice(0, 300), url: url || '/', tag: tag || 'alacena'
  });
  const jwt = await firmarVapid(
    { publica: env.VAPID_PUBLIC_KEY, privada: env.VAPID_PRIVATE_KEY, asunto: env.PUSH_SUBJECT }, destino.origin
  );
  const res = await fetch(destino, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: '86400',
      Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`
    },
    body: await cifrarMensaje(contenido, subscription.keys)
  });
  return res.status;
}

export async function enviarPush(env, body) {
  const estado = await mandarA(env, body.subscription, body);
  if (estado >= 300) throw new ErrorHttp(502, `El servicio de avisos respondió ${estado}.`);
  return { success: true };
}
