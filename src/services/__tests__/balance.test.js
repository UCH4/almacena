import { describe, it, expect } from 'vitest';
import {
  computePurchaseDelta,
  incrementosDeSaldo,
  calcularSaldosMensuales,
  computeFullBalanceFromPurchases,
  computeNetBalance
} from '../balance';

const makePurchase = (overrides = {}) => ({
  id: 'test-1',
  fecha: '15/06/2026',
  comercio: 'Test',
  quien: 'uid-1',
  total: 1000,
  estado: 'confirmada',
  items: [
    { nombre: 'Item compartido', qty: 2, unit: 'un', precio: 300, consumidores: ['uid-1', 'uid-2'], shared: true },
    { nombre: 'Item exclusivo', qty: 1, unit: 'un', precio: 400, consumidores: ['uid-1'], shared: false }
  ],
  ...overrides
});

const uid1 = 'uid-1';
const uid2 = 'uid-2';
const members = [uid1, uid2];

describe('computePurchaseDelta', () => {
  it('calcula delta para compra confirmada', () => {
    const delta = computePurchaseDelta(makePurchase());
    expect(delta.totalSpent).toBe(1000);
    expect(delta.byMember[uid1].paid).toBe(1000);
    expect(delta.byMember[uid1].shouldPay).toBe(700);
    expect(delta.byMember[uid2].shouldPay).toBe(300);
  });

  it('devuelve null para compra pendiente', () => {
    expect(computePurchaseDelta(makePurchase({ estado: 'pendiente' }))).toBeNull();
  });

  it('un pago mueve la deuda del pagador y el crédito del receptor', () => {
    const delta = computePurchaseDelta({ isSettlement: true, quien: uid1, destinatario: uid2, total: 500, items: [] });
    expect(delta.totalSpent).toBe(0);
    expect(delta.byMember[uid1]).toMatchObject({ paid: 0, settlementsOut: 500 });
    expect(delta.byMember[uid2]).toMatchObject({ settlementsIn: 500 });
  });

  it('deduce el receptor en pagos viejos y omite los ambiguos', () => {
    const viejo = { isSettlement: true, quien: uid1, total: 500, items: [{ nombre: 'Pago de deuda neto (Ana -> Caro)' }] };
    expect(computePurchaseDelta(viejo, members).byMember[uid2].settlementsIn).toBe(500);
    const tres = [...members, 'uid-3'];
    expect(computePurchaseDelta(viejo, tres)).toBeNull();
    expect(computePurchaseDelta(viejo, tres, { 'uid-3': { name: 'Caro' } }).byMember['uid-3'].settlementsIn).toBe(500);
  });

  it('un pago anulado no cuenta', () => {
    expect(computePurchaseDelta({ isSettlement: true, quien: uid1, destinatario: uid2, total: 500, estado: 'anulada' })).toBeNull();
  });

  it('maneja items sin consumidores', () => {
    const delta = computePurchaseDelta(makePurchase({
      items: [{ nombre: 'Test', qty: 1, unit: 'un', precio: 100, consumidores: [], shared: false }]
    }));
    expect(delta.byMember[uid1].shouldPay).toBe(0);
  });

  it('divide compartido entre N consumidores', () => {
    const delta = computePurchaseDelta(makePurchase({
      items: [{ nombre: 'Test', qty: 1, unit: 'un', precio: 300, consumidores: ['uid-1', 'uid-2', 'uid-3'], shared: true }]
    }));
    expect(delta.byMember['uid-1'].shouldPay).toBe(100);
    expect(delta.byMember['uid-2'].shouldPay).toBe(100);
    expect(delta.byMember['uid-3'].shouldPay).toBe(100);
  });
});

const aplicar = (saldos, incrementos) => {
  const copia = structuredClone(saldos);
  incrementos.forEach(({ ruta, valor }) => {
    let nodo = copia;
    ruta.slice(0, -1).forEach(k => { nodo = nodo[k] ||= {}; });
    const campo = ruta[ruta.length - 1];
    nodo[campo] = Math.round(((nodo[campo] || 0) + valor) * 100) / 100;
  });
  return copia;
};

describe('incrementosDeSaldo', () => {
  const original = makePurchase();
  const base = calcularSaldosMensuales([original], members);

  it('confirmar una pendiente impacta igual que cargarla confirmada', () => {
    const inc = incrementosDeSaldo({ ...original, estado: 'pendiente' }, original, members);
    expect(aplicar({}, inc)).toEqual(base);
  });

  it('editar mes, pagador y total equivale a recalcular', () => {
    const editada = { ...original, fecha: '01/07/2026', quien: uid2, total: 700, items: [original.items[1], { ...original.items[1], precio: 300 }] };
    const guardado = aplicar(base, incrementosDeSaldo(original, editada, members));
    expect(computeNetBalance(computeFullBalanceFromPurchases([editada], members), uid1, members).memberBalances[uid1].net).toBe(-700);
    expect(guardado['2026-06'].byMember[uid1]).toMatchObject({ paid: 0, shouldPay: 0 });
    expect(guardado['2026-07']).toMatchObject({ totalSpent: 700, byMember: { [uid2]: { paid: 700 }, [uid1]: { shouldPay: 700 } } });
  });

  it('anular deshace todo, y anular dos veces no hace nada', () => {
    const anulada = { ...original, estado: 'anulada' };
    expect(aplicar(base, incrementosDeSaldo(original, anulada, members))['2026-06'].totalSpent).toBe(0);
    expect(incrementosDeSaldo(anulada, anulada, members)).toEqual([]);
  });

  it('agrupa fechas viejas sin ceros en el mes correcto', () => {
    expect(Object.keys(calcularSaldosMensuales([makePurchase({ fecha: '5/6/2026' })], members))).toEqual(['2026-06']);
  });
});

describe('computeFullBalanceFromPurchases', () => {
  it('calcula totals de multiple compras', () => {
    const purchases = [
      makePurchase({ quien: uid1, total: 1000, items: [
        { nombre: 'A', qty: 1, unit: 'un', precio: 1000, consumidores: [uid1, uid2], shared: true }
      ]}),
      makePurchase({ quien: uid2, total: 500, items: [
        { nombre: 'B', qty: 1, unit: 'un', precio: 500, consumidores: [uid2], shared: false }
      ]})
    ];
    const totals = computeFullBalanceFromPurchases(purchases, members);
    expect(totals[uid1].paid).toBe(1000);
    expect(totals[uid1].shouldPay).toBe(500);
    expect(totals[uid2].paid).toBe(500);
    expect(totals[uid2].shouldPay).toBe(1000);
  });

  it('ignora compras pendientes', () => {
    const purchases = [
      makePurchase({ estado: 'pendiente', quien: uid1, total: 5000 })
    ];
    const totals = computeFullBalanceFromPurchases(purchases, members);
    expect(totals[uid1].paid).toBe(0);
  });
});

describe('computeNetBalance', () => {
  it('calcula quien le debe a quien', () => {
    const totals = {
      [uid1]: { paid: 1000, shouldPay: 700, settlementsIn: 0, settlementsOut: 0 },
      [uid2]: { paid: 500, shouldPay: 800, settlementsIn: 0, settlementsOut: 0 }
    };
    const result = computeNetBalance(totals, uid1, members);
    expect(result.net.fromUser).toBe(uid2);
    expect(result.net.toUser).toBe(uid1);
    expect(result.net.amount).toBe(300);
    expect(result.memberBalances[uid1].net).toBe(300);
    expect(result.memberBalances[uid2].net).toBe(-300);
  });

  it('devuelve amount 0 cuando están al día', () => {
    const totals = {
      [uid1]: { paid: 500, shouldPay: 500, settlementsIn: 0, settlementsOut: 0 },
      [uid2]: { paid: 500, shouldPay: 500, settlementsIn: 0, settlementsOut: 0 }
    };
    const result = computeNetBalance(totals, uid1, members);
    expect(result.net.amount).toBe(0);
  });

  it('maneja 3 miembros', () => {
    const uid3 = 'uid-3';
    const totals = {
      [uid1]: { paid: 900, shouldPay: 500, settlementsIn: 0, settlementsOut: 0 },
      [uid2]: { paid: 300, shouldPay: 500, settlementsIn: 0, settlementsOut: 0 },
      [uid3]: { paid: 300, shouldPay: 500, settlementsIn: 0, settlementsOut: 0 }
    };
    const result = computeNetBalance(totals, uid1, [uid1, uid2, uid3]);
    expect(result.net.fromUser).toBeTruthy();
    expect(result.net.toUser).toBeTruthy();
    expect(result.memberBalances[uid1].net).toBe(400);
  });

  it('saldar los pagos propuestos deja a todos en cero', () => {
    const tres = [uid1, uid2, 'uid-3'];
    const compras = [
      makePurchase({ quien: uid1, total: 900, items: [{ nombre: 'A', qty: 1, precio: 900, consumidores: tres }] }),
      makePurchase({ quien: uid2, total: 300, items: [{ nombre: 'B', qty: 1, precio: 300, consumidores: ['uid-3'] }] })
    ];
    const antes = computeNetBalance(computeFullBalanceFromPurchases(compras, tres), uid1, tres);
    expect(antes.pagos.length).toBeGreaterThan(0);
    const pagos = antes.pagos.map(p => ({ isSettlement: true, estado: 'confirmada', fecha: '20/06/2026', quien: p.fromUser, destinatario: p.toUser, total: p.amount, items: [] }));
    const despues = computeNetBalance(computeFullBalanceFromPurchases([...compras, ...pagos], tres), uid1, tres);
    expect(Object.values(despues.memberBalances).map(m => m.net)).toEqual([0, 0, 0]);
    expect(despues.net.amount).toBe(0);
  });
});
