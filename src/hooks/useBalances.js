import { useMemo } from 'react';
import { computeFullBalanceFromPurchases, computeNetBalance, sumarSaldosMensuales } from '../services/balance';
import { getUserName } from '../services/nombres';
import { pesos } from '../services/dinero';

export function useBalances(house, purchases, currentUid) {
  return useMemo(() => {
    const members = house?.members || [];
    // Los saldos guardados cubren todo el historial; la lista de compras puede estar recortada.
    const totals = house?.saldosVersion === 2
      ? sumarSaldosMensuales(house.monthlyBalances, members)
      : computeFullBalanceFromPurchases(purchases, members, house?.membersInfo);
    const { net, pagos, memberBalances } = computeNetBalance(totals, currentUid, members);
    return {
      net: { ...net, formattedAmount: pesos(net.amount) },
      pagos,
      members: members.map(uid => ({ uid, name: getUserName(uid, house.membersInfo), ...memberBalances[uid] }))
    };
  }, [house, purchases, currentUid]);
}
