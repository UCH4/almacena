import { describe, it, expect } from 'vitest';
import { mockDb } from '../mockDb';
import { crearBackup, prepararImportacion } from '../../services/backup';
import { computeFullBalanceFromPurchases, computeNetBalance } from '../../services/balance';

const saldos = async () => {
  const { purchases } = await mockDb.leerTodo();
  const { members } = mockDb.casa();
  return computeNetBalance(computeFullBalanceFromPurchases(purchases, members), 'T', members);
};
const stockDe = (nombre) => mockDb.vista('products').find(p => p.nombre === nombre)?.stock;

describe('modo local', () => {
  it('empieza sin compras ficticias', async () => {
    expect(await mockDb.leerTodo()).toEqual({ purchases: [], products: [] });
  });

  it('carga, anula, salda y conserva las cuentas', async () => {
    const ana = await mockDb.agregarMiembro('Ana');
    const compra = {
      fecha: '05/12/2026', comercio: 'Coto', quien: 'T', total: 1000, estado: 'pendiente',
      items: [{ nombre: 'Leche', qty: 2, unit: 'un', precio: 500, consumidores: ['T', ana], shared: true }]
    };
    const id = await mockDb.addPurchase(null, compra);
    expect((await saldos()).net.amount).toBe(0);
    expect(stockDe('Leche')).toBeUndefined();

    await mockDb.updatePurchase(null, id, { estado: 'confirmada' });
    expect((await saldos()).net).toEqual({ fromUser: ana, toUser: 'T', amount: 500 });
    expect(stockDe('Leche')).toBe(2);

    await mockDb.saldarDeudas(null, (await saldos()).net, { de: 'Ana', a: 'Yo' });
    expect((await saldos()).net.amount).toBe(0);

    await mockDb.deletePurchase(null, id);
    expect(stockDe('Leche')).toBe(0);
    await expect(mockDb.deletePurchase(null, id)).rejects.toThrow('ya estaba anulada');
    await expect(mockDb.quitarMiembro(ana)).rejects.toThrow('tiene gastos');
  });

  it('una copia importada dos veces no duplica', async () => {
    const antes = await mockDb.leerTodo();
    const texto = JSON.stringify(crearBackup(mockDb.casa(), antes));
    const datos = prepararImportacion(texto, mockDb.casa(), 'T');
    expect(await mockDb.importar(null, datos)).toEqual({ compras: 0, productos: 0 });
    expect((await mockDb.leerTodo()).purchases).toHaveLength(antes.purchases.length);
  });

  it('traduce miembros por nombre al pasar a otra casa', async () => {
    const texto = JSON.stringify(crearBackup(mockDb.casa(), await mockDb.leerTodo()));
    const destino = { members: ['uid1', 'uid2'], membersInfo: { uid1: { name: 'Joaquín' }, uid2: { name: 'ana' } } };
    const { purchases, sinEquivalente } = prepararImportacion(texto, destino, 'uid1');
    expect(purchases.find(p => p.isSettlement)).toMatchObject({ quien: 'uid2', destinatario: 'uid1' });
    expect(sinEquivalente).toEqual(['Yo']);
  });

  it('rechaza archivos ajenos', () => {
    expect(() => prepararImportacion('{"a":1}', mockDb.casa(), 'T')).toThrow('no es una copia');
    expect(() => prepararImportacion('no json', mockDb.casa(), 'T')).toThrow('no es una copia');
  });

  it('carga el ejemplo solo a pedido y con fechas actuales', async () => {
    const r = await mockDb.cargarEjemplo();
    expect(r.compras).toBe(7);
    expect((await mockDb.cargarEjemplo()).compras).toBe(0);
  });
});
