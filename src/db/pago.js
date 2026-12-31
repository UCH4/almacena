import { formatFecha } from '../services/fechas';

/** Pago entre miembros, con la misma forma que una compra. */
export function armarPago({ fromUser, toUser, amount }, nombres) {
  return {
    fecha: formatFecha(),
    comercio: 'Pago entre convivientes',
    quien: fromUser,
    destinatario: toUser,
    total: amount,
    isSettlement: true,
    items: [{ nombre: `${nombres.de} → ${nombres.a}`, qty: 1, unit: 'un', precio: amount, consumidores: [fromUser], shared: false }],
    estado: 'confirmada'
  };
}
