// Las fechas se guardan como DD/MM/AAAA. Compras viejas pueden venir sin ceros (5/6/2026).

const dos = (n) => String(n).padStart(2, '0');

export function formatFecha(date = new Date()) {
  return `${dos(date.getDate())}/${dos(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function partesFecha(fecha) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(fecha || '').trim());
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const real = new Date(a, mes - 1, d);
  if (real.getFullYear() !== a || real.getMonth() !== mes - 1 || real.getDate() !== d) return null;
  return { d, m: mes, a };
}

export function normalizarFecha(fecha) {
  const p = partesFecha(fecha);
  return p ? `${dos(p.d)}/${dos(p.m)}/${p.a}` : '';
}

/** "AAAA-MM", o null si la fecha no es válida. */
export function claveMes(fecha) {
  const p = partesFecha(fecha);
  return p ? `${p.a}-${dos(p.m)}` : null;
}

export function claveMesActual(date = new Date()) {
  return `${date.getFullYear()}-${dos(date.getMonth() + 1)}`;
}

/** AAAAMMDD como número, para comparar y ordenar. */
export function fechaNumero(fecha) {
  const p = partesFecha(fecha);
  return p ? p.a * 10000 + p.m * 100 + p.d : 0;
}

export function fechaADate(fecha) {
  const p = partesFecha(fecha);
  return p ? new Date(p.a, p.m - 1, p.d, 12) : null;
}

/** Entre <input type="date"> (AAAA-MM-DD) y el formato guardado. */
export function isoAFecha(iso) {
  const [a, m, d] = String(iso || '').split('-');
  return normalizarFecha(`${d}/${m}/${a}`);
}

export function fechaAIso(fecha) {
  const p = partesFecha(fecha);
  return p ? `${p.a}-${dos(p.m)}-${dos(p.d)}` : '';
}
