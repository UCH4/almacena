import { useState } from 'react';
import { gastoDelMes, avance } from '../services/gastos';
import { parseImporte, pesos } from '../services/dinero';
import { CATEGORIAS } from '../data/catalogo';

function Renglon({ nombre, gastado, tope }) {
  const a = avance(gastado, tope);
  return (
    <div className="mb-12">
      <div className="flex-between mb-4">
        <span>{nombre}</span>
        <span>
          {pesos(gastado)}{tope > 0 && ` de ${pesos(tope)}`}
          {a && <strong style={{ color: `var(--${a.color})` }}> · {a.resta >= 0 ? `quedan ${pesos(a.resta)}` : `${pesos(-a.resta)} de más`}</strong>}
        </span>
      </div>
      {a && <div className="progress-wrap"><div className={`progress-bar ${a.color}`} style={{ width: `${Math.min(100, a.pct)}%` }}></div></div>}
    </div>
  );
}

export default function Presupuesto({ purchases, house, mes, onMes, onUpdateHouse }) {
  const [topes, setTopes] = useState(null); // textos en edición; null si se está viendo
  const [error, setError] = useState('');
  const { total, porCategoria } = gastoDelMes(purchases, mes);
  const presupuesto = house.presupuesto || { total: 0, porCategoria: {} };
  const categorias = [...new Set([...(house.categories || CATEGORIAS), ...Object.keys(porCategoria)])];
  const visibles = categorias
    .filter(c => porCategoria[c] > 0 || presupuesto.porCategoria?.[c] > 0)
    .sort((a, b) => (porCategoria[b] || 0) - (porCategoria[a] || 0));

  const editar = () => setTopes(Object.fromEntries(
    [['total', presupuesto.total], ...categorias.map(c => [`cat:${c}`, presupuesto.porCategoria?.[c]])].map(([k, v]) => [k, v ? String(v).replace('.', ',') : ''])
  ));

  const guardar = async (e) => {
    e.preventDefault();
    const montos = Object.entries(topes).map(([k, v]) => [k, v.trim() ? parseImporte(v) : 0]);
    if (montos.some(([, v]) => !(v >= 0))) {
      setError('Revisá los montos: usá solo números, por ejemplo 250.000');
      return;
    }
    setError('');
    const nuevo = {
      total: montos.find(([k]) => k === 'total')[1],
      porCategoria: Object.fromEntries(montos.filter(([k, v]) => k !== 'total' && v > 0).map(([k, v]) => [k.slice(4), v]))
    };
    if (await onUpdateHouse([[['presupuesto'], nuevo]], '✅ Presupuesto guardado')) setTopes(null);
  };

  const campo = (clave, nombre) => (
    <label className="form-label" key={clave}>{nombre}
      <input className="form-input" inputMode="decimal" placeholder="Sin tope" value={topes[clave]} onChange={e => setTopes({ ...topes, [clave]: e.target.value })} />
    </label>
  );

  return (
    <section className="card mb-20 presupuesto" aria-label="Presupuesto">
      <div className="flex-between mb-16">
        <div className="card-title">🎯 Gasto y presupuesto</div>
        <div className="flex" style={{ gap: '8px' }}>
          <input type="month" className="form-input" aria-label="Mes" value={mes} onChange={e => e.target.value && onMes(e.target.value)} />
          {!topes && <button className="btn btn-ghost btn-sm" onClick={editar}>✏️ Presupuesto</button>}
        </div>
      </div>
      {topes ? (
        <form onSubmit={guardar}>
          <div className="editor-datos">
            {campo('total', 'Total por mes')}
            {categorias.map(c => campo(`cat:${c}`, c))}
          </div>
          {error && <div className="aviso-error mb-12" role="alert">{error}</div>}
          <button className="btn btn-primary btn-sm">Guardar</button>{' '}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTopes(null)}>Cancelar</button>
        </form>
      ) : (
        <>
          <Renglon nombre={<strong>Total del mes</strong>} gastado={total} tope={presupuesto.total} />
          {visibles.map(c => <Renglon key={c} nombre={c} gastado={porCategoria[c] || 0} tope={presupuesto.porCategoria?.[c]} />)}
        </>
      )}
    </section>
  );
}
