import { RECETAS, RENDIMIENTO } from '../data/recetas';
import { estaVencido, porVencer } from './vencimientos';
import { normalizarNombre } from './categories';

/**
 * Plato según actividad: mitad verduras, un cuarto proteínas y un cuarto hidratos en un día
 * tranquilo; con más ejercicio crece la parte de hidratos. `hidratos` multiplica esas cantidades.
 */
export const ACTIVIDADES = {
  tranquila: { nombre: 'Tranquila', icono: '🛋️', detalle: 'Poco movimiento', plato: [50, 25, 25], hidratos: 1 },
  activa: { nombre: 'Activa', icono: '🚶', detalle: 'Camino o entreno suave', plato: [38, 25, 37], hidratos: 1.25 },
  intensa: { nombre: 'Intensa', icono: '🏋️', detalle: 'Entreno fuerte o trabajo físico', plato: [25, 25, 50], hidratos: 1.5 }
};
/** Cómo viene la semana. `sirve` filtra recetas; `dias` es para cuántos días cocinar de una vez. */
export const MOMENTOS = {
  normal: { nombre: 'Normal', icono: '🙂', detalle: 'Un poco de todo', dias: 1, sirve: () => true, paraIA: 'semana normal' },
  finales: { nombre: 'Semana de finales', icono: '📚', detalle: 'Cocinar poco, que dure', dias: 2, sirve: r => r.activos <= 20 && r.dura >= 2, paraIA: 'semana de exámenes: como máximo 20 minutos de trabajo activo, pocos utensilios, y que dure al menos 2 días en la heladera' },
  apuro: { nombre: 'A las corridas', icono: '⚡', detalle: 'Listo en 25 min', dias: 1, sirve: r => r.minutos !== null && r.minutos <= 25, paraIA: 'poco tiempo: lista en 25 minutos o menos' },
  vianda: { nombre: 'Vianda', icono: '🍱', detalle: 'Para el trabajo o la facu', dias: 2, sirve: r => r.vianda && r.dura >= 2, paraIA: 'para llevar en un táper y recalentar o comer fría, que dure al menos 2 días en la heladera' }
};
export const DIETAS = { vegetariana: 'Vegetariana', 'sin-tacc': 'Sin TACC', 'sin-lactosa': 'Sin lactosa' };

// Lo que cada dieta no admite. Ante la duda se descarta: la IA puede ignorar el pedido y esto es salud.
const PROHIBIDO = {
  vegetariana: /\b(carnes?|pollos?|pescados?|atun|merluza|salmon|sardinas?|caballa|anchoas?|mariscos?|camaron\w*|calamar\w*|jamon|salame|mortadela|panceta|tocino|cerdo|bondiola|asado|vacio|bifes?|nalga|cuadril|peceto|lomo|osobuco|matambre|chorizos?|morcillas?|salchichas?|pavo|cordero|higado|mondongo|gelatina|milanesas?|hamburguesas?|albondigas?|patitas?|suprema\w*|pechuga\w*|muslos?|caldo)\b/,
  'sin-tacc': /\b(trigo|cebada|centeno|avena|granola|harinas?|semolas?|semolin|cuscus|cous|bulgur|burgol|seitan|malta|cerveza|fideos?|pastas?|spagh?ett?i\w*|tallarin\w*|mostachol\w*|tirabuzon\w*|penne|coditos?|noquis?|ravioles|sorrentinos|canelon\w*|lasana|pan|panes|pancitos?|tostad[ao]s?|galletit\w*|bizcoch\w*|budin\w*|tortas?|tartas?|empanadas?|pizzas?|masas?|tapas?|panqueques?|sandwich\w*|sanguch\w*|milanesas?|hamburguesas?|albondigas?|rebozad\w*|rebozador|pionono|salsa de soja|caldo|facturas?|medialunas?)\b/,
  'sin-lactosa': /\b(leches?|quesos?|yogur\w*|yoghur\w*|manteca|crema|ricota|muzz?arella|mozzarella|parmesano|reggianito|casancrem|dulce de leche|flan|helados?|bechamel|salsa blanca|pure instantaneo)\b/
};
const PERMITIDO = {
  vegetariana: /\b(caldo de verduras?|(hamburguesas?|milanesas?|albondigas?|medallon\w*) (de |con )?(soja|lentejas?|garbanzos?|berenjenas?|zapallitos?|porotos?|verduras?|espinaca|calabaza|quinoa|arroz|vegetarian\w*|veggie))\b/g,
  'sin-tacc': /\b(tostada de arroz|galletit\w* de arroz|(harina|fecula|almidon|fideos?|pan|tortillas?) de (arroz|maiz|garbanzos?|mandioca|papa|almendras?))\b/g,
  'sin-lactosa': /\b(leche de (coco|almendras?|soja|arroz|avena)|crema de coco|crema de verduras?)\b/g
};
const ACLARADO = { vegetariana: /vegetarian|vegano|vegana|veggie/, 'sin-tacc': /sin tacc|sin gluten|libre de gluten|apto celiac/, 'sin-lactosa': /sin lactosa|deslactosad|vegano|vegana/ };

/** Si un ingrediente o una comida rompe alguna de las dietas elegidas. */
export const rompeDieta = (texto, dietas) => dietas.some(d => {
  const t = normalizarNombre(texto);
  return !ACLARADO[d].test(t) && PROHIBIDO[d].test(t.replace(PERMITIDO[d], ' '));
});
const recetaApta = (r, dietas) => !rompeDieta(r.nombre, dietas) && !r.ingredientes.some(i => rompeDieta(i.nombre, dietas));

export const GRUPOS = [['Verduras y frutas', 'v'], ['Proteínas', 'p'], ['Hidratos', 'h']];

export const preferenciasDe = (user) => ({
  actividad: ACTIVIDADES[user?.alimentacion?.actividad] ? user.alimentacion.actividad : 'tranquila',
  momento: MOMENTOS[user?.alimentacion?.momento] ? user.alimentacion.momento : 'normal',
  dias: [1, 2, 3].includes(user?.alimentacion?.dias) ? user.alimentacion.dias : 1,
  dietas: (user?.alimentacion?.dietas || []).filter(d => DIETAS[d])
});

const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'con', 'y', 'en', 'para', 'a']);
const raiz = (p) => p.replace(/(?:es|s|e)$/, '');
const palabras = (t) => normalizarNombre(t).split(' ').filter(p => p && !VACIAS.has(p)).map(raiz);
// Productos cuyo nombre incluye el ingrediente pero son otra cosa.
const NO_ES = { lech: /dulce|corporal|condensad|chocolat/, tomat: /ketchup/, papa: /frita|pure/, queso: /rallad/, pan: /rallad|lactal molido/, carn: /caldo/, pollo: /caldo|sopa/ };

// Cortes y formas que en el ticket no llevan el nombre genérico.
const TAMBIEN = {
  carn: /\b(nalga|bife\w*|cuadril|cuadrada|lomo|peceto|roast beef|bola de lomo|paleta)\b/, pollo: /\b(pechuga\w*|patas? (y )?muslo\w*|suprema\w*)\b/,
  fideo: /\b(spagh?ett?i|tallarin\w*|mostachol\w*|tirabuzon\w*|penne|codito\w*)\b/, milanesa: /\bmilan\w*/
};

function esIngrediente(ingrediente, producto) {
  if (producto.cat === 'limpieza' || producto.cat === 'perfumería') return false;
  const [principal, ...resto] = palabras(ingrediente);
  if (!principal) return false;
  const delProducto = palabras(producto.nombre);
  if (!delProducto.includes(principal) && !TAMBIEN[principal]?.test(normalizarNombre(producto.nombre))) return false;
  // "Carne picada" pide las dos palabras; "queso rallado" también.
  if (resto.some(p => /^(picad|rallad)/.test(p) && !delProducto.includes(p))) return false;
  return resto.some(p => /^rallad/.test(p)) || !NO_ES[principal]?.test(normalizarNombre(producto.nombre));
}

export function buscarEnStock(ingrediente, products) {
  return products
    .filter(p => p.stock > 0 && !estaVencido(p) && esIngrediente(ingrediente, p))
    .sort((a, b) => Number(porVencer(b)) - Number(porVencer(a)) || b.stock - a.stock)[0] || null;
}

const enBase = (cantidad, unidad) => {
  if (unidad === 'kg') return [cantidad * 1000, 'g'];
  if (unidad === 'L') return [cantidad * 1000, 'ml'];
  return [cantidad, unidad === 'unidades' ? 'un' : unidad];
};

// Peso medio de una unidad, en gramos, para lo que se compra por kilo. Se confirma al terminar de cocinar.
const PESO = { banana: 120, tomat: 130, cebolla: 150, papa: 180, batata: 250, zanahoria: 90, morron: 180, zapallito: 200, manzana: 170, naranja: 180, limon: 100, pera: 170, berenjena: 280, palta: 200, choclo: 200 };

/** Cuánto pide la receta, en la unidad del producto, aunque no alcance. null si no se puede saber. */
function cantidadNecesaria({ nombre, cantidad, unidad }, producto) {
  if (!(cantidad > 0)) return null;
  const [pedida, base] = enBase(cantidad, unidad);
  const [porUnidad, baseProducto] = enBase(1, producto.unit);
  let n = null;
  if (base === baseProducto) {
    n = pedida / porUnidad;
  } else if (base === 'un' && baseProducto === 'g') {
    const peso = PESO[palabras(nombre || '')[0]];
    if (peso) n = (pedida * peso) / porUnidad;
  } else if (baseProducto === 'un') {
    // Un paquete: se usa la proporción según el tamaño que figura en el nombre ("500g", "1.5L").
    const m = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|l|lt|ml|cc)\b/i.exec(producto.nombre);
    if (m) {
      const u = { kg: 'kg', g: 'g', gr: 'g', l: 'L', lt: 'L', ml: 'ml', cc: 'ml' }[m[2].toLowerCase()];
      const [tamano, baseTamano] = enBase(Number(m[1].replace(',', '.')), u);
      if (baseTamano === base && tamano > 0) n = pedida / tamano;
    }
  }
  return n === null ? null : Math.round(n * 100) / 100;
}

/** Cuánto descontar de un producto, en su unidad. null si no se puede saber. */
export function cantidadADescontar(ingrediente, producto) {
  const n = cantidadNecesaria(ingrediente, producto);
  return n === null ? null : Math.min(producto.stock, n) || null;
}

/** Productos que usa la receta, sin repetir, con lo que se descontaría de cada uno. */
export function productosUsados(receta) {
  const usados = new Map();
  receta.ingredientes.filter(i => i.producto).forEach(i => {
    const { id, nombre, unit, stock } = i.producto;
    const previo = usados.get(id)?.amount || 0;
    const suma = previo + (cantidadADescontar(i, i.producto) || 0);
    usados.set(id, { id, nombre, unit, stock, amount: Math.min(stock, Math.round(suma * 100) / 100) });
  });
  return [...usados.values()];
}

/** Lleva una receta propia o de la IA a la misma forma. Devuelve null si no sirve. */
export function normalizarReceta(r, indice = 0) {
  const ingredientes = (Array.isArray(r?.ingredientes) ? r.ingredientes : []).map(i => {
    if (Array.isArray(i)) return { nombre: i[0], cantidad: i[1], unidad: i[2], grupo: i[3] };
    if (typeof i === 'string') return { nombre: i };
    return { nombre: String(i?.nombre || ''), cantidad: Number(i?.cantidad) || undefined, unidad: i?.unidad || '', grupo: i?.grupo };
  }).filter(i => i.nombre);
  const pasos = (Array.isArray(r?.pasos) ? r.pasos : []).map(String).filter(Boolean);
  if (!r?.nombre || !ingredientes.length || !pasos.length) return null;
  const plato = Array.isArray(r.plato) && r.plato.length === 3 && r.plato.every(n => n >= 0) && r.plato.some(n => n > 0) ? r.plato.map(Number) : null;
  const suma = plato?.reduce((a, b) => a + b, 0);
  const minutos = parseInt(r.minutos ?? r.tiempo, 10) || null;
  const [activos, dura, freezer, vianda] = RENDIMIENTO[r.id]
    || [Number(r.activos) || minutos || 30, Math.min(3, Math.max(1, Math.floor(Number(r.dura)) || 1)), false, true];
  return {
    id: String(r.id || `ia-${indice}`),
    emoji: r.emoji || '🍽️',
    nombre: String(r.nombre),
    minutos,
    activos,
    dura,
    freezer,
    vianda,
    dificultad: r.dificultad || 'Fácil',
    porciones: Number(r.porciones) || 2,
    plato: plato && plato.map(n => Math.round((n / suma) * 100)),
    aptas: r.aptas || [],
    momento: r.momento || 'comida',
    ia: !r.id,
    ingredientes,
    pasos
  };
}

/** Receta con cantidades para la casa y su actividad, y lo que hay o falta en stock. */
export function adaptarReceta(receta, { actividad, personas, dias = 1, products }) {
  const { hidratos } = ACTIVIDADES[actividad];
  const ingredientes = receta.ingredientes.map(i => {
    const factor = (personas * dias / receta.porciones) * (i.grupo === 'h' && !receta.ia ? hidratos : 1);
    const cruda = i.cantidad ? i.cantidad * factor : undefined;
    const paso = i.unidad === 'un' ? 0.5 : cruda >= 50 ? 10 : 5;
    const cantidad = cruda ? Math.max(paso, Math.round(cruda / paso) * paso) : undefined;
    const producto = buscarEnStock(i.nombre, products);
    const necesaria = producto && cantidadNecesaria({ ...i, cantidad }, producto);
    return { ...i, cantidad, producto, noAlcanza: Boolean(necesaria) && necesaria > producto.stock };
  });
  return {
    ...receta, ingredientes, rinde: personas * dias, dias,
    aprovecha: [...new Set(ingredientes.filter(i => i.producto && porVencer(i.producto)).map(i => i.producto.nombre))],
    faltan: ingredientes.filter(i => !i.producto).map(i => i.nombre),
    noAlcanzan: ingredientes.filter(i => i.noAlcanza).map(i => i.nombre)
  };
}

const distancia = (a, b) => a.reduce((acc, n, i) => acc + Math.abs(n - b[i]), 0) / 200;

/** Primero lo que se puede cocinar con lo que hay y se parece al plato buscado. */
export function sugerir(products, { actividad, dietas, momento = 'normal', dias = 1 }, personas, lista = RECETAS.map(normalizarReceta)) {
  const objetivo = ACTIVIDADES[actividad].plato;
  return lista
    .filter(r => r.ia ? recetaApta(r, dietas) : (dietas.every(d => r.aptas.includes(d)) && (r.momento === 'desayuno' || (MOMENTOS[momento].sirve(r) && r.dura >= dias))))
    .map(r => adaptarReceta(r, { actividad, personas, dias: Math.min(dias, r.dura), products }))
    .map(r => ({
      ...r,
      puntaje: 0.65 * (1 - r.faltan.length / r.ingredientes.length) + 0.35 * (r.plato ? 1 - distancia(r.plato, objetivo) : 0.5) + (r.aprovecha.length ? 0.2 : 0)
    }))
    .sort((a, b) => b.puntaje - a.puntaje);
}

/** Qué sumar para acercar la receta al plato buscado. */
export function consejoDePlato(plato, actividad) {
  if (!plato) return '';
  const [v, p, h] = ACTIVIDADES[actividad].plato.map((n, i) => n - plato[i]);
  if (v >= 12 && v >= h && v >= p) return 'Sumale una ensalada o verdura cocida para completar el plato.';
  if (h >= 12 && h >= p) return 'Para tu nivel de actividad, acompañala con arroz, pan, papa o fideos.';
  if (p >= 10) return 'Sumale una proteína: huevo, legumbres, queso, pollo o pescado.';
  return 'Es un plato equilibrado para tu actividad. De postre, una fruta.';
}

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Dos comidas para resolver almuerzo y cena de una sola cocinada. */
export function armarTanda(recetas, dias) {
  const elegidas = recetas.filter(r => r.momento !== 'desayuno').slice(0, 2);
  if (dias < 2 || elegidas.length < 2) return null;
  const activos = elegidas.reduce((acc, r) => acc + r.activos, 0);
  return { recetas: elegidas, activos, porDia: Math.round(activos / dias), porciones: elegidas.reduce((acc, r) => acc + r.rinde, 0) };
}

/** Semana armada con el recetario propio. Si se cocina para varios días, repite la comida esos días. */
export function armarPlan(products, preferencias, personas) {
  const todas = sugerir(products, preferencias, personas);
  const comidas = todas.filter(r => r.momento !== 'desayuno');
  const desayunos = todas.filter(r => r.momento === 'desayuno');
  const texto = (r) => (r ? `${r.emoji} ${r.nombre}` : 'A elección');
  return Object.fromEntries(DIAS.map((dia, i) => {
    const tanda = Math.floor(i / (preferencias.dias || 1));
    return [dia, {
      breakfast: texto(desayunos[i % desayunos.length]),
      lunch: texto(comidas[(tanda * 2) % comidas.length]),
      dinner: texto(comidas[(tanda * 2 + 1) % comidas.length])
    }];
  }));
}
