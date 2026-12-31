import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker from '../../gemini-worker.js';
import { avisarCompra, avisarVencimientos, guardarCopia, leerCopias, sincronizarAvisos, textoDeVencimientos } from '../casa.js';

const mandados = [];
const titulos = [];
let estado = 201;
vi.mock('../push.js', () => ({ enviarPush: vi.fn(), mandarA: vi.fn(async (_e, sub, aviso) => { mandados.push([sub.endpoint, aviso.body]); titulos.push(aviso.title); return estado; }) }));

function kv() {
  const m = new Map();
  return {
    m,
    put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); },
    get: async (k, tipo) => { const v = m.get(k) ?? null; return v && tipo === 'json' ? JSON.parse(v) : v; },
    list: async ({ prefix }) => ({ keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true })
  };
}
const ana = { uid: 'ana', token: 't' };
const beto = { uid: 'beto', token: 't' };
const sub = (n) => ({ endpoint: `https://push/${n}` });
let env, miembros;

beforeEach(() => {
  mandados.length = 0; estado = 201; miembros = ['ana', 'beto'];
  env = { DATOS: kv(), FIREBASE_PROJECT_ID: 'p' };
  vi.stubGlobal('fetch', vi.fn(async () => (miembros
    ? Response.json({ fields: { members: { arrayValue: { values: miembros.map(stringValue => ({ stringValue })) } } } })
    : new Response('', { status: 403 }))));
});
afterEach(() => vi.unstubAllGlobals());

describe('avisos de la casa', () => {
  it('rechaza a quien no es miembro y casas con nombre raro', async () => {
    miembros = null;
    await expect(sincronizarAvisos(env, { houseId: 'h' }, ana)).rejects.toMatchObject({ status: 403 });
    miembros = ['beto'];
    await expect(leerCopias(env, { houseId: 'h' }, ana)).rejects.toMatchObject({ status: 403 });
    await expect(leerCopias(env, { houseId: '../users/x' }, ana)).rejects.toMatchObject({ status: 400 });
    expect(env.DATOS.m.size).toBe(0);
  });
  it('avisa la compra a los demás, no a quien la cargó', async () => {
    await sincronizarAvisos(env, { houseId: 'h', subscription: sub('a') }, ana);
    await sincronizarAvisos(env, { houseId: 'h', subscription: sub('b') }, beto);
    expect(await avisarCompra(env, { houseId: 'h', mensaje: 'Ana cargó $10' }, ana)).toEqual({ enviados: 1 });
    expect(mandados).toEqual([['https://push/b', 'Ana cargó $10']]);
    await avisarCompra(env, { houseId: 'h', mensaje: 'Ana le pagó $5 a Beto', tipo: 'pago' }, ana);
    expect(titulos.slice(-2)).toEqual(['🛒 Compra nueva', '💸 Pago registrado']);
    expect(mandados).toHaveLength(2);
  });
  it('no le avisa a quien se fue de la casa y borra destinos muertos', async () => {
    await sincronizarAvisos(env, { houseId: 'h', subscription: sub('b') }, beto);
    miembros = ['ana'];
    await avisarCompra(env, { houseId: 'h', mensaje: 'x' }, ana);
    expect(mandados).toEqual([]);
    expect(env.DATOS.m.has('s:h:beto')).toBe(false);
    miembros = ['ana', 'beto']; estado = 410;
    await sincronizarAvisos(env, { houseId: 'h', subscription: sub('b') }, beto);
    await avisarCompra(env, { houseId: 'h', mensaje: 'x' }, ana);
    expect(env.DATOS.m.has('s:h:beto')).toBe(false);
  });
  it('avisa lo que vence hoy o mañana, y no molesta si no hay nada', async () => {
    const hoy = new Date(2026, 11, 31, 12);
    await sincronizarAvisos(env, { houseId: 'h', subscription: sub('a'), vencen: [{ nombre: 'Leche', vence: '01/01/2027' }, { nombre: 'Yogur', vence: '31/12/2026' }, { nombre: 'Queso', vence: '10/01/2027' }] }, ana);
    await avisarVencimientos(env, hoy);
    expect(mandados).toEqual([['https://push/a', 'Hoy: Yogur. Mañana: Leche']]);
    await avisarVencimientos(env, new Date(2027, 0, 5, 12));
    expect(mandados).toHaveLength(1);
    expect(textoDeVencimientos([], hoy)).toBe('');
  });
});

it('guarda una copia por semana y la devuelve', async () => {
  const copia = { app: 'alacena', purchases: [1] };
  expect(await guardarCopia(env, { houseId: 'h' }, ana)).toEqual({ hace_falta: true });
  await expect(guardarCopia(env, { houseId: 'h', copia: { app: 'otra' } }, ana)).rejects.toMatchObject({ status: 400 });
  await guardarCopia(env, { houseId: 'h', copia }, ana);
  expect(await guardarCopia(env, { houseId: 'h' }, beto)).toEqual({ hace_falta: false });
  const { fechas } = await leerCopias(env, { houseId: 'h' }, beto);
  expect((await leerCopias(env, { houseId: 'h', fecha: fechas[0] }, beto)).copia).toEqual(copia);
});

it('las rutas nuevas también exigen sesión', async () => {
  for (const r of ['/avisos', '/compra', '/copia', '/copias']) {
    expect((await worker.fetch(new Request(`https://w${r}`, { method: 'POST', body: '{}' }), env)).status).toBe(401);
  }
});
