import { normalizarNombre } from './categories';

// Gana la primera regla que coincide: lo específico va antes.
const REGLAS = [
  [/dulce de leche/, '🍯'], [/yog/, '🥣'], [/leche|crema/, '🥛'], [/queso|qso|muzz|ricota/, '🧀'], [/manteca|margarina/, '🧈'], [/huevo/, '🥚'],
  [/pollo|pechuga|muslo/, '🍗'], [/pescado|merluza|atun|salmon/, '🐟'], [/salchich/, '🌭'], [/hambur/, '🍔'], [/jamon|panceta|salame/, '🥓'], [/carne|milan|asado|bife|cerdo|picada|nalga/, '🥩'],
  [/salsa|pure de tomate|extracto/, '🥫'], [/tomate/, '🍅'], [/lechuga|acelga|espinaca|rucula|repollo/, '🥬'], [/zanah/, '🥕'], [/papas? frita/, '🍟'], [/papa|batata/, '🥔'], [/cebolla/, '🧅'], [/\bajo\b/, '🧄'],
  [/morron/, '🫑'], [/berenj/, '🍆'], [/brocoli/, '🥦'], [/choclo|maiz|polenta/, '🌽'], [/pepino|zapallito/, '🥒'], [/zapallo|calabaza/, '🎃'], [/palta/, '🥑'], [/champi|hongo/, '🍄'],
  [/banana/, '🍌'], [/manzana/, '🍎'], [/naranja|mandarina/, '🍊'], [/limon/, '🍋'], [/pera\b|peras/, '🍐'], [/uva/, '🍇'], [/frutilla/, '🍓'], [/durazno/, '🍑'], [/sandia/, '🍉'], [/anana/, '🍍'],
  [/fideo|spag|tallarin|ravio|noqui/, '🍝'], [/arroz/, '🍚'], [/pan\b|tostada|rapidita/, '🍞'], [/galle|alfajor/, '🍪'], [/choc|cacao/, '🍫'], [/cafe/, '☕'], [/yerba|\bte\b|mate/, '🧉'], [/aceite|oliva/, '🫒'],
  [/\bsal\b/, '🧂'], [/azucar|miel|mermelada/, '🍯'], [/lentej|garban|poroto|arveja/, '🫘'], [/helado/, '🍨'], [/harina|avena|cereal/, '🌾'], [/pizza/, '🍕'],
  [/cerv/, '🍺'], [/vino|malbec/, '🍷'], [/fernet|aperi|gin|vodka/, '🍸'], [/jugo|jgo/, '🧃'], [/coca|gaseosa|sprite|pepsi|fanta/, '🥤'], [/agua|soda/, '💧'],
  [/papel hig|rollo|servillet/, '🧻'], [/jabon/, '🧼'], [/shamp|acond|crema corp/, '🧴'], [/dental|cepillo/, '🪥'], [/esponja/, '🧽'], [/perro/, '🐶'], [/gato/, '🐱']
];
const POR_CATEGORIA = { lácteos: '🥛', carnes: '🥩', verduras: '🥬', despensa: '🥫', bebidas: '🥤', limpieza: '🧽', perfumería: '🧴' };

export function emojiProducto({ nombre, cat }) {
  const n = normalizarNombre(nombre);
  const aptoComida = cat !== 'limpieza' && cat !== 'perfumería';
  // "Detergente limón" no es una fruta.
  const regla = REGLAS.slice(aptoComida ? 0 : -7).find(([re]) => re.test(n));
  return regla?.[1] || POR_CATEGORIA[cat] || '📦';
}
