import { ACTIVIDADES, MOMENTOS, armarPlan, rompeDieta } from './recetas';
import { normalizarNombre } from './categories';
import { pedirAlWorker } from './workerClient';

// Con solo "sin TACC", el modelo proponía avena y fideos.
const REGLA_DIETA = {
  vegetariana: 'vegetariana: nada de carne, pollo, pescado, atún, fiambres ni caldo de carne',
  'sin-tacc': 'sin TACC (celiaquía): nada de trigo, avena, cebada, centeno, harina común, pan, fideos, masas ni rebozados; usá arroz, maíz, papa, legumbres',
  'sin-lactosa': 'sin lactosa: nada de leche, queso, yogur, crema ni manteca'
};

const AI_MODEL = import.meta.env.VITE_AI_MODEL || 'llama';

async function callGemini(prompt) {
  const data = await pedirAlWorker('/', { prompt, temperature: 0.7, maxTokens: 2500, model: AI_MODEL });
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('La IA devolvió una respuesta vacía');
  return text;
}

function extractJson(raw) {
  const m = /[[{][\s\S]*[\]}]/.exec(raw);
  try {
    return JSON.parse(m[0]);
  } catch {
    throw new Error('La IA respondió algo que no se pudo interpretar. Probá de nuevo.');
  }
}

const listarStock = (products, dietas) => products
  .filter(p => p.stock > 0 && !rompeDieta(p.nombre, dietas) && p.cat !== 'limpieza' && p.cat !== 'perfumería')
  .slice(0, 80)
  .map(p => `${p.nombre} (${p.stock} ${p.unit})`)
  .join('\n') || '(sin productos en stock)';

function describirPreferencias({ actividad, dietas, momento, dias }, personas) {
  const { nombre, detalle, plato: [v, p, h] } = ACTIVIDADES[actividad];
  return `Personas: ${personas}. Cada comida se cocina una vez para ${dias} ${dias === 1 ? 'día' : 'días'}.
Momento: ${MOMENTOS[momento].paraIA}.
Actividad física: ${nombre.toLowerCase()} (${detalle.toLowerCase()}).
Cada comida debe acercarse a un plato con ${v}% de verduras o frutas, ${p}% de proteínas y ${h}% de hidratos.
${dietas.length ? `Requisitos obligatorios, sin excepción: ${dietas.map(d => REGLA_DIETA[d]).join('; ')}.` : ''}
No menciones calorías, peso corporal ni dietas para adelgazar.`;
}

export async function suggestRecipes(products, preferencias, personas) {
  const recetas = extractJson(await callGemini(`Sos un cocinero argentino. Sugerí 4 recetas caseras y variadas que usen sobre todo estos ingredientes.

Stock disponible:
${listarStock(products, preferencias.dietas)}

${describirPreferencias(preferencias, personas)}

Respondé SOLO con un JSON array con esta estructura:
[{"emoji":"🍝","nombre":"","minutos":25,"activos":15,"dura":2,"dificultad":"Fácil","porciones":${personas * preferencias.dias},"plato":[50,25,25],"ingredientes":[{"nombre":"Arroz","cantidad":160,"unidad":"g"}],"pasos":["Paso claro con tiempos"]}]
"activos" son los minutos de trabajo real; "dura", los días que se conserva en la heladera (máximo 3).
"plato" es el porcentaje aproximado de verduras, proteínas e hidratos. "unidad" es una de: g, ml, un.
Nombrá los ingredientes de forma simple, sin marca. Sin texto adicional ni markdown.`));
  return Array.isArray(recetas) ? recetas : [];
}

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/**
 * "Lunes | desayuno | almuerzo | cena" por renglón: más corto y menos frágil que un JSON.
 * Lo que falta o no respeta la dieta se completa con el plan de respaldo, que sale del recetario propio.
 */
export function leerPlan(texto, dietas, respaldo) {
  const leido = {};
  String(texto).split('\n').forEach(linea => {
    const [dia, ...comidas] = linea.split('|').map(c => c.replace(/[*_#`]/g, '').trim()).filter(Boolean);
    const nombre = DIAS.find(d => normalizarNombre(d) === normalizarNombre(dia));
    if (nombre && comidas.length >= 3) leido[nombre] = comidas.map(c => c.slice(0, 200));
  });
  if (Object.keys(leido).length < 4) throw new Error('La IA devolvió un plan incompleto. Usá "Armar semana".');
  return Object.fromEntries(DIAS.map(d => [d, Object.fromEntries(['breakfast', 'lunch', 'dinner'].map((k, i) => {
    const comida = leido[d]?.[i];
    return [k, comida && !rompeDieta(comida, dietas) ? comida : respaldo[d][k]];
  }))]));
}

export async function generateMealPlan(products, preferencias, personas) {
  return leerPlan(await callGemini(`Sos un cocinero argentino. Armá un menú semanal casero, variado y equilibrado usando el stock disponible.

Stock disponible:
${listarStock(products, preferencias.dietas)}

${describirPreferencias(preferencias, personas)}
En la semana incluí legumbres al menos dos veces, verduras en cada almuerzo y cena, y fruta todos los días.

Respondé SOLO 7 renglones, uno por día (${DIAS.join(', ')}), con este formato:
Lunes | desayuno | almuerzo | cena
Cada comida en una frase de hasta 10 palabras. Sin encabezado, sin texto adicional ni markdown.`), preferencias.dietas, armarPlan(products, preferencias, personas));
}
