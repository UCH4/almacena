import { ErrorHttp } from './errores.js';

// gemini-2.0-flash fue discontinuado en 2026.
const GEMINI_MODEL = 'gemini-3.8-flash';
const URL_GEMINI = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const conLimite = (promesa, ms) => {
  let reloj;
  const limite = new Promise((_, reject) => { reloj = setTimeout(() => reject(new Error(`sin respuesta en ${ms} ms`)), ms); });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(reloj));
};

export async function preguntarWorkersAI(env, modelo, mensaje, { maxTokens = 2048, temperature = 0.7, ms = 60000 } = {}) {
  const r = await conLimite(env.AI.run(modelo, {
    messages: [{ role: 'user', content: mensaje }],
    max_tokens: maxTokens,
    temperature
  }), ms);
  const texto = r?.choices?.[0]?.message?.content ?? r?.response ?? '';
  return typeof texto === 'string' ? texto : JSON.stringify(texto);
}

export async function preguntarGemini(env, parts, { maxTokens = 2048, temperature = 0.7, ms = 60000 } = {}) {
  const res = await conLimite(fetch(URL_GEMINI, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature, maxOutputTokens: maxTokens }
    })
  }), ms);
  if (!res.ok) throw new Error(`Gemini respondió ${res.status}`);
  const data = await res.json();
  return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
}

const MODELOS_TEXTO = {
  llama: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  'llama-light': '@cf/meta/llama-3.2-3b-instruct',
  gemma: '@cf/google/gemma-4-26b-a4b-it',
};

/** Recetas y plan semanal. */
export async function responderPrompt(env, body) {
  const { prompt, temperature, maxTokens, model } = body;
  if (!prompt || typeof prompt !== 'string') throw new ErrorHttp(400, 'Falta el pedido para la IA.');
  if (prompt.length > 20000) throw new ErrorHttp(413, 'El pedido es demasiado largo.');
  const opciones = {
    temperature: typeof temperature === 'number' ? Math.min(Math.max(temperature, 0), 1) : 0.7,
    maxTokens: Math.min(Number(maxTokens) || 2048, 4096)
  };

  let texto = '';
  if (env.AI) {
    texto = await preguntarWorkersAI(env, MODELOS_TEXTO[model] || MODELOS_TEXTO.llama, prompt, opciones)
      .catch(e => { console.error('Workers AI:', e.message); return ''; });
  }
  if (!texto && env.GEMINI_API_KEY) {
    texto = await preguntarGemini(env, [{ text: prompt }], opciones)
      .catch(e => { console.error('Gemini:', e.message); return ''; });
  }
  if (!texto) throw new ErrorHttp(502, 'La IA no está disponible en este momento. Probá más tarde.');
  return { candidates: [{ content: { parts: [{ text: texto }] } }] };
}
