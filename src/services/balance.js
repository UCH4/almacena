import { claveMes, claveMesActual } from './fechas';

const vacio = () => ({ paid: 0, shouldPay: 0, settlementsOut: 0, settlementsIn: 0 });
const CAMPOS = Object.keys(vacio());

function computeItemSplit(item) {
  const cost = item.precio * item.qty;
  const active = (item.consumidores || []).filter(Boolean);
  const byConsumer = {};
  active.forEach(c => { byConsumer[c] = (byConsumer[c] || 0) + cost / active.length; });
  return byConsumer;
}

/**
 * Receptor de un pago. Los pagos nuevos lo guardan; en los viejos se deduce si la casa tiene
 * dos miembros o si el nombre figura en el detalle ("Pago de deuda neto (Ana -> Beto)").
 */
function receptorDePago(purchase, members, membersInfo) {
  if (purchase.destinatario) return purchase.destinatario;
  const otros = members.filter(uid => uid !== purchase.quien);
  if (otros.length === 1) return otros[0];
  const nombre = / -> (.+)\)$/.exec(purchase.items?.[0]?.nombre || '')?.[1];
  const coinciden = nombre ? otros.filter(uid => membersInfo[uid]?.name === nombre) : [];
  return coinciden.length === 1 ? coinciden[0] : null;
}

/** Efecto de una compra o pago sobre los saldos, o null si no tiene (pendiente, anulada). */
export function computePurchaseDelta(purchase, members = [], membersInfo = {}) {
  if (!purchase || purchase.estado === 'anulada') return null;

  if (purchase.isSettlement) {
    const receptor = receptorDePago(purchase, members, membersInfo);
    if (!receptor) return null;
    const total = purchase.total || 0;
    return {
      totalSpent: 0,
      byMember: {
        [purchase.quien]: { ...vacio(), settlementsOut: total },
        [receptor]: { ...vacio(), settlementsIn: total }
      }
    };
  }

  if (purchase.estado !== 'confirmada') return null;

  const byMember = { [purchase.quien]: { ...vacio(), paid: purchase.total || 0 } };
  (purchase.items || []).forEach(item => {
    Object.entries(computeItemSplit(item)).forEach(([uid, amount]) => {
      byMember[uid] ||= vacio();
      byMember[uid].shouldPay += amount;
    });
  });
  return { totalSpent: purchase.total || 0, byMember };
}

/**
 * Incrementos que llevan los saldos guardados del estado `antes` al estado `despues` de una compra.
 * Cada uno es { ruta: ['AAAA-MM', ...], valor }. `antes` o `despues` pueden ser null.
 */
export function incrementosDeSaldo(antes, despues, members, membersInfo) {
  const acumulado = new Map();
  const sumar = (ruta, valor) => {
    const clave = JSON.stringify(ruta);
    acumulado.set(clave, (acumulado.get(clave) || 0) + valor);
  };
  [[antes, -1], [despues, 1]].forEach(([p, signo]) => {
    const delta = computePurchaseDelta(p, members, membersInfo);
    if (!delta) return;
    const mes = claveMes(p.fecha) || claveMesActual();
    sumar([mes, 'totalSpent'], signo * delta.totalSpent);
    Object.entries(delta.byMember).forEach(([uid, v]) => {
      CAMPOS.forEach(campo => sumar([mes, 'byMember', uid, campo], signo * v[campo]));
    });
  });
  return [...acumulado]
    .filter(([, valor]) => Math.abs(valor) > 0.0001)
    .map(([clave, valor]) => ({ ruta: JSON.parse(clave), valor }));
}

/** Saldos mensuales completos a partir de todas las compras. */
export function calcularSaldosMensuales(purchases, members, membersInfo) {
  const meses = {};
  purchases.forEach(p => {
    incrementosDeSaldo(null, p, members, membersInfo).forEach(({ ruta, valor }) => {
      let nodo = meses;
      ruta.slice(0, -1).forEach(k => { nodo = nodo[k] ||= {}; });
      const campo = ruta[ruta.length - 1];
      nodo[campo] = (nodo[campo] || 0) + valor;
    });
  });
  return meses;
}

export function sumarSaldosMensuales(monthlyBalances, members) {
  const totals = Object.fromEntries(members.map(uid => [uid, vacio()]));
  Object.values(monthlyBalances || {}).forEach(month => {
    Object.entries(month.byMember || {}).forEach(([uid, v]) => {
      if (totals[uid]) CAMPOS.forEach(c => { totals[uid][c] += v[c] || 0; });
    });
  });
  return totals;
}

export function computeFullBalanceFromPurchases(purchases, members, membersInfo) {
  return sumarSaldosMensuales(calcularSaldosMensuales(purchases, members, membersInfo), members);
}

/** Pagos que dejan a todos en cero: el que más debe le paga al que más tiene a favor. */
export function proponerPagos(memberBalances) {
  const deudores = [];
  const acreedores = [];
  Object.entries(memberBalances).forEach(([uid, { net }]) => {
    if (net < 0) deudores.push({ uid, monto: -net });
    else if (net > 0) acreedores.push({ uid, monto: net });
  });
  const mayorPrimero = (a, b) => b.monto - a.monto;
  const pagos = [];
  while (deudores.length && acreedores.length) {
    deudores.sort(mayorPrimero);
    acreedores.sort(mayorPrimero);
    const amount = Math.min(deudores[0].monto, acreedores[0].monto);
    pagos.push({ fromUser: deudores[0].uid, toUser: acreedores[0].uid, amount });
    [deudores, acreedores].forEach(lista => {
      lista[0].monto -= amount;
      if (lista[0].monto <= 0) lista.shift();
    });
  }
  return pagos;
}

export function computeNetBalance(totals, currentUid, members) {
  const memberBalances = {};
  members.forEach(uid => {
    const t = totals[uid] || vacio();
    memberBalances[uid] = {
      paid: Math.round(t.paid),
      shouldPay: Math.round(t.shouldPay),
      settlementsIn: Math.round(t.settlementsIn),
      settlementsOut: Math.round(t.settlementsOut),
      net: Math.round(t.paid - t.shouldPay + t.settlementsOut - t.settlementsIn)
    };
  });

  const pagos = proponerPagos(memberBalances);
  const propio = pagos.find(p => p.fromUser === currentUid || p.toUser === currentUid);
  return {
    net: propio || pagos[0] || { fromUser: null, toUser: null, amount: 0 },
    pagos,
    memberBalances
  };
}
