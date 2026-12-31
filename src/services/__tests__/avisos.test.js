import { it, expect, vi, beforeEach, afterEach } from 'vitest';

const pedir = vi.fn(async () => ({ hace_falta: true }));
vi.mock('../workerClient', () => ({ iaDisponible: () => true, pedirAlWorker: (...a) => pedir(...a) }));
const m = await import('../avisos');
const f = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`; };

beforeEach(() => {
  const d = new Map();
  vi.stubGlobal('localStorage', { getItem: k => d.get(k) ?? null, setItem: (k, v) => d.set(k, v), removeItem: k => d.delete(k) });
  vi.stubGlobal('navigator', { onLine: true });
  vi.useFakeTimers();
  pedir.mockClear();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('elige solo lo que hay y vence pronto', () => {
  const p = [{ nombre: 'B', stock: 1, vence: f(9) }, { nombre: 'A', stock: 1, vence: f(1) }, { nombre: 'Vencido', stock: 1, vence: f(-2) }, { nombre: 'Agotado', stock: 0, vence: f(1) }, { nombre: 'Lejos', stock: 1, vence: f(90) }, { nombre: 'Sin fecha', stock: 1 }];
  expect(m.proximosAVencer(p).map(x => x.nombre)).toEqual(['A', 'B']);
});
it('no repite un envío igual', async () => {
  const p = [{ nombre: 'A', stock: 1, vence: f(1) }];
  await m.sincronizarAvisos('h', p, null); await m.sincronizarAvisos('h', p, null);
  expect(pedir).toHaveBeenCalledTimes(1);
  await m.sincronizarAvisos('h', p, { endpoint: 'x' });
  expect(pedir).toHaveBeenCalledTimes(2);
});
it('junta las compras seguidas en un aviso y no avisa si vive solo', () => {
  const casa = { id: 'h', members: ['a', 'b'] };
  const c = (total) => ({ total, comercio: 'Coto', estado: 'confirmada' });
  m.avisarCompra(casa, 'Ana', c(1000)); m.avisarCompra(casa, 'Ana', c(500)); m.avisarCompra(casa, 'Ana', { ...c(9), estado: 'pendiente' });
  vi.advanceTimersByTime(9000);
  expect(pedir.mock.calls).toEqual([['/compra', { houseId: 'h', mensaje: 'Ana cargó 2 compras por $1.500', tipo: 'compra' }, { ms: 10000, keepalive: true }]]);
  m.avisarCompra({ id: 'h', members: ['a'] }, 'Ana', c(1)); vi.advanceTimersByTime(9000);
  expect(pedir).toHaveBeenCalledTimes(1);
});
it('no sube una copia armada con datos incompletos', async () => {
  const casa = { id: 'h', name: 'x', members: ['a'], membersInfo: {} };
  await m.copiaSemanal(casa, async () => ({ purchases: [], products: [], parcial: true }));
  expect(pedir).toHaveBeenCalledTimes(1);
  await m.copiaSemanal(casa, async () => ({ purchases: [], products: [] }));
  expect(pedir.mock.calls.at(-1)[1].copia.app).toBe('alacena');
});
it('avisa cuando alguien salda, en el momento', () => {
  m.avisarPago({ id: 'h', members: ['a', 'b'] }, 'Beto', 'Ana', 7000);
  expect(pedir.mock.calls[0].slice(0, 2)).toEqual(['/compra', { houseId: 'h', mensaje: 'Beto le pagó $7.000 a Ana', tipo: 'pago' }]);
  m.avisarPago({ id: 'h', members: ['a'] }, 'Beto', 'Ana', 1);
  expect(pedir).toHaveBeenCalledTimes(1);
});
