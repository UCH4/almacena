import { describe, it, expect } from 'vitest';
import { normalizarBorrador, evaluarBorrador, armarCompra, buscarDuplicado, elegirMejor } from '../verificar';
import { leerQrFiscal } from '../qrFiscal';

const HOY = new Date(2026, 11, 31);
const borrador = (o = {}) => normalizarBorrador({
  comercio: 'Coto', fecha: '28/12/2026', numero: '0214-00093817',
  items: [{ nombre: 'Leche', cantidad: 3, unidad: 'un', importe: '6.000,00' }, { nombre: 'Pan', cantidad: 1, importe: '4.000,00' }],
  descuentos: [], total: '10.000,00', ...o
});
const armar = (b) => armarCompra(b, { quien: 'a', miembros: ['a', 'b'], origen: 'foto', hoy: HOY });

describe('evaluarBorrador', () => {
  it('acepta un ticket que cierra', () => {
    expect(evaluarBorrador(borrador(), HOY)).toMatchObject({ ok: true, motivos: [] });
  });
  it('rechaza uno que no cierra y explica por qué', () => {
    const e = evaluarBorrador(borrador({ total: '12.000,00' }), HOY);
    expect(e.ok).toBe(false);
    expect(e.motivos[0]).toContain('$10.000');
  });
  it('acepta descuentos informados que ya estaban aplicados', () => {
    expect(evaluarBorrador(borrador({ descuentos: [{ nombre: 'Promo', importe: 500 }] }), HOY).ok).toBe(true);
  });
  it('desconfía si la IA leyó los miles como decimales, aunque cierre', () => {
    const b = borrador({ items: [{ nombre: 'Leche', importe: 20 }], total: 20 });
    expect(evaluarBorrador(b, HOY).ok).toBe(false);
  });
  it.each([['', 'fecha'], ['15/01/2027', 'futura'], ['01/01/2025', 'más de un año']])('fecha %s → pendiente', (fecha, motivo) => {
    expect(evaluarBorrador(borrador({ fecha }), HOY).motivos.join()).toContain(motivo);
  });
});

describe('normalizarBorrador', () => {
  it('tolera basura de la IA', () => {
    expect(normalizarBorrador(null)).toMatchObject({ items: [], total: null });
    expect(normalizarBorrador({ items: 'x', total: {}, comercio: ['a'] })).toMatchObject({ items: [], total: null, comercio: '' });
  });
  it('pasa los ítems negativos a descuentos', () => {
    const b = borrador({ items: [{ nombre: 'Pan', importe: 100 }, { nombre: 'Promo', importe: '-20,00' }] });
    expect(b.items).toHaveLength(1);
    expect(b.descuentos).toEqual([{ nombre: 'Promo', importe: 20 }]);
  });
});

describe('armarCompra', () => {
  it('reparte el descuento para que los ítems sumen lo pagado', () => {
    const c = armar(borrador({ descuentos: [{ nombre: 'Dto', importe: 1000 }], total: 9000 }));
    expect(c.estado).toBe('confirmada');
    expect(c.items.reduce((s, i) => s + i.precio * i.qty, 0)).toBeCloseTo(9000, 1);
    expect(c.items[0]).toMatchObject({ qty: 3, precio: 1800, cat: 'lácteos' });
  });
  it('deja pendiente el total sin detalle', () => {
    const c = armar(borrador({ items: [] }));
    expect(c.estado).toBe('pendiente');
    expect(c.items).toHaveLength(1);
    expect(c.items[0]).toMatchObject({ nombre: 'Compra sin detalle', precio: 10000 });
  });
});

describe('buscarDuplicado', () => {
  it('reconoce el mismo comprobante leído dos veces', () => {
    const c = armar(borrador());
    expect(buscarDuplicado(c, [{ ...c, id: 1 }])?.id).toBe(1);
  });
  it('reconoce una carga manual previa', () => {
    const c = armar(borrador());
    expect(buscarDuplicado(c, [{ id: 2, fecha: c.fecha, comercio: 'COTO', total: 10000, estado: 'confirmada' }])?.id).toBe(2);
  });
  it('no confunde dos comprobantes distintos ni compras anuladas', () => {
    const c = armar(borrador());
    const otro = armar(borrador({ numero: '0214-00093999' }));
    expect(buscarDuplicado(c, [{ ...otro, id: 3 }, { ...c, id: 4, estado: 'anulada' }])).toBeNull();
  });
});

it('elegirMejor prefiere la lectura que cierra', () => {
  const malo = borrador({ total: '99.000,00' });
  expect(elegirMejor(malo, borrador()).total).toBe(10000);
});

describe('leerQrFiscal', () => {
  const qr = (d) => `https://www.afip.gob.ar/fe/qr/?p=${btoa(JSON.stringify(d))}`;
  it('lee fecha, número y total', () => {
    expect(leerQrFiscal(qr({ fecha: '2026-12-28', ptoVta: 214, nroCmp: 93817, importe: 20000, moneda: 'PES', ctz: 1 })))
      .toEqual({ fecha: '28/12/2026', numero: '00214-00093817', total: 20000 });
  });
  it('ignora otros QR', () => {
    expect(leerQrFiscal('https://ejemplo.com/?p=e30=')).toBeNull();
    expect(leerQrFiscal('hola')).toBeNull();
  });
});

it('no da por bueno un ticket cuya diferencia es chica en porcentaje pero real', () => {
  const b = normalizarBorrador({ comercio: 'Coto', fecha: '01/12/2026', items: [{ nombre: 'Pan', importe: '19.900,00' }], total: '20.000,00' });
  expect(evaluarBorrador(b).cierra).toBe(false);
});
