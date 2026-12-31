// Worker de AlacenaApp. Contrato: specs/001-escaneo-tickets/contracts/worker.md
import { exigirUsuario } from './lib/auth.js';
import { ErrorHttp } from './lib/errores.js';
import { responderPrompt } from './lib/ia.js';
import { leerTicket } from './lib/ticket.js';
import { leerVencimientos } from './lib/vencimiento.js';
import { avisarCompra, avisarVencimientos, guardarCopia, leerCopias, sincronizarAvisos } from './lib/casa.js';
import { registrarError } from './lib/error.js';
import { enviarPush } from './lib/push.js';

const RUTAS = {
  '/': responderPrompt, '/ticket': leerTicket, '/vencimientos': leerVencimientos, '/push': enviarPush, '/error': registrarError,
  '/avisos': sincronizarAvisos, '/compra': avisarCompra, '/copia': guardarCopia, '/copias': leerCopias
};
const MAX_CUERPO = 9 * 1024 * 1024;

function cors(request, env) {
  const origen = request.headers.get('Origin') || '';
  const permitidos = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim());
  return {
    ...(permitidos.includes(origen) && { 'Access-Control-Allow-Origin': origen }),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

export default {
  async scheduled(_evento, env) {
    await avisarVencimientos(env);
  },
  async fetch(request, env) {
    const headers = cors(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { headers });
    try {
      const ruta = RUTAS[new URL(request.url).pathname];
      if (!ruta) throw new ErrorHttp(404, 'Ruta inexistente.');
      if (request.method !== 'POST') throw new ErrorHttp(405, 'Solo se admite POST.');
      if (Number(request.headers.get('Content-Length') || 0) > MAX_CUERPO) throw new ErrorHttp(413, 'El archivo es demasiado grande.');
      const quien = await exigirUsuario(request, env);
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') throw new ErrorHttp(400, 'El pedido no es JSON válido.');
      return Response.json(await ruta(env, body, quien), { headers });
    } catch (e) {
      if (!(e instanceof ErrorHttp)) console.error(e);
      const status = e instanceof ErrorHttp ? e.status : 500;
      return Response.json({ error: status === 500 && !(e instanceof ErrorHttp) ? 'Error interno.' : e.message }, { status, headers });
    }
  }
};
