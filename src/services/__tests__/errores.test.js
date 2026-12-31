import { describe, it, expect, vi, beforeEach } from 'vitest';

const pedir = vi.fn(() => Promise.resolve());
let conCuenta = true;
vi.mock('../workerClient', () => ({ iaDisponible: () => conCuenta, pedirAlWorker: (...a) => pedir(...a) }));

describe('reporte de errores', () => {
  let m;
  beforeEach(async () => { vi.resetModules(); pedir.mockClear(); conCuenta = true; vi.stubGlobal('navigator', { onLine: true }); m = await import('../errores'); });

  it('no deja salir datos de compras ni personas', () => {
    const t = m.anonimizar('No existe "Leche entera" de ana@mail.com por $1.850,00 el 28/12/2026');
    expect(t).toBe('No existe "…" de … por $# el #');
    expect(m.lugares('Error: Leche $500\n    at guardar (https://x.app/assets/a.js:1:20)')).toEqual(['at guardar (/assets/a.js:1:20)']);
  });
  it('no repite el mismo error y corta a los cinco', () => {
    m.reportarError('a', new Error('uno')); m.reportarError('a', new Error('uno'));
    expect(pedir).toHaveBeenCalledTimes(1);
    ['b', 'c', 'd', 'e', 'f', 'g'].forEach(o => m.reportarError(o, new Error('x')));
    expect(pedir).toHaveBeenCalledTimes(5);
  });
  it('sin cuenta no envía nada', () => { conCuenta = false; m.reportarError('a', new Error('x')); expect(pedir).not.toHaveBeenCalled(); });
});
