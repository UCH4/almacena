import { useEffect, useState } from 'react';
import { emojiProducto } from '../services/emojis';
import { diasParaVencer, lugarDe, textoVencimiento } from '../services/vencimientos';

const NOMBRES = { despensa: 'Almacén', limpieza: 'Limpieza', perfumería: 'Baño' };
const cantidad = (p) => `${String(p.stock).replace('.', ',')}${p.unit === 'unidades' ? '' : ` ${p.unit}`}`;
/** Cuántos se dibujan: hasta tres, para que se note si hay mucho o poco. */
const apilados = (p) => (p.unit === 'unidades' ? Math.min(3, Math.max(1, Math.ceil(p.stock))) : 1);

function Producto({ p, onTocar }) {
  const dias = p.stock > 0 ? diasParaVencer(p) : null;
  const estado = p.stock <= 0 ? 'agotado' : dias !== null && dias < 0 ? 'vencido' : dias !== null && dias <= 3 ? 'vence' : p.stock <= p.minStock ? 'poco' : '';
  const etiqueta = estado === 'agotado' ? 'Falta' : cantidad(p);
  return (
    <button className={`producto ${estado}`} onClick={() => onTocar(p)}
      aria-label={[p.nombre, etiqueta, estado === 'poco' && 'queda poco', p.stock > 0 && textoVencimiento(p)].filter(Boolean).join(', ')}>
      {dias !== null && dias <= 3 && <span className="producto-vence">{dias < 0 ? 'Vencido' : dias === 0 ? 'Hoy' : `${dias} d`}</span>}
      <span className="producto-emoji" aria-hidden="true">
        {Array.from({ length: apilados(p) }, (_, i) => <span key={i}>{emojiProducto(p)}</span>)}
      </span>
      <span className="producto-cantidad">{etiqueta}</span>
      <span className="producto-nombre">{p.nombre}</span>
    </button>
  );
}

function Estante({ titulo, productos, onTocar, clase = '' }) {
  return (
    <div className={`estante ${clase}`}>
      <span className="estante-nombre">{titulo}</span>
      <div className="estante-productos">
        {productos.map(p => <Producto key={p.id} p={p} onTocar={onTocar} />)}
        {productos.length === 0 && <span className="estante-vacio">Vacío</span>}
      </div>
    </div>
  );
}

/** El stock como una heladera que se abre, con freezer y puerta, y una alacena al lado. */
export default function Heladera({ products, categorias, onTocar }) {
  const [abierta, setAbierta] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAbierta(true), 350);
    return () => clearTimeout(t);
  }, []);

  const urgencia = (p) => (p.stock > 0 ? diasParaVencer(p) ?? 9999 : 99999);
  const de = (lugar, filtro = () => true) => products.filter(p => lugarDe(p) === lugar && filtro(p)).sort((a, b) => urgencia(a) - urgencia(b));
  const secas = [...new Set([...categorias, ...products.map(p => p.cat)])]
    .filter(c => NOMBRES[c] || de('alacena', p => p.cat === c).length);
  const estantes = ['lácteos', 'carnes', 'verduras', 'bebidas'];

  return (
    <div className="cocina">
      <section className={`heladera ${abierta ? 'abierta' : ''}`} aria-label="Heladera">
        <div className="heladera-interior" inert={!abierta}>
          <Estante titulo="❄️ Freezer" clase="freezer" productos={de('freezer')} onTocar={onTocar} />
          <div className="heladera-luz" aria-hidden="true"></div>
          <Estante titulo="Lácteos y más" productos={de('heladera', p => p.cat === 'lácteos' || !estantes.includes(p.cat))} onTocar={onTocar} />
          <Estante titulo="Carnes" productos={de('heladera', p => p.cat === 'carnes')} onTocar={onTocar} />
          <Estante titulo="Frutas y verduras" clase="cajon" productos={de('heladera', p => p.cat === 'verduras')} onTocar={onTocar} />
        </div>
        <div className="heladera-puerta" inert={!abierta}>
          <Estante titulo="Puerta" clase="balcon" productos={de('heladera', p => p.cat === 'bebidas')} onTocar={onTocar} />
          <button className="heladera-cerrar" onClick={() => setAbierta(false)}>Cerrar puerta</button>
        </div>
        <button className="heladera-tapa" onClick={() => setAbierta(true)} aria-label="Abrir la heladera" tabIndex={abierta ? -1 : 0} aria-hidden={abierta}>
          <span className="tapa-freezer"></span><span className="tapa-manija"></span>
          <span className="imanes"><span>🍋</span><span>🧉</span><span>⭐</span></span>
        </button>
      </section>
      <section className="alacena" aria-label="Alacena">
        {secas.map(cat => <Estante key={cat} titulo={NOMBRES[cat] || cat} productos={de('alacena', p => p.cat === cat)} onTocar={onTocar} />)}
      </section>
    </div>
  );
}
