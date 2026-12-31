import { describe, it, expect } from 'vitest';
import { detectarVencimiento, diasParaVencer, textoVencimiento, emparejar, lugarDe } from '../vencimientos';

const hoy = new Date(2026, 11, 31, 22);
const leer = (t) => detectarVencimiento(t, hoy);

describe('detectarVencimiento', () => {
  it.each([
    ['VTO 12/03/27', '12/03/2027'],
    ['Vence: 5-1-2027 L 4432', '05/01/2027'],
    ['ELAB 10/11/26 VTO 10/02/27', '10/02/2027'],
    ['VTO 10/02/27 ELAB 10/11/26', '10/02/2027'],
    ['12 MAR 2027', '12/03/2027'],
    ['CONSUMIR ANTES DE 07ENE27 14:32', '07/01/2027'],
    ['Venc. FEB 2028', '29/02/2028'],
    ['V: 08/2027', '31/08/2027'],
    ['10.11.26  15.04.27', '15/04/2027'],
    ['EXP 03 AUG 27', '03/08/2027']
  ])('%s → %s', (texto, fecha) => expect(leer(texto)).toBe(fecha));
  it('no inventa: sin fecha, imposible o fuera de rango', () => {
    ['LOTE 88213', 'VTO 45/13/27', 'VTO 12/03/1998', ''].forEach(t => expect(leer(t)).toBe(''));
  });
});

it('cuenta días sin depender de la hora', () => {
  expect(diasParaVencer({ vence: '31/12/2026' }, hoy)).toBe(0);
  expect(diasParaVencer({ vence: '01/01/2027' }, hoy)).toBe(1);
  expect(diasParaVencer({}, hoy)).toBeNull();
  expect(textoVencimiento({ vence: '30/12/2026' }, hoy)).toBe('Vencido');
});

it('empareja con el stock solo si se parece', () => {
  const stock = [{ nombre: 'Leche entera 1L' }, { nombre: 'Yogur firme vainilla' }];
  expect(emparejar('LECHE ENTERA La Serenísima', stock)).toBe(stock[0]);
  expect(emparejar('Arroz largo fino', stock)).toBeNull();
});

it('ubica cada producto y respeta lo elegido a mano', () => {
  expect(lugarDe({ nombre: 'Helado de crema', cat: 'despensa' })).toBe('freezer');
  expect(lugarDe({ nombre: 'Pollo', cat: 'carnes' })).toBe('heladera');
  expect(lugarDe({ nombre: 'Pollo', cat: 'carnes', lugar: 'freezer' })).toBe('freezer');
  expect(lugarDe({ nombre: 'Arroz', cat: 'despensa' })).toBe('alacena');
});
