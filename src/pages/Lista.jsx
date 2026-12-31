import { useMemo, useState } from 'react';
import { buscarEnCatalogo, normalizarNombre } from '../services/categories';
import { pesos } from '../services/dinero';
import { calcularPrecios, precioPara } from '../services/precios';

/** "Más barato en Día: $1.700" si hay para comparar; si no, el último precio pagado. */
function textoDePrecio(p) {
  if (!p) return '';
  const { precio, comercio } = p.comercios.length > 1 ? p.comercios[0] : p.ultimo;
  const valor = `${pesos(precio)}${p.unidad === 'un' ? '' : ` / ${p.unidad}`}`;
  return p.comercios.length > 1 ? `Más barato en ${comercio}: ${valor}` : `Última vez: ${valor} en ${comercio}`;
}

/** Lista del súper compartida. Cada ítem es un campo propio, así dos personas pueden tildar a la vez. */
export default function Lista({ house, products, purchases, onUpdateHouse, showToast }) {
  const [nombre, setNombre] = useState('');
  const precios = useMemo(() => calcularPrecios(purchases, house.preciosIguales), [purchases, house.preciosIguales]);
  const items = Object.entries(house.listaCompras || {})
    .map(([id, i]) => ({ id, ...i }))
    .sort((a, b) => Number(a.listo) - Number(b.listo) || a.creado - b.creado);
  const yaEsta = (n) => items.some(i => !i.listo && normalizarNombre(i.nombre) === normalizarNombre(n));
  const faltantes = products.filter(p => p.stock <= p.minStock && !yaEsta(p.nombre));
  const pendientes = items.filter(i => !i.listo);
  const listos = items.filter(i => i.listo);

  const agregar = (nombres) => {
    const nuevos = nombres.map(n => n.trim().slice(0, 100)).filter(n => n && !yaEsta(n));
    if (!nuevos.length) return;
    onUpdateHouse(nuevos.map((n, i) => [['listaCompras', crypto.randomUUID()], { nombre: n, listo: false, creado: Date.now() + i }]));
  };

  const enviar = (e) => {
    e.preventDefault();
    if (yaEsta(nombre)) showToast('Ya está en la lista', 'info');
    agregar([nombre]);
    setNombre('');
  };

  const compartir = async () => {
    const text = pendientes.map(i => `• ${i.nombre}`).join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'Lista de compras', text });
      else {
        await navigator.clipboard.writeText(text);
        showToast('📋 Lista copiada', 'success');
      }
    } catch (e) {
      if (e.name !== 'AbortError') showToast('❌ No se pudo compartir', 'error');
    }
  };

  return (
    <div className="page active">
      <div className="page-header">
        <div className="page-title">Lista de compras<small>{pendientes.length ? `Faltan ${pendientes.length}` : 'Nada pendiente'}</small></div>
        {pendientes.length > 0 && <button className="btn btn-ghost btn-sm" onClick={compartir}>📤 Compartir</button>}
      </div>

      <form className="flex mb-16" style={{ gap: '8px' }} onSubmit={enviar}>
        <input className="form-input" value={nombre} onChange={e => setNombre(e.target.value)} placeholder="¿Qué falta?" aria-label="Producto para agregar" list="catalogo-lista" />
        <datalist id="catalogo-lista">{buscarEnCatalogo(nombre, 8).map(p => <option key={p.nombre} value={p.nombre} />)}</datalist>
        <button className="btn btn-primary" disabled={!nombre.trim()}>Agregar</button>
      </form>

      {faltantes.length > 0 && (
        <div className="card mb-16">
          <div className="flex-between mb-12">
            <div className="card-title">Se están terminando</div>
            {faltantes.length > 1 && <button className="btn btn-ghost btn-xs" onClick={() => agregar(faltantes.map(p => p.nombre))}>Agregar todos</button>}
          </div>
          <div className="sugerencias">
            {faltantes.map(p => <button key={p.id} className="btn btn-secondary btn-xs" onClick={() => agregar([p.nombre])}>+ {p.nombre}</button>)}
          </div>
        </div>
      )}

      <div className="card">
        {items.length === 0 && <p style={{ color: 'var(--text2)' }}>La lista está vacía. Agregá algo arriba.</p>}
        {items.map(i => (
          <div key={i.id} className={`item-lista ${i.listo ? 'listo' : ''}`}>
            <label>
              <input type="checkbox" checked={i.listo} onChange={() => onUpdateHouse([[['listaCompras', i.id, 'listo'], !i.listo]])} />
              <span>{i.nombre}<small>{!i.listo && textoDePrecio(precioPara(i.nombre, precios, house.preciosIguales))}</small></span>
            </label>
            <button className="ocr-del" aria-label={`Quitar ${i.nombre}`} onClick={() => onUpdateHouse([[['listaCompras', i.id], undefined]])}>×</button>
          </div>
        ))}
        {listos.length > 0 && (
          <button className="btn btn-ghost btn-xs mt-12" onClick={() => onUpdateHouse(listos.map(i => [['listaCompras', i.id], undefined]))}>
            Quitar los tildados ({listos.length})
          </button>
        )}
      </div>
    </div>
  );
}
