import { useRef, useState } from 'react';
import { detectarVencimiento, emparejar } from '../services/vencimientos';
import { fechaAIso, isoAFecha } from '../services/fechas';

/** Lee vencimientos de fotos. Siempre se confirma: una fecha mal leída puede hacer daño. */
export default function Vencimientos({ products, inicial, onGuardar, onCerrar }) {
  const [filas, setFilas] = useState([]);
  const [paso, setPaso] = useState('');
  const [error, setError] = useState('');
  const camara = useRef(null);
  const archivos = useRef(null);

  const cambiar = (id, datos) => setFilas(prev => prev.map(f => (f.id === id ? { ...f, ...datos } : f)));

  const leer = async (e) => {
    const fotos = Array.from(e.target.files);
    e.target.value = '';
    setError('');
    const fallas = [];
    for (const [n, foto] of fotos.entries()) {
      setPaso(`Leyendo foto ${n + 1} de ${fotos.length}…`);
      try {
        const { leerEnvases } = await import('../services/receipts/leerArchivo');
        const leidos = await leerEnvases(foto);
        const vista = URL.createObjectURL(foto);
        setFilas(prev => [...prev, ...leidos.map(l => ({
          id: crypto.randomUUID(),
          vista,
          leido: l.nombre,
          productoId: inicial?.id || emparejar(l.nombre, products)?.id || '',
          iso: fechaAIso(detectarVencimiento(l.fecha))
        }))]);
      } catch (err) {
        fallas.push(err.message);
      }
    }
    setPaso('');
    if (fallas.length) setError([...new Set(fallas)].join(' '));
  };

  const listas = filas.filter(f => f.productoId && f.iso);
  const guardar = async () => {
    setPaso('Guardando…');
    await onGuardar(listas.map(f => ({ id: f.productoId, vence: isoAFecha(f.iso) })));
    onCerrar();
  };

  return (
    <div className="modal-overlay open">
      <div className="modal" role="dialog" aria-modal="true" aria-label="Vencimientos">
        <div className="modal-header">
          <div className="modal-title">📅 Vencimientos{inicial && ` · ${inicial.nombre}`}</div>
          <button className="btn-close" onClick={onCerrar} aria-label="Cerrar">×</button>
        </div>
        <div className="modal-body">
          <p className="importador-texto">Sacale una foto de cerca a la fecha de cada envase. Podés elegir varias. Después revisá que coincida con lo impreso.</p>
          <div className="importador-botones">
            <button className="btn btn-primary" disabled={!!paso} onClick={() => camara.current.click()}>📷 Sacar foto</button>
            <button className="btn btn-secondary" disabled={!!paso} onClick={() => archivos.current.click()}>🖼️ Elegir fotos</button>
          </div>
          <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={leer} />
          <input ref={archivos} id="fotos-vencimiento" type="file" accept="image/*" multiple hidden onChange={leer} />
          {paso && <p className="importador-nota" role="status">{paso}</p>}
          {error && <div className="aviso-error mt-12" role="alert">{error}</div>}
          {filas.map(f => (
            <div key={f.id} className="fila-vencimiento">
              <img src={f.vista} alt="Foto del envase" />
              <div>
                {f.leido && <small>Leído: {f.leido}</small>}
                <select className="form-select" aria-label="Producto" value={f.productoId} onChange={e => cambiar(f.id, { productoId: e.target.value })}>
                  <option value="">Elegí el producto…</option>
                  {products.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
                <input type="date" className="form-input" aria-label="Fecha de vencimiento" value={f.iso} onChange={e => cambiar(f.id, { iso: e.target.value })} />
                {!f.iso && <small className="motivo">No se leyó la fecha: escribila o sacá otra foto.</small>}
              </div>
              <button className="ocr-del" aria-label="Quitar" onClick={() => setFilas(prev => prev.filter(x => x.id !== f.id))}>×</button>
            </div>
          ))}
        </div>
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onCerrar}>Cancelar</button>
          <button className="btn btn-primary" disabled={!listas.length || !!paso} onClick={guardar}>Guardar {listas.length || ''}</button>
        </div>
      </div>
    </div>
  );
}
