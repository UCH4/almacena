import { describe, it, expect } from 'vitest';
import { calcularPrecios, cambioDeCanasta, claveDePrecio, porcentaje, precioPara, resolver } from '../precios';

const hoy = new Date(2026, 11, 31, 12);
const compra = (fecha, comercio, items, extra) => ({ estado: 'confirmada', fecha, comercio, items: items.map(([nombre, precio, unit = 'un', qty = 1]) => ({ nombre, precio, unit, qty })), ...extra });

it('reconoce el mismo producto escrito distinto, sin mezclar tamaños ni marcas', () => {
  const k = claveDePrecio;
  expect(k('Leche Entera 1 Lt')).toBe(k('ENTERA LECHE 1000ml'));
  expect(k('Aceite 1,5L')).toBe(k('Aceite 1.5 lts'));
  expect(k('Leche entera 1L')).not.toBe(k('Leche entera 2L'));
  expect(k('Fideos Matarazzo 500g')).not.toBe(k('Fideos Lucchetti 500g'));
  expect(k('Banana', 'g')).toBe(k('banana', 'kg'));
  expect(k('Banana', 'un')).not.toBe(k('Banana', 'kg'));
});

describe('calcularPrecios', () => {
  it('calcula el cambio y lleva los gramos a kilos', () => {
    const [p] = calcularPrecios([compra('01/12/2026', 'Coto', [['Banana', 2, 'g', 500]]), compra('30/12/2026', 'Coto', [['Banana', 2200, 'kg']])], {}, hoy);
    expect(p).toMatchObject({ unidad: 'kg', ultimo: { precio: 2200 }, previo: { precio: 2000 } });
    expect(p.cambio).toBeCloseTo(0.1);
  });
  it('no llama barato a un precio viejo', () => {
    const viejo = calcularPrecios([compra('01/06/2026', 'Día', [['Yerba', 1000]]), compra('30/12/2026', 'Coto', [['Yerba', 3000]])], {}, hoy)[0];
    expect(viejo.ahorro).toBe(0);
    const nuevo = calcularPrecios([compra('20/12/2026', 'Día', [['Yerba', 2400]]), compra('30/12/2026', 'Coto', [['Yerba', 3000]])], {}, hoy)[0];
    expect(nuevo.comercios[0].comercio).toBe('Día');
    expect(nuevo.ahorro).toBeCloseTo(0.2);
  });
  it('ignora pagos, pendientes y anuladas', () => {
    const i = [['Pan', 100]];
    expect(calcularPrecios([compra('30/12/2026', 'x', i, { isSettlement: true }), compra('30/12/2026', 'x', i, { estado: 'pendiente' }), compra('30/12/2026', 'x', i, { estado: 'anulada' })], {}, hoy)).toEqual([]);
  });
  it('une a mano nombres distintos y no se cuelga con uniones circulares', () => {
    const [a, b] = [claveDePrecio('LECHE LS 1L'), claveDePrecio('Leche La Serenísima 1L')];
    const compras = [compra('20/12/2026', 'Coto', [['LECHE LS 1L', 1900]]), compra('30/12/2026', 'Día', [['Leche La Serenísima 1L', 1700]])];
    expect(calcularPrecios(compras, {}, hoy)).toHaveLength(2);
    const unidos = calcularPrecios(compras, { [a]: b }, hoy);
    expect(unidos).toHaveLength(1);
    expect(unidos[0].unidos).toEqual([a]);
    expect(precioPara('leche ls 1 lt', unidos, { [a]: b }).comercios[0].comercio).toBe('Día');
    expect([a, b]).toContain(resolver(a, { [a]: b, [b]: a }));
  });
});

it('la canasta pesa por lo que se gasta y calla con pocos datos', () => {
  const compras = [compra('15/11/2026', 'Coto', [['A', 1000], ['B', 100], ['C', 100]]), compra('28/12/2026', 'Coto', [['A', 1100], ['B', 200], ['C', 100]])];
  expect(cambioDeCanasta(calcularPrecios(compras, {}, hoy), hoy)).toEqual({ cambio: 200 / 1200, productos: 3 });
  expect(cambioDeCanasta(calcularPrecios(compras.map(c => ({ ...c, items: c.items.slice(0, 2) })), {}, hoy), hoy)).toBeNull();
  expect([porcentaje(0.052), porcentaje(-0.2)]).toEqual(['+5,2 %', '-20 %']);
});
