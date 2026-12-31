import { claveMes } from './fechas';
import { guessCategory } from './categories';

const cuenta = (p) => p.estado === 'confirmada' && !p.isSettlement;

export function comprasDelMes(purchases, mes) {
  return purchases.filter(p => cuenta(p) && claveMes(p.fecha) === mes);
}

/** { total, porCategoria } de un mes. */
export function gastoDelMes(purchases, mes) {
  const porCategoria = {};
  let total = 0;
  comprasDelMes(purchases, mes).forEach(p => {
    total += p.total;
    p.items.forEach(i => {
      const cat = i.cat || guessCategory(i.nombre);
      porCategoria[cat] = (porCategoria[cat] || 0) + i.precio * i.qty;
    });
  });
  return { total, porCategoria };
}

/** Avance contra un tope. Sin tope devuelve null. */
export function avance(gastado, tope) {
  if (!(tope > 0)) return null;
  const pct = Math.round((gastado / tope) * 100);
  return { pct, color: pct > 100 ? 'red' : pct >= 80 ? 'orange' : 'green', resta: tope - gastado };
}
