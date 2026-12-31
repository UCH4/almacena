import { useState } from 'react';

/** Al terminar de cocinar: confirma cuánto se usó de cada producto y lo descuenta. */
export default function CierreReceta({ usados, onVolver, onDescontar, onSinDescontar }) {
  const [filas, setFilas] = useState(() => usados.map(u => ({ ...u, valor: u.amount ? String(u.amount) : '' })));
  const [guardando, setGuardando] = useState(false);
  const cambiar = (id, valor) => setFilas(prev => prev.map(f => (f.id === id ? { ...f, valor } : f)));
  const cantidad = (f) => Math.min(f.stock, Math.max(0, Number(f.valor) || 0));
  const aDescontar = filas.map(f => ({ id: f.id, amount: cantidad(f) })).filter(f => f.amount > 0);

  const descontar = async () => {
    setGuardando(true);
    await onDescontar(aDescontar);
    setGuardando(false);
  };

  return (
    <>
      <div className="modal-body">
        <div className="receta-portada"><span aria-hidden="true">😋</span></div>
        <h3 className="cierre-titulo">¿Usaste todo esto?</h3>
        <p className="importador-texto">Si usaste otra cantidad, corregila. Se descuenta de tu heladera.</p>
        <ul className="cierre">
          {filas.map(f => (
            <li key={f.id}>
              <span>{f.nombre}<small>{f.amount ? '' : 'Poné cuánto usaste · '}Tenés {String(f.stock).replace('.', ',')} {f.unit}</small></span>
              <input className="form-input" type="number" inputMode="decimal" min="0" max={f.stock} step="any" placeholder="0"
                aria-label={`Cantidad usada de ${f.nombre}, en ${f.unit}`} value={f.valor} onChange={(e) => cambiar(f.id, e.target.value)} />
              <button className="btn btn-ghost btn-xs" aria-label={`Se terminó ${f.nombre}`} onClick={() => cambiar(f.id, String(f.stock))}>Se terminó</button>
            </li>
          ))}
        </ul>
      </div>
      <div className="modal-footer receta-pie">
        <button className="btn btn-ghost" onClick={onVolver}>← Volver</button>
        <button className="btn btn-ghost" disabled={guardando} onClick={onSinDescontar}>No descontar</button>
        <button className="btn btn-primary" disabled={guardando || !aDescontar.length} onClick={descontar}>Sí, descontar</button>
      </div>
    </>
  );
}
