import { describe, it, expect, vi } from 'vitest';
import { armarPlan, rompeDieta, sugerir, normalizarReceta } from '../recetas';
import { RECETAS } from '../../data/recetas';

vi.mock('../workerClient', () => ({ pedirAlWorker: vi.fn() }));
const { leerPlan } = await import('../gemini');

describe('rompeDieta', () => {
  it.each([
    ['Atún al natural', 'vegetariana'], ['Milanesas de ternera', 'vegetariana'], ['Caldo de pollo', 'vegetariana'],
    ['Fideos con lentejas', 'sin-tacc'], ['Avena arrollada', 'sin-tacc'], ['Pan lactal', 'sin-tacc'], ['Milanesa de soja', 'sin-tacc'], ['Harina de arroz y harina de trigo', 'sin-tacc'],
    ['Queso cremoso', 'sin-lactosa'], ['Leche entera 2L', 'sin-lactosa'], ['Salsa blanca', 'sin-lactosa']
  ])('%s no es %s', (t, d) => expect(rompeDieta(t, [d])).toBe(true));
  it.each([
    ['Hamburguesas de lentejas', 'vegetariana'], ['Caldo de verduras', 'vegetariana'], ['Fideos sin TACC', 'sin-tacc'],
    ['Harina de maíz', 'sin-tacc'], ['Tortilla de papa', 'sin-tacc'], ['Arroz con lentejas', 'sin-tacc'], ['Leche deslactosada', 'sin-lactosa'], ['Leche de coco', 'sin-lactosa']
  ])('%s sí es %s', (t, d) => expect(rompeDieta(t, [d])).toBe(false));
  it('coincide con las aptitudes del recetario propio', () => {
    RECETAS.forEach(r => r.aptas.forEach(d => r.ingredientes.forEach(([n]) => expect(rompeDieta(n, [d]), `${r.id}: ${n} (${d})`).toBe(false))));
  });
});

it('descarta recetas de la IA que no respetan la dieta, aun si se cambia después', () => {
  const ia = normalizarReceta({ nombre: 'Guiso', minutos: 20, porciones: 2, plato: [50, 25, 25], ingredientes: [{ nombre: 'Fideos', cantidad: 200, unidad: 'g' }], pasos: ['Hervir'] }, 0);
  const con = (dietas) => sugerir([], { actividad: 'activa', dietas }, 2, [ia]).length;
  expect([con([]), con(['vegetariana']), con(['sin-tacc'])]).toEqual([1, 1, 0]);
});

describe('leerPlan', () => {
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viérnes', 'sabado', 'Domingo'];
  const semana = (desayuno, dias = DIAS) => dias.map(d => `**${d}** | ${desayuno} | Arroz con lentejas | Tortilla de papa`).join('\n');
  const preferencias = { actividad: 'activa', dietas: ['sin-tacc'], momento: 'normal', dias: 1 };
  const respaldo = armarPlan([], preferencias, 2);
  it('lee los siete días aunque cambien tildes o mayúsculas', () => {
    const plan = leerPlan(`Aquí va:\n${semana('Fruta')}`, ['sin-tacc'], respaldo);
    expect(Object.values(plan)).toEqual(Array(7).fill({ breakfast: 'Fruta', lunch: 'Arroz con lentejas', dinner: 'Tortilla de papa' }));
  });
  it('cambia solo la comida que rompe la dieta', () => {
    const plan = leerPlan(semana('Avena con banana'), ['sin-tacc'], respaldo);
    expect(plan.Lunes).toEqual({ breakfast: respaldo.Lunes.breakfast, lunch: 'Arroz con lentejas', dinner: 'Tortilla de papa' });
    expect(rompeDieta(plan.Lunes.breakfast, ['sin-tacc'])).toBe(false);
  });
  it('completa un día faltante y rechaza una respuesta inútil', () => {
    expect(leerPlan(semana('Fruta', DIAS.slice(1)), [], respaldo).Lunes).toEqual(respaldo.Lunes);
    expect(() => leerPlan('Lunes | a | b | c', [], respaldo)).toThrow(/incompleto/);
  });
});

it('todas las combinaciones de dietas tienen desayuno y comidas en el plan propio', () => {
  [['vegetariana', 'sin-tacc', 'sin-lactosa'], ['sin-tacc', 'sin-lactosa'], ['sin-tacc']].forEach(dietas =>
    ['normal', 'finales', 'apuro', 'vianda'].forEach(momento =>
      expect(JSON.stringify(armarPlan([], { actividad: 'activa', dietas, momento, dias: 1 }, 2)), `${dietas} ${momento}`).not.toContain('undefined')));
});
