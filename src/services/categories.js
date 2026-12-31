import { CATALOGO } from '../data/catalogo';

/** Clave de comparación: sin tildes, mayúsculas, puntuación ni espacios dobles. */
export function normalizarNombre(nombre) {
  return String(nombre || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.,/%]+/g, ' ')
    .replace(/[.,/](?!\d)/g, ' ')
    .replace(/(^|[^0-9])[.,/]/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Abreviaturas y marcas de ticket. El orden importa: gana la primera que coincide,
// por eso lo específico ("salsa de tomate", "leche corporal") va antes que lo general.
const REGLAS = [
  ['limpieza', /\b(deterg\w*|lavavaj\w*|lavand\w*|ayudin|esponja\w*|limpia\w*|limpiador|suaviz\w*|vivere|jabon (en )?(polvo|liq\w* (para )?ropa)|jab polvo|skip|ariel|ace|magistral|cif|mr musculo|procenex|poett|lysoform|desinf\w*|desengr\w*|bolsas? (de )?(resid\w*|basura|consorcio)|rollos? (de )?cocina|servillet\w*|trapo|papel alum\w*|film|raid|insectic\w*|fosforos|escoba)\b/],
  ['perfumería', /\b(shamp\w*|champu|acond\w*|jabon|jab|dove|sedal|pantene|rexona|axe|nivea|desod\w*|antitransp\w*|(pasta|crema) dental|dentifr\w*|colgate|cepillo dent\w*|cepillo de dientes|enjuague bucal|hilo dental|papel hig\w*|p hig\w*|higienol|toallit\w*|toallas? fem\w*|tampon\w*|protectores|panal\w*|pampers|huggies|algodon|hisopos|repelente|off|crema corp\w*|protector solar|afeitar|gillette|prestobarba|alcohol en gel|curitas)\b/],
  ['bebidas', /\b(agua (min\w*|con gas|sin gas|sabor\w*)|agua|soda|gaseosa|gas cola|coca|coca cola|pepsi|sprite|fanta|7up|schweppes|tonica|jugo|jgo|tang|clight|baggio|cerv\w*|quilmes|brahma|stella|heineken|imperial|vino|malbec|cabernet|fernet|branca|aperitivo|aperol|sidra|energiz\w*|speed|monster|bebida|levite)\b/],
  ['despensa', /\b(pure|salsa|lata|enlatad\w*|galletit\w*|gall|alfajor\w*|choc\w*|papas fritas|pan|dulce de batata|caldo|sopa|aceite|atun|arvejas|helado|tapas?|ravioles|sorrentinos|noquis|fideos?|harina|arroz|cafe|te|yerba|mayon\w*|perro|gato|huevos?)\b/],
  ['lácteos', /\b(leche|lech|yog\w*|yogh\w*|queso|qso|muzz\w*|mozz\w*|manteca|mant|crema|ricota|dulce de leche|ddl|postre\w*|flan|serenisima|ilolay|sancor|danone|casancrem|finlandia)\b/],
  ['carnes', /\b(carne|milan\w*|pollo|pechuga|pata muslo|pata y muslo|muslo|asado|vacio|bife\w*|nalga|cuadril|cuadrada|peceto|lomo|roast beef|osobuco|picada|cerdo|bondiola|carre|chorizo\w*|morcilla\w*|hambur\w*|medallon\w*|paty|salchich\w*|merluza|pescado|jamon|salame|paleta|mortadela|panceta)\b/],
  ['verduras', /\b(papas?|batatas?|cebollas?|zanah\w*|tomates?|lechuga|zapall\w*|calabaza|morron\w*|berenj\w*|acelga|espinaca|brocoli|repollo|choclos?|ajo|perejil|pepino\w*|remolacha|rucula|champi\w*|paltas?|bananas?|manzanas?|naranjas?|mandarinas?|limon\w*|peras?|uvas?|frutillas?|duraznos?|sandia|melon|kiwi|anana|verdura\w*|fruta\w*)\b/],
];

const PORNOMBRE = new Map(CATALOGO.map(p => [normalizarNombre(p.nombre), p.cat]));

export function guessCategory(nombre) {
  const n = normalizarNombre(nombre);
  return PORNOMBRE.get(n) || REGLAS.find(([, re]) => re.test(n))?.[0] || 'despensa';
}

/** Productos del catálogo que empiezan con el texto, o que lo contienen. */
export function buscarEnCatalogo(texto, max = 8) {
  const q = normalizarNombre(texto);
  if (q.length < 2) return [];
  const conClave = CATALOGO.map(p => ({ p, n: normalizarNombre(p.nombre) })).filter(x => x.n.includes(q));
  return conClave
    .sort((a, b) => Number(b.n.startsWith(q)) - Number(a.n.startsWith(q)))
    .slice(0, max)
    .map(x => x.p);
}
