import { describe, it, expect } from 'vitest';
import { RECETAS, RENDIMIENTO } from '../../data/recetas';
import { sugerir, buscarEnStock, cantidadADescontar, normalizarReceta, armarPlan, armarTanda, productosUsados, consejoDePlato, ACTIVIDADES } from '../recetas';

const prod = (nombre, cat = 'despensa', unit = 'unidades', stock = 1) => ({ id: nombre, nombre, cat, unit, stock });
const pref = (actividad = 'tranquila', dietas = []) => ({ actividad, dietas });

describe('recetario', () => {
  it('está completo y los platos suman 100', () => {
    RECETAS.forEach(r => {
      expect(normalizarReceta(r), r.id).not.toBeNull();
      expect(r.plato.reduce((a, b) => a + b), r.id).toBe(100);
    });
    Object.values(ACTIVIDADES).forEach(a => expect(a.plato.reduce((x, y) => x + y)).toBe(100));
  });
  it('las etiquetas de dieta no contradicen los ingredientes', () => {
    const prohibidos = {
      vegetariana: /carne|pollo|milanesa|at[uú]n|merluza/i,
      'sin-tacc': /fideos|pan\b|avena|tapa|milanesa|harina/i,
      'sin-lactosa': /leche|queso|yogur|manteca|crema/i
    };
    RECETAS.forEach(r => r.aptas.forEach(d =>
      r.ingredientes.forEach(([n]) => expect(prohibidos[d].test(n), `${r.id} ${d} ${n}`).toBe(false))));
  });
});

describe('sugerencias', () => {
  it('pone primero lo que se puede cocinar', () => {
    const stock = ['Lentejas 500g', 'Zanahoria', 'Cebolla', 'Morrón rojo', 'Papa negra', 'Tomate perita', 'Aceite girasol 1.5L'].map(n => prod(n));
    const [primera] = sugerir(stock, pref(), 2);
    expect(primera.id).toBe('lentejas');
    expect(primera.faltan).toEqual([]);
  });
  it('respeta la dieta y deja opciones en todas las combinaciones', () => {
    const r = sugerir([], pref('activa', ['vegetariana', 'sin-tacc', 'sin-lactosa']), 2);
    expect(r.filter(x => x.momento !== 'desayuno').length).toBeGreaterThan(3);
    expect(r.some(x => x.momento === 'desayuno')).toBe(true);
    expect(r.every(x => x.aptas.length === 3)).toBe(true);
  });
  it('con más actividad aumentan solo los hidratos, y escala por personas', () => {
    const cant = (act, personas, n) => sugerir([], pref(act), personas).find(r => r.id === 'arroz-pollo').ingredientes.find(i => i.nombre === n).cantidad;
    expect(cant('tranquila', 2, 'Arroz')).toBe(160);
    expect(cant('intensa', 2, 'Arroz')).toBe(240);
    expect(cant('intensa', 2, 'Pollo')).toBe(300);
    expect(cant('tranquila', 4, 'Arroz')).toBe(320);
  });
  it('aconseja según lo que falta en el plato', () => {
    expect(consejoDePlato([20, 30, 50], 'tranquila')).toMatch(/ensalada/);
    expect(consejoDePlato([60, 35, 5], 'intensa')).toMatch(/arroz/);
    expect(consejoDePlato([50, 25, 25], 'tranquila')).toMatch(/equilibrado/);
  });
});

describe('ingredientes y stock', () => {
  it('no confunde productos parecidos', () => {
    expect(buscarEnStock('Leche', [prod('Dulce de leche 400g', 'lácteos')])).toBeNull();
    expect(buscarEnStock('Tomate', [prod('Tomates redondos', 'verduras')])?.nombre).toBe('Tomates redondos');
    expect(buscarEnStock('Queso', [prod('Queso rallado', 'lácteos')])).toBeNull();
    expect(buscarEnStock('Queso rallado', [prod('Queso cremoso', 'lácteos')])).toBeNull();
    expect(buscarEnStock('Banana', [prod('Shampoo banana', 'perfumería')])).toBeNull();
  });
  it('descuenta en la unidad del producto, y nada si no se puede saber', () => {
    expect(cantidadADescontar({ cantidad: 200, unidad: 'g' }, prod('Fideos 500g', 'despensa', 'unidades', 3))).toBe(0.4);
    expect(cantidadADescontar({ cantidad: 300, unidad: 'g' }, prod('Pollo', 'carnes', 'kg', 1))).toBe(0.3);
    expect(cantidadADescontar({ cantidad: 2, unidad: 'un' }, prod('Huevo', 'despensa', 'unidades', 1))).toBe(1);
    expect(cantidadADescontar({ cantidad: 200, unidad: 'g' }, prod('Arroz'))).toBeNull();
  });
});

it('normaliza recetas de la IA, también con el formato viejo', () => {
  const r = normalizarReceta({ nombre: 'X', tiempo: '25 min', ingredientes: ['Arroz'], pasos: ['Hervir'], plato: [1, 1, 2] });
  expect(r).toMatchObject({ minutos: 25, plato: [25, 25, 50], ia: true });
  expect(normalizarReceta({ nombre: 'X' })).toBeNull();
});

it('arma siete días sin repetir plato en el mismo día', () => {
  const plan = armarPlan([], pref('activa', ['sin-tacc']), 2);
  expect(Object.keys(plan)).toHaveLength(7);
  Object.values(plan).forEach(d => expect(d.lunch).not.toBe(d.dinner));
});

describe('momentos y rendimiento', () => {
  const finales = { actividad: 'tranquila', dietas: [], momento: 'finales', dias: 2 };
  it('toda receta declara su rendimiento, con un tope prudente de 3 días', () => {
    RECETAS.forEach(r => expect(RENDIMIENTO[r.id]?.[1], r.id).toBeLessThanOrEqual(3));
  });
  it('en finales solo propone cocinar poco y que dure 2 días, con cantidades para los dos', () => {
    const comidas = sugerir([], finales, 1).filter(r => r.momento !== 'desayuno');
    expect(comidas.length).toBeGreaterThan(4);
    comidas.forEach(r => { expect(r.activos).toBeLessThanOrEqual(20); expect(r.dura).toBeGreaterThanOrEqual(2); expect(r.rinde).toBe(2); });
    const tanda = armarTanda(comidas, 2);
    expect(tanda.porciones).toBe(4);
    expect(tanda.activos).toBeLessThanOrEqual(40);
  });
  it('nunca alarga una receta más de lo que se conserva', () => {
    sugerir([], { actividad: 'activa', dietas: [], dias: 3 }, 2).forEach(r => expect(r.dias).toBeLessThanOrEqual(r.dura));
  });
  it('el plan repite la comida durante la tanda', () => {
    const plan = armarPlan([], finales, 1);
    expect(plan.Lunes.lunch).toBe(plan.Martes.lunch);
    expect(plan.Lunes.lunch).not.toBe(plan.Miércoles.lunch);
  });
  it('prioriza lo que está por vencer y no usa lo vencido', () => {
    const fecha = (d) => { const f = new Date(); f.setDate(f.getDate() + d); return `${f.getDate()}/${f.getMonth() + 1}/${f.getFullYear()}`; };
    const [primera] = sugerir([{ ...prod('Merluza', 'carnes', 'kg', 1), vence: fecha(1) }], pref(), 2);
    expect(primera).toMatchObject({ id: 'merluza', aprovecha: ['Merluza'] });
    expect(buscarEnStock('Merluza', [{ ...prod('Merluza', 'carnes'), vence: fecha(-1) }])).toBeNull();
  });
});

describe('qué necesito y qué usé', () => {
  const receta = normalizarReceta({ nombre: 'Prueba', porciones: 2, plato: [50, 25, 25], pasos: ['x'], ingredientes: [{ nombre: 'Arroz', cantidad: 200, unidad: 'g' }, { nombre: 'Tomate', cantidad: 200, unidad: 'g' }, { nombre: 'Tomate', cantidad: 100, unidad: 'g' }] }, 0);
  const stock = [{ ...prod('Arroz', 'despensa', 'kg', 0.3), id: 'a' }, { ...prod('Tomate', 'verduras', 'kg', 1), id: 't' }];
  const para = (personas) => sugerir(stock, pref(), personas, [receta])[0];
  it('avisa cuando hay pero no alcanza para esa cantidad de gente', () => {
    expect(para(2).noAlcanzan).toEqual([]);
    expect(para(4)).toMatchObject({ faltan: [], noAlcanzan: ['Arroz'] });
  });
  it('junta el mismo producto y nunca descuenta más de lo que hay', () => {
    expect(productosUsados(para(2))).toMatchObject([{ id: 'a', amount: 0.2 }, { id: 't', amount: 0.3 }]);
    expect(productosUsados(para(4))[0].amount).toBe(0.3);
  });
});

it('estima en kilos lo que la receta pide por unidad', () => {
  expect(cantidadADescontar({ nombre: 'Bananas', cantidad: 6, unidad: 'un' }, prod('Banana', 'verduras', 'kg', 1.5))).toBe(0.72);
  expect(cantidadADescontar({ nombre: 'Kiwi', cantidad: 2, unidad: 'un' }, prod('Kiwi', 'verduras', 'kg', 1))).toBeNull();
});
