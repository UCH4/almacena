import { guessCategory, normalizarNombre } from './categories';

const redondear3 = (n) => Math.round(n * 1000) / 1000;
const unidadDeStock = (u) => (!u || u === 'un' ? 'unidades' : u);
const mueveStock = (p) => p && p.estado === 'confirmada' && !p.isSettlement;

/**
 * Cambios de stock al pasar una compra del estado `antes` a `despues` (cualquiera puede ser null).
 * Devuelve una entrada por producto: { producto, delta } o { producto: null, delta, nuevo }.
 */
export function planificarStock(products, antes, despues) {
  const porClave = new Map();
  [[antes, -1], [despues, 1]].forEach(([compra, signo]) => {
    if (!mueveStock(compra)) return;
    (compra.items || []).forEach(item => {
      const clave = normalizarNombre(item.nombre);
      if (!clave) return;
      const previo = porClave.get(clave) || { delta: 0, item };
      porClave.set(clave, { delta: previo.delta + signo * item.qty, item: signo > 0 ? item : previo.item });
    });
  });

  const existentes = new Map();
  products.filter(p => !p._deleted).forEach(p => existentes.set(normalizarNombre(p.nombre), p));

  const cambios = [];
  porClave.forEach(({ delta: crudo, item }, clave) => {
    const producto = existentes.get(clave) || null;
    // Al devolver stock nunca se baja de cero: puede haberse consumido.
    const delta = redondear3(producto ? Math.max(crudo, -(producto.stock || 0)) : crudo);
    if (delta === 0 || (!producto && delta < 0)) return;
    cambios.push(producto ? { producto, delta } : {
      producto: null,
      delta,
      nuevo: {
        nombre: item.nombre,
        cat: item.cat || guessCategory(item.nombre),
        unit: unidadDeStock(item.unit),
        stock: delta,
        minStock: 1,
        consumidores: item.consumidores || []
      }
    });
  });
  return cambios;
}
