import { ACTIVIDADES, DIETAS, MOMENTOS } from './recetas';
import { pedirAlWorker } from './workerClient';

const AI_MODEL = import.meta.env.VITE_AI_MODEL || 'llama';

async function callGemini(prompt) {
  const data = await pedirAlWorker('/', { prompt, temperature: 0.7, maxTokens: 4096, model: AI_MODEL });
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

const listarStock = (products) => products
  .filter(p => p.stock > 0 && p.cat !== 'limpieza' && p.cat !== 'perfumería')
  .slice(0, 80)
  .map(p => `${p.nombre} (${p.stock} ${p.unit})`)
  .join('\n') || '(sin productos en stock)';

function describirPreferencias({ actividad, dietas, momento, dias }, personas) {
  const { nombre, detalle, plato: [v, p, h] } = ACTIVIDADES[actividad];
  return `Personas: ${personas}. Cada comida se cocina una vez para ${dias} ${dias === 1 ? 'día' : 'días'}.
Momento: ${MOMENTOS[momento].paraIA}.
Actividad física: ${nombre.toLowerCase()} (${detalle.toLowerCase()}).
Cada comida debe acercarse a un plato con ${v}% de verduras o frutas, ${p}% de proteínas y ${h}% de hidratos.
${dietas.length ? `Requisitos obligatorios, sin excepción: ${dietas.map(d => DIETAS[d].toLowerCase()).join(', ')}.` : ''}
No menciones calorías, peso corporal ni dietas para adelgazar.`;
}

export async function suggestRecipes(products, preferencias, personas) {
  const recetas = extractJson(await callGemini(`Sos un cocinero argentino. Sugerí 4 recetas caseras y variadas que usen sobre todo estos ingredientes.

Stock disponible:
${listarStock(products)}

${describirPreferencias(preferencias, personas)}

Respondé SOLO con un JSON array con esta estructura:
[{"emoji":"🍝","nombre":"","minutos":25,"activos":15,"dura":2,"dificultad":"Fácil","porciones":${personas * preferencias.dias},"plato":[50,25,25],"ingredientes":[{"nombre":"Arroz","cantidad":160,"unidad":"g"}],"pasos":["Paso claro con tiempos"]}]
"activos" son los minutos de trabajo real; "dura", los días que se conserva en la heladera (máximo 3).
"plato" es el porcentaje aproximado de verduras, proteínas e hidratos. "unidad" es una de: g, ml, un.
Nombrá los ingredientes de forma simple, sin marca. Sin texto adicional ni markdown.`));
  return Array.isArray(recetas) ? recetas : [];
}

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export async function generateMealPlan(products, preferencias, personas) {
  const plan = extractJson(await callGemini(`Sos un cocinero argentino. Armá un menú semanal casero, variado y equilibrado usando el stock disponible.

Stock disponible:
${listarStock(products)}

${describirPreferencias(preferencias, personas)}
En la semana incluí legumbres al menos dos veces, verduras en cada almuerzo y cena, y fruta todos los días.

Respondé SOLO con un JSON con los días ${DIAS.join(', ')}, cada uno así:
{"Lunes":{"breakfast":"...","lunch":"...","dinner":"..."}}
Cada comida en una frase corta. Sin texto adicional ni markdown.`));
  // Se guarda para toda la casa: solo pasa lo que tiene la forma esperada.
  const limpio = Object.fromEntries(DIAS.filter(d => plan?.[d]).map(d => [d, Object.fromEntries(
    ['breakfast', 'lunch', 'dinner'].map(k => [k, String(plan[d][k] || 'A elección').slice(0, 200)])
  )]));
  if (Object.keys(limpio).length < 7) throw new Error('La IA devolvió un plan incompleto. Probá de nuevo.');
  return limpio;
}
