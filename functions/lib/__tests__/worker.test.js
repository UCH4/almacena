import { describe, it, expect, beforeAll } from 'vitest';
import { cifrarMensaje, firmarVapid, enviarPush } from '../push.js';
import { verificarToken } from '../auth.js';
import { leerTicket, extraerJson } from '../ticket.js';
import { leerVencimientos } from '../vencimiento.js';
import { aBase64Url, deBase64Url } from '../base64.js';
import worker from '../../gemini-worker.js';

const enc = new TextEncoder();
const jsonB64 = (o) => aBase64Url(enc.encode(JSON.stringify(o)));

describe('push', () => {
  it('cifra igual que el ejemplo oficial del RFC 8291', async () => {
    const publica = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
    const p = deBase64Url(publica);
    const jwk = { kty: 'EC', crv: 'P-256', x: aBase64Url(p.slice(1, 33)), y: aBase64Url(p.slice(33)) };
    const curva = { name: 'ECDH', namedCurve: 'P-256' };
    const par = {
      publicKey: await crypto.subtle.importKey('jwk', jwk, curva, true, []),
      privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, curva, true, ['deriveBits'])
    };
    const r = await cifrarMensaje('When I grow up, I want to be a watermelon', {
      p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      auth: 'BTBZMqHH6r4Tts7J_aSIgg'
    }, { par, salt: deBase64Url('DGv6ra1nlYgDCS1FRnbzlw') });
    expect(aBase64Url(r)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });

  it('firma VAPID verificable', async () => {
    const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const publica = aBase64Url(await crypto.subtle.exportKey('raw', par.publicKey));
    const { d } = await crypto.subtle.exportKey('jwk', par.privateKey);
    const jwt = await firmarVapid({ publica, privada: d, asunto: 'mailto:a@b.c' }, 'https://fcm.googleapis.com');
    const [h, p, f] = jwt.split('.');
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, par.publicKey, deBase64Url(f), enc.encode(`${h}.${p}`))).toBe(true);
  });

  it('rechaza destinos que no son servicios de push', async () => {
    const subscription = { endpoint: 'https://interno.ejemplo/fcm.googleapis.com', keys: { p256dh: 'a', auth: 'b' } };
    await expect(enviarPush({}, { subscription, title: 'x' })).rejects.toMatchObject({ status: 400 });
  });
});

describe('identidad', () => {
  let par, jwk;
  const ahora = 1_800_000_000;
  const datos = { aud: 'proy', iss: 'https://securetoken.google.com/proy', sub: 'uid-1', iat: ahora - 10, exp: ahora + 3600 };
  beforeAll(async () => {
    par = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    jwk = await crypto.subtle.exportKey('jwk', par.publicKey);
  });
  const token = async (d, cabecera = { alg: 'RS256', kid: 'k' }) => {
    const base = `${jsonB64(cabecera)}.${jsonB64(d)}`;
    return `${base}.${aBase64Url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', par.privateKey, enc.encode(base)))}`;
  };
  const verificar = (t) => verificarToken(t, 'proy', async (kid) => (kid === 'k' ? jwk : undefined), ahora);

  it('acepta un token válido', async () => expect(await verificar(await token(datos))).toBe('uid-1'));
  it.each([
    ['vencido', { exp: ahora - 1 }], ['de otro proyecto', { aud: 'otro' }], ['de otro emisor', { iss: 'https://malo' }], ['sin usuario', { sub: '' }]
  ])('rechaza uno %s', async (_, cambio) => {
    await expect(verificar(await token({ ...datos, ...cambio }))).rejects.toMatchObject({ status: 401 });
  });
  it('rechaza firma alterada, algoritmo none y basura', async () => {
    const [h, , f] = (await token(datos)).split('.');
    await expect(verificar(`${h}.${jsonB64({ ...datos, sub: 'otro' })}.${f}`)).rejects.toMatchObject({ status: 401 });
    await expect(verificar(await token(datos, { alg: 'none', kid: 'k' }))).rejects.toMatchObject({ status: 401 });
    await expect(verificar('basura')).rejects.toMatchObject({ status: 401 });
  });
  it('el Worker rechaza pedidos sin sesión en todas las rutas', async () => {
    for (const ruta of ['/', '/ticket', '/vencimientos', '/push', '/error']) {
      const r = await worker.fetch(new Request(`https://w${ruta}`, { method: 'POST', body: '{}' }), { FIREBASE_PROJECT_ID: 'proy' });
      expect(r.status).toBe(401);
    }
  });
});

describe('lectura de tickets', () => {
  const imagen = 'data:image/jpeg;base64,AAAA';
  const bien = JSON.stringify({ comercio: 'Coto', fecha: '28/12/2026', items: [{ nombre: 'Pan', cantidad: '2', importe: '4.000,00' }], total: '4.000,00' });
  const mal = JSON.stringify({ comercio: 'Coto', items: [{ nombre: 'Pan', importe: '4.000,00' }], total: '9.000,00' });
  const ia = (...respuestas) => {
    const usados = [];
    return { usados, AI: { run: async (m) => { usados.push(m); const r = respuestas.shift(); if (r instanceof Error) throw r; return { choices: [{ message: { content: r } }] }; } } };
  };

  it('se queda con el primer modelo si cierra', async () => {
    const env = ia('```json\n' + bien + '\n```');
    const r = await leerTicket(env, { imagen });
    expect(r.ticket).toMatchObject({ total: 4000, items: [{ nombre: 'Pan', qty: 2, importe: 4000 }] });
    expect(env.usados).toHaveLength(1);
  });
  it('si no cierra devuelve la lectura para que el dispositivo la contraste', async () => {
    const env = ia(mal, bien);
    expect((await leerTicket(env, { imagen })).ticket.total).toBe(9000);
    expect(env.usados).toHaveLength(1);
  });
  it('prueba con otro modelo si falla o devuelve algo ilegible', async () => {
    for (const primero of [new Error('caído'), 'no puedo']) {
      const env = ia(primero, bien);
      expect((await leerTicket(env, { imagen })).ticket.total).toBe(4000);
      expect(env.usados).toHaveLength(2);
    }
  });
  it('avisa si ningún modelo responde y valida la entrada', async () => {
    await expect(leerTicket(ia(new Error('x'), new Error('x')), { imagen })).rejects.toMatchObject({ status: 502 });
    await expect(leerTicket({}, { imagen: 'data:image/svg+xml;base64,AA' })).rejects.toMatchObject({ status: 400 });
    await expect(leerTicket({}, {})).rejects.toMatchObject({ status: 400 });
    await expect(leerTicket({}, { texto: 'a'.repeat(20001) })).rejects.toMatchObject({ status: 413 });
  });
  it('lee vencimientos tal como están impresos', async () => {
    const env = ia('{"productos":[{"nombre":"Leche","fecha":"VTO 12/03/27"},{}]}');
    expect((await leerVencimientos(env, { imagen })).productos).toEqual([{ nombre: 'Leche', fecha: 'VTO 12/03/27' }, { nombre: '', fecha: '' }]);
    await expect(leerVencimientos(ia('nada'), { imagen })).rejects.toMatchObject({ status: 502 });
    await expect(leerVencimientos({}, {})).rejects.toMatchObject({ status: 400 });
  });
  it('extrae JSON rodeado de texto', () => {
    expect(extraerJson('Claro: {"a":1} listo')).toEqual({ a: 1 });
    expect(extraerJson('nada')).toBeNull();
  });
});
