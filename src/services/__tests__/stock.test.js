import { describe, it, expect } from 'vitest';
import { planificarStock } from '../stock';
import { guessCategory, buscarEnCatalogo, normalizarNombre } from '../categories';
import { CATALOGO } from '../../data/catalogo';
import { gastoDelMes, avance } from '../gastos';
import { parseImporte, parseCantidad } from '../dinero';
import { claveMes, normalizarFecha, isoAFecha, fechaNumero } from '../fechas';

const compra = (items, estado = 'confirmada', o = {}) => ({
  estado, fecha: '05/12/2026', total: items.reduce((s, i) => s + i[1] * i[2], 0),
  items: items.map(([nombre, qty, precio]) => ({ nombre, qty, precio, unit: 'un', consumidores: ['a'] })), ...o
});
const leche = { id: 1, nombre: 'Leche entera 1L', stock: 2 };

describe('planificarStock', () => {
  it('suma a un producto existente aunque cambien tildes y mayúsculas', () => {
    const [c] = planificarStock([{ id: 9, nombre: 'Café molido', stock: 1 }], null, compra([['CAFE  MOLIDO', 2, 10]]));
    expect(c).toMatchObject({ producto: { id: 9 }, delta: 2 });
  });
  it('junta renglones repetidos y crea un solo producto', () => {
    const cambios = planificarStock([], null, compra([['Pan', 1, 10], ['PAN', 2, 10]]));
    expect(cambios).toHaveLength(1);
    expect(cambios[0].nuevo).toMatchObject({ stock: 3, unit: 'unidades' });
  });
  it('al editar aplica solo la diferencia', () => {
    expect(planificarStock([leche], compra([['Leche entera 1L', 3, 10]]), compra([['Leche entera 1L', 5, 10]])))
      .toEqual([{ producto: leche, delta: 2 }]);
  });
  it('al anular devuelve, sin bajar de cero', () => {
    const antes = compra([['Leche entera 1L', 3, 10]]);
    expect(planificarStock([leche], antes, { ...antes, estado: 'anulada' })[0].delta).toBe(-2);
  });
  it('una compra pendiente no mueve stock y confirmarla sí', () => {
    const p = compra([['Leche entera 1L', 3, 10]], 'pendiente');
    expect(planificarStock([leche], null, p)).toEqual([]);
    expect(planificarStock([leche], p, { ...p, estado: 'confirmada' })[0].delta).toBe(3);
  });
  it('no suma a un producto eliminado', () => {
    expect(planificarStock([{ ...leche, _deleted: true }], null, compra([['Leche entera 1L', 1, 10]]))[0].producto).toBeNull();
  });
});

describe('catálogo y categorías', () => {
  it('tiene al menos 120 productos sin repetidos', () => {
    expect(CATALOGO.length).toBeGreaterThanOrEqual(120);
    expect(new Set(CATALOGO.map(p => normalizarNombre(p.nombre))).size).toBe(CATALOGO.length);
  });
  it.each([
    ['LECHE ENT LS SACHET 1L', 'lácteos'], ['PAN LACTAL BIMBO 550G', 'despensa'], ['BANANA ECUADOR', 'verduras'],
    ['QSO CREMOSO PAZ', 'lácteos'], ['DETERG MAGISTRAL 500ML', 'limpieza'], ['PURE DE TOMATE ARCOR', 'despensa'],
    ['SHAMP SEDAL 340', 'perfumería'], ['COCA COLA 2.25', 'bebidas'], ['MILANESA DE POLLO', 'carnes'],
    ['PAPAS FRITAS LAYS', 'despensa'], ['LIMPIADOR LIMON', 'limpieza'], ['algo rarísimo', 'despensa'],
  ])('%s → %s', (nombre, cat) => expect(guessCategory(nombre)).toBe(cat));
  it('autocompleta sin tildes', () => {
    expect(buscarEnCatalogo('cafe')[0].nombre).toBe('Café molido 250g');
    expect(buscarEnCatalogo('c')).toEqual([]);
  });
});

describe('gastos', () => {
  const ps = [compra([['Leche', 1, 800], ['Lavandina', 1, 200]]), compra([['Leche', 1, 500]], 'pendiente'), compra([['Leche', 1, 900]], 'confirmada', { fecha: '05/12/2025' })];
  it('suma solo lo confirmado del mes', () => {
    expect(gastoDelMes(ps, '2026-12')).toEqual({ total: 1000, porCategoria: { 'lácteos': 800, limpieza: 200 } });
  });
  it('calcula el avance del presupuesto', () => {
    expect(avance(80000, 100000)).toMatchObject({ pct: 80, color: 'orange' });
    expect(avance(120000, 100000)).toMatchObject({ color: 'red', resta: -20000 });
    expect(avance(10, 0)).toBeNull();
  });
});

describe('formatos', () => {
  it.each([['1.234,56', 1234.56], ['1,234.56', 1234.56], ['$ 5.550', 5550], ['1234,5', 1234.5], ['-995,00', -995], ['995,00-', -995], ['1.234.567', 1234567], ['hola', null], ['', null]])(
    'importe %s', (s, n) => expect(parseImporte(s)).toBe(n));
  it('en cantidades la coma es decimal', () => expect(parseCantidad('0,745')).toBe(0.745));
  it('entiende fechas viejas sin ceros', () => {
    expect(claveMes('5/6/2026')).toBe('2026-06');
    expect(normalizarFecha('5/6/2026')).toBe('05/06/2026');
    expect(isoAFecha('2026-06-05')).toBe('05/06/2026');
    expect(fechaNumero('31/12/2025')).toBeLessThan(fechaNumero('1/1/2026'));
    expect(claveMes('basura')).toBeNull();
  });
});
