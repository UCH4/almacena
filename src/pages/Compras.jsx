import { useMemo, useState } from 'react';
import ImportadorTickets from '../components/ImportadorTickets';
import EditorCompra from '../components/EditorCompra';
import { normalizarNombre } from '../services/categories';
import { fechaNumero } from '../services/fechas';
import { pesos } from '../services/dinero';
import { getUserName } from '../services/nombres';

const SIN_FILTROS = { texto: '', comercio: '', quien: '', estado: '', desde: '', hasta: '' };
const ESTADOS = { confirmada: ['badge-green', 'Confirmada'], pendiente: ['badge-orange', 'Para revisar'], anulada: ['badge-red', 'Anulada'] };
const isoANumero = (iso) => Number(iso.replace(/-/g, ''));

export default function Compras({ purchases, onGuardarCompra, onDeletePurchase, onViewPurchaseDetail, house, user, importador, modoLocal }) {
  const [filtros, setFiltros] = useState(SIN_FILTROS);
  const [editando, setEditando] = useState(null); // { id } de una compra, o { id: null } para una nueva
  const { membersInfo = {}, members } = house;

  const filtradas = useMemo(() => {
    const q = normalizarNombre(filtros.texto);
    return purchases.filter(c =>
      (!q || normalizarNombre(c.comercio).includes(q) || c.items?.some(i => normalizarNombre(i.nombre).includes(q))) &&
      (!filtros.comercio || c.comercio === filtros.comercio) &&
      (!filtros.quien || c.quien === filtros.quien) &&
      (!filtros.estado || c.estado === filtros.estado) &&
      (!filtros.desde || fechaNumero(c.fecha) >= isoANumero(filtros.desde)) &&
      (!filtros.hasta || fechaNumero(c.fecha) <= isoANumero(filtros.hasta))
    ).sort((a, b) => Number(b.estado === 'pendiente') - Number(a.estado === 'pendiente') || fechaNumero(b.fecha) - fechaNumero(a.fecha));
  }, [purchases, filtros]);

  const comercios = [...new Set(purchases.map(p => p.comercio).filter(Boolean))].sort();
  const hayFiltros = Object.values(filtros).some(Boolean);
  const filtrar = (campo) => (e) => setFiltros(prev => ({ ...prev, [campo]: e.target.value }));
  const compraEditada = editando?.id ? purchases.find(p => p.id === editando.id) : null;

  const anular = (c) => {
    if (window.confirm(`¿Anular ${c.isSettlement ? 'el pago' : 'la compra'} de ${pesos(c.total)}${c.isSettlement ? '' : ` en ${c.comercio}`}? Se corrigen los saldos y el stock.`)) onDeletePurchase(c.id);
  };

  return (
    <div className="page active">
      <div className="page-header">
        <div className="page-title">
          Compras
          <small>Escaneá tickets y consultá el historial</small>
        </div>
      </div>

      <ImportadorTickets
        importador={importador}
        modoLocal={modoLocal}
        onManual={() => setEditando({ id: null })}
        onRevisar={(id) => setEditando({ id })}
      />

      <div className="card mb-16 filtros">
        <input className="form-input buscar" placeholder="🔍 Buscar por comercio o producto" aria-label="Buscar" value={filtros.texto} onChange={filtrar('texto')} />
        <select className="form-select" aria-label="Comercio" value={filtros.comercio} onChange={filtrar('comercio')}>
          <option value="">Todos los comercios</option>
          {comercios.map(c => <option key={c}>{c}</option>)}
        </select>
        {members.length > 1 && (
          <select className="form-select" aria-label="Quién pagó" value={filtros.quien} onChange={filtrar('quien')}>
            <option value="">Todas las personas</option>
            {members.map(uid => <option key={uid} value={uid}>{getUserName(uid, membersInfo)}</option>)}
          </select>
        )}
        <select className="form-select" aria-label="Estado" value={filtros.estado} onChange={filtrar('estado')}>
          <option value="">Todos los estados</option>
          {Object.entries(ESTADOS).map(([k, [, nombre]]) => <option key={k} value={k}>{nombre}</option>)}
        </select>
        <label>Desde <input type="date" className="form-input" value={filtros.desde} onChange={filtrar('desde')} /></label>
        <label>Hasta <input type="date" className="form-input" value={filtros.hasta} onChange={filtrar('hasta')} /></label>
        {hayFiltros && <button className="btn btn-xs btn-ghost" onClick={() => setFiltros(SIN_FILTROS)}>✕ Limpiar</button>}
        <small className="conteo">{filtradas.length} de {purchases.length}</small>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Fecha</th><th>Comercio</th><th>Pagó</th><th>Detalle</th><th>Total</th><th>Estado</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            {filtradas.map(c => {
              const [clase, rotulo] = ESTADOS[c.estado] || ESTADOS.confirmada;
              const editable = c.estado !== 'anulada' && !c.isSettlement;
              return (
                <tr key={c.id}>
                  <td>{c.fecha}</td>
                  <td><div className="product-name">{c.comercio} {c.isSettlement && <span className="badge badge-green">Pago</span>}</div></td>
                  <td><span className={`badge ${c.quien === user.uid ? 'badge-blue' : 'badge-purple'}`}>{getUserName(c.quien, membersInfo)}</span></td>
                  <td>{c.isSettlement ? 'Entre convivientes' : `${c.items.length} ${c.items.length === 1 ? 'ítem' : 'ítems'}`}</td>
                  <td style={{ fontWeight: 600, color: 'var(--text)' }}>{pesos(c.total)}</td>
                  <td><span className={`badge ${clase}`}>{rotulo}</span></td>
                  <td>
                    <div className="flex" style={{ gap: '4px' }}>
                      {c.estado === 'pendiente' && <button className="btn btn-primary btn-xs" onClick={() => setEditando({ id: c.id })}>Revisar</button>}
                      <button className="btn btn-ghost btn-xs" aria-label="Ver detalle" title="Ver detalle" onClick={() => onViewPurchaseDetail(c)}>📋</button>
                      {editable && c.estado !== 'pendiente' && <button className="btn btn-ghost btn-xs" aria-label="Editar" title="Editar" onClick={() => setEditando({ id: c.id })}>✏️</button>}
                      {c.estado !== 'anulada' && <button className="btn btn-ghost btn-xs" aria-label="Anular" title="Anular" onClick={() => anular(c)}>🗑️</button>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtradas.length === 0 && (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', color: 'var(--text2)', padding: '40px' }}>
                  {hayFiltros ? 'No hay compras con esos filtros.' : 'Todavía no hay compras. Escaneá tu primer ticket con los botones de arriba.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editando && (!editando.id || compraEditada) && (
        <EditorCompra
          key={editando.id || 'nueva'}
          compra={compraEditada}
          house={house}
          user={user}
          onGuardar={(datos) => onGuardarCompra(editando.id, datos)}
          onCerrar={() => setEditando(null)}
        />
      )}
    </div>
  );
}
