import { useMemo, useState } from 'react';
import { normalizarNombre } from '../services/categories';
import { pesos } from '../services/dinero';
import { calcularPrecios, cambioDeCanasta, porcentaje } from '../services/precios';

const conUnidad = (precio, unidad) => `${pesos(precio)}${unidad === 'un' ? '' : ` / ${unidad}`}`;

function Cambio({ valor }) {
  if (valor === null) return <span className="cambio">1 compra</span>;
  if (Math.abs(valor) < 0.005) return <span className="cambio">igual</span>;
  return <span className={`cambio ${valor > 0 ? 'sube' : 'baja'}`}>{valor > 0 ? '▲' : '▼'} {porcentaje(valor)}</span>;
}

export default function Precios({ house, purchases, onUpdateHouse }) {
  const [busqueda, setBusqueda] = useState('');
  const [abierto, setAbierto] = useState(null);
  const precios = useMemo(() => calcularPrecios(purchases, house.preciosIguales), [purchases, house.preciosIguales]);
  const canasta = cambioDeCanasta(precios);
  const ahorros = precios.filter(p => p.ahorro >= 0.03).sort((a, b) => b.ahorro - a.ahorro).slice(0, 3);
  const visibles = precios.filter(p => normalizarNombre(p.nombre).includes(normalizarNombre(busqueda)));

  const unir = (p, clave) => {
    if (!clave) return;
    onUpdateHouse([[['preciosIguales', p.clave], clave]], '🔗 Unidos: ahora se comparan juntos');
    setAbierto(clave);
  };
  const separar = (p) => onUpdateHouse(p.unidos.map(k => [['preciosIguales', k], undefined]), 'Separados');

  return (
    <div className="page active">
      <div className="page-header"><div className="page-title">Precios<small>Lo que pagaste, con los descuentos incluidos</small></div></div>

      {canasta && (
        <div className="card mb-16 canasta">
          <strong className={canasta.cambio > 0 ? 'sube' : 'baja'}>{porcentaje(canasta.cambio)}</strong>
          <span>cambió lo que ustedes compran respecto de hace uno o dos meses, según {canasta.productos} productos.</span>
        </div>
      )}

      {ahorros.length > 0 && (
        <div className="card mb-16">
          <div className="card-title mb-8">Dónde te conviene</div>
          {ahorros.map(p => (
            <p key={p.clave} className="conviene">
              <strong>{p.nombre}</strong>: {conUnidad(p.comercios[0].precio, p.unidad)} en {p.comercios[0].comercio}, un {Math.round(p.ahorro * 100)} % menos que en {p.comercios.at(-1).comercio}.
            </p>
          ))}
          <small className="importador-nota">Compara precios de los últimos 45 días. Pueden haber cambiado.</small>
        </div>
      )}

      {precios.length > 0 && <input className="form-input mb-16" type="search" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="🔍 Buscar producto" aria-label="Buscar precio" />}

      <div className="card">
        {precios.length === 0 && <p className="importador-texto">Todavía no hay precios. Aparecen solos cuando cargás compras con productos.</p>}
        {precios.length > 0 && visibles.length === 0 && <p className="importador-texto">No compraste nada con ese nombre.</p>}
        {visibles.slice(0, 100).map(p => (
          <div key={p.clave} className="precio">
            <button aria-expanded={abierto === p.clave} onClick={() => setAbierto(abierto === p.clave ? null : p.clave)}>
              <span><strong>{p.nombre}</strong><small>{p.ultimo.comercio} · {p.ultimo.fecha}</small></span>
              <span><strong>{conUnidad(p.ultimo.precio, p.unidad)}</strong><Cambio valor={p.cambio} /></span>
            </button>
            {abierto === p.clave && (
              <div className="precio-detalle">
                <ul>
                  {p.compras.slice(0, 8).map((c, n) => <li key={n}><span>{c.fecha} · {c.comercio}</span><span>{conUnidad(c.precio, p.unidad)}</span></li>)}
                </ul>
                <label>¿Figura con otro nombre en otro súper?
                  <select className="form-select" value="" onChange={e => unir(p, e.target.value)}>
                    <option value="">Unir con…</option>
                    {precios.filter(o => o.clave !== p.clave && o.unidad === p.unidad).map(o => <option key={o.clave} value={o.clave}>{o.nombre}</option>)}
                  </select>
                </label>
                {p.unidos.some(k => house.preciosIguales?.[k]) && <button className="btn btn-ghost btn-xs mt-12" onClick={() => separar(p)}>Separar los unidos</button>}
              </div>
            )}
          </div>
        ))}
        {visibles.length > 100 && <p className="importador-nota mt-12">Se muestran 100 de {visibles.length}. Buscá por nombre para ver otros.</p>}
      </div>
    </div>
  );
}
