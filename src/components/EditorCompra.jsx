import { useState } from 'react';
import { validate, purchaseSchema } from '../services/validation';
import { parseImporte, parseCantidad, redondear, pesos } from '../services/dinero';
import { fechaAIso, isoAFecha, formatFecha } from '../services/fechas';
import { guessCategory, buscarEnCatalogo } from '../services/categories';
import { getUserName } from '../services/nombres';

const UNIDADES = ['un', 'kg', 'g', 'L', 'ml'];
const aTexto = (n) => String(n).replace('.', ',');

let ultimaClave = 0;
const fila = (i, miembros) => ({
  clave: ++ultimaClave,
  nombre: i?.nombre || '',
  qty: aTexto(i?.qty ?? 1),
  unit: UNIDADES.includes(i?.unit) ? i.unit : 'un',
  precio: i ? aTexto(i.precio) : '',
  cat: i?.cat,
  consumidores: i?.consumidores?.length ? i.consumidores : miembros
});
const importeDe = (f) => (parseImporte(f.precio) || 0) * (parseCantidad(f.qty) || 0);

/** Alta manual, edición y revisión de una compra. `compra` es null al crear. Montar con `key`. */
export default function EditorCompra({ compra, house, user, onGuardar, onCerrar }) {
  const miembros = house.members;
  const [fecha, setFecha] = useState(fechaAIso(compra?.fecha || formatFecha()));
  const [comercio, setComercio] = useState(compra?.comercio === 'Sin identificar' ? '' : compra?.comercio || '');
  const [quien, setQuien] = useState(compra?.quien || user.uid);
  const [filas, setFilas] = useState(() => (compra?.items?.length ? compra.items.map(i => fila(i, miembros)) : [fila(null, miembros)]));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const revisando = compra?.estado === 'pendiente';
  const suma = redondear(filas.reduce((acc, f) => acc + importeDe(f), 0));
  const totalTicket = compra?.ticket ? compra.total : null;
  const diferencia = totalTicket === null ? 0 : redondear(totalTicket - suma);
  const hayDiferencia = Math.abs(diferencia) > 1;

  const cambiar = (clave, datos) => setFilas(prev => prev.map(f => (f.clave === clave ? { ...f, ...datos } : f)));
  const alternar = (f, uid) => {
    const lista = f.consumidores.includes(uid) ? f.consumidores.filter(u => u !== uid) : [...f.consumidores, uid];
    if (lista.length) cambiar(f.clave, { consumidores: lista });
  };

  const ajustar = () => {
    if (diferencia > 0) {
      setFilas(prev => [...prev, fila({ nombre: 'Diferencia sin identificar', qty: 1, unit: 'un', precio: diferencia }, miembros)]);
    } else {
      setFilas(prev => prev.map(f => ({ ...f, precio: aTexto(redondear((parseImporte(f.precio) || 0) * totalTicket / suma)) })));
    }
  };

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    const datos = {
      fecha: isoAFecha(fecha),
      comercio: comercio.trim(),
      quien,
      items: filas.map(f => ({
        nombre: f.nombre.trim(),
        qty: parseCantidad(f.qty) ?? 0,
        unit: f.unit,
        precio: parseImporte(f.precio) ?? -1,
        cat: f.cat || guessCategory(f.nombre),
        consumidores: f.consumidores,
        shared: miembros.every(m => f.consumidores.includes(m))
      })),
      // El prorrateo de descuentos puede dejar centavos; manda lo que dice el ticket.
      total: totalTicket !== null && !hayDiferencia ? totalTicket : suma,
      estado: 'confirmada',
      ...(compra?.ticket && { ticket: { ...compra.ticket, motivos: [] } })
    };
    try {
      if (suma <= 0) throw new Error('Cargá al menos un producto con precio');
      validate(purchaseSchema, datos);
      setGuardando(true);
      await onGuardar(datos);
      onCerrar();
    } catch (err) {
      setError(err.message);
      setGuardando(false);
    }
  };

  return (
    <div className="modal-overlay open" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <form className="modal" style={{ maxWidth: '680px' }} onSubmit={guardar} role="dialog" aria-modal="true" aria-label="Compra">
        <div className="modal-header">
          <div className="modal-title">{revisando ? '✋ Revisar ticket' : compra ? '✏️ Editar compra' : '🛒 Nueva compra'}</div>
          <button type="button" className="btn-close" onClick={onCerrar} aria-label="Cerrar">×</button>
        </div>
        <div className="modal-body" style={{ padding: '20px' }}>
          {revisando && compra.ticket?.motivos?.length > 0 && (
            <div className="aviso-revision">{compra.ticket.motivos.join('. ')}.</div>
          )}
          <div className="editor-datos">
            <label className="form-label">Fecha
              <input type="date" className="form-input" value={fecha} onChange={e => setFecha(e.target.value)} required />
            </label>
            <label className="form-label">Comercio
              <input className="form-input" value={comercio} onChange={e => setComercio(e.target.value)} maxLength={80} required />
            </label>
            <label className="form-label">¿Quién pagó?
              <select className="form-select" value={quien} onChange={e => setQuien(e.target.value)}>
                {[...new Set([...miembros, quien])].map(uid => <option key={uid} value={uid}>{getUserName(uid, house.membersInfo)}</option>)}
              </select>
            </label>
          </div>

          <div className="card-title mb-8">Productos ({filas.length})</div>
          <datalist id="catalogo-compra">
            {[...new Set(filas.flatMap(f => buscarEnCatalogo(f.nombre, 5).map(p => p.nombre)))].map(n => <option key={n} value={n} />)}
          </datalist>
          <div className="editor-filas">
            {filas.map((f, n) => (
              <div className="ocr-item editor-fila" key={f.clave}>
                <input className="nombre" value={f.nombre} onChange={e => cambiar(f.clave, { nombre: e.target.value, cat: undefined })} placeholder="Producto" aria-label={`Producto ${n + 1}`} list="catalogo-compra" />
                <input className="cantidad" value={f.qty} inputMode="decimal" onChange={e => cambiar(f.clave, { qty: e.target.value })} aria-label={`Cantidad ${n + 1}`} />
                <select value={f.unit} onChange={e => cambiar(f.clave, { unit: e.target.value })} aria-label={`Unidad ${n + 1}`}>
                  {UNIDADES.map(u => <option key={u}>{u}</option>)}
                </select>
                <input className="price" value={f.precio} inputMode="decimal" placeholder="$ c/u" onChange={e => cambiar(f.clave, { precio: e.target.value })} aria-label={`Precio por unidad ${n + 1}`} />
                <span className="importe">{pesos(importeDe(f))}</span>
                <button type="button" className="ocr-del" onClick={() => setFilas(prev => prev.filter(x => x.clave !== f.clave))} aria-label={`Quitar producto ${n + 1}`}>×</button>
                {miembros.length > 1 && (
                  <div className="consumidores">
                    <small>Lo consume:</small>
                    {miembros.map(uid => (
                      <button type="button" key={uid} aria-pressed={f.consumidores.includes(uid)}
                        className={`btn btn-xs ${f.consumidores.includes(uid) ? 'btn-primary' : 'btn-secondary'}`} onClick={() => alternar(f, uid)}>
                        {getUserName(uid, house.membersInfo)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex-between">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilas(prev => [...prev, fila(null, miembros)])}>+ Agregar producto</button>
            <strong>Total: {pesos(suma)}</strong>
          </div>
          {hayDiferencia && (
            <div className="aviso-revision mt-12">
              El ticket dice {pesos(totalTicket)}: {diferencia > 0 ? 'faltan' : 'sobran'} {pesos(Math.abs(diferencia))}.{' '}
              <button type="button" className="btn btn-xs btn-secondary" onClick={ajustar} disabled={suma <= 0 && diferencia < 0}>
                {diferencia > 0 ? 'Agregar la diferencia' : 'Repartir como descuento'}
              </button>
            </div>
          )}
          {error && <div className="aviso-error mt-12" role="alert">{error}</div>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={guardando || !filas.length}>
            {guardando ? 'Guardando…' : revisando ? 'Confirmar compra' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  );
}
