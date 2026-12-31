const corto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').slice(0, max);

/** Falla informada por la app, ya sin datos personales. Queda en los registros del Worker. */
export async function registrarError(_env, body) {
  console.error(JSON.stringify({
    tipo: 'app',
    origen: corto(body.origen, 30),
    mensaje: corto(body.mensaje, 200),
    pila: (Array.isArray(body.pila) ? body.pila : []).slice(0, 5).map(l => corto(l, 160))
  }));
  return { ok: true };
}
