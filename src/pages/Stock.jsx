import { useState } from 'react';
import Heladera from '../components/Heladera';
import Vencimientos from '../components/Vencimientos';
import { emojiProducto } from '../services/emojis';
import { lugarDe, porVencer, textoVencimiento } from '../services/vencimientos';
import { fechaAIso, isoAFecha } from '../services/fechas';
import { validate, productSchema } from '../services/validation';
import { buscarEnCatalogo, normalizarNombre } from '../services/categories';

export default function Stock({ products, onAddProduct, onEditProduct, onDeleteProduct, onConsumeProduct, house, onUpdateCategories, onUpdateHouse, onReponer, onVencimientos }) {
  const [filterCat, setFilterCat] = useState('todos');
  const [busqueda, setBusqueda] = useState('');
  const [vista, setVista] = useState(() => localStorage.getItem('alacena_vista') || 'heladera');
  const [tocado, setTocado] = useState(null);
  const [fotos, setFotos] = useState(null); // { producto } o { producto: null } para varios
  const urgentes = products.filter(p => porVencer(p));
  const producto = products.find(p => p.id === tocado);

  const cambiarVista = (v) => { setVista(v); localStorage.setItem('alacena_vista', v); };
  const sumarALista = async (p) => {
    const yaEsta = Object.values(house.listaCompras || {}).some(i => !i.listo && i.nombre === p.nombre);
    if (!yaEsta) await onUpdateHouse([[['listaCompras', crypto.randomUUID()], { nombre: p.nombre, listo: false, creado: Date.now() }]], '📝 Agregado a la lista');
    setTocado(null);
  };
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [isManageCatsOpen, setIsManageCatsOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const [editProduct, setEditProduct] = useState(null);
  const [editProdName, setEditProdName] = useState('');
  const [editProdCat, setEditProdCat] = useState('');
  const [editProdUnit, setEditProdUnit] = useState('');
  const [editProdMin, setEditProdMin] = useState('1');
  const [editConsumers, setEditConsumers] = useState({});

  // Campos del formulario de nuevo producto
  const [prodName, setProdName] = useState('');
  const [prodCat, setProdCat] = useState('despensa');
  const [prodUnit, setProdUnit] = useState('unidades');
  const [prodStock, setProdStock] = useState('0');
  const [prodMin, setProdMin] = useState('1');
  const [consumers, setConsumers] = useState({});

  // Categorías del hogar (leídas de Firestore o con fallback local)
  const houseCategories = house?.categories || ['lácteos', 'carnes', 'verduras', 'despensa', 'bebidas', 'limpieza', 'perfumería'];
  const categories = ['todos', ...houseCategories];

  // Emojis dinámicos por palabra clave o fallback
  const getCatEmoji = (cat) => {
    const c = cat.toLowerCase();
    if (c === 'todos') return '📦 Todos';
    if (c.includes('lácteo') || c.includes('leche')) return '🥛 ' + cat;
    if (c.includes('carne') || c.includes('milanesa')) return '🥩 ' + cat;
    if (c.includes('verdura') || c.includes('fruta')) return '🥦 ' + cat;
    if (c.includes('despensa') || c.includes('almacen')) return '🧂 ' + cat;
    if (c.includes('bebida') || c.includes('gaseosa')) return '🥤 ' + cat;
    if (c.includes('limpieza')) return '🧹 ' + cat;
    if (c.includes('perfumería') || c.includes('baño') || c.includes('aseo')) return '🧼 ' + cat;
    return '🏷️ ' + cat; // Fallback para categorías custom
  };

  const q = normalizarNombre(busqueda);
  const filteredProducts = products.filter(p =>
    (vista === 'heladera' || filterCat === 'todos' || p.cat === filterCat) && (!q || normalizarNombre(p.nombre).includes(q)));

  // Al elegir un producto del catálogo se completan categoría y unidad.
  const sugerencias = buscarEnCatalogo(prodName, 8);
  const cambiarNombre = (nombre) => {
    setProdName(nombre);
    const exacto = buscarEnCatalogo(nombre, 8).find(p => normalizarNombre(p.nombre) === normalizarNombre(nombre));
    if (!exacto) return;
    if (houseCategories.includes(exacto.cat)) setProdCat(exacto.cat);
    setProdUnit(exacto.unit);
  };

  const handleOpenAddProduct = () => {
    setIsAddProductOpen(true);
    setProdName('');
    setProdCat(houseCategories[0] || 'despensa');
    setProdUnit('unidades');
    setProdStock('0');
    setProdMin('1');
    
    // Inicializar consumidores basados en los miembros reales de la casa
    const initialConsumers = {};
    house.members.forEach(uid => {
      initialConsumers[uid] = true;
    });
    setConsumers(initialConsumers);
  };

  const handleAddProduct = () => {
    if (!prodName.trim()) return;
    
    const consList = Object.keys(consumers).filter(uid => consumers[uid]);

    try {
      validate(productSchema, {
        nombre: prodName.trim(),
        cat: prodCat,
        unit: prodUnit,
        stock: parseFloat(prodStock) || 0,
        minStock: parseFloat(prodMin) || 1,
        consumidores: consList.length > 0 ? consList : house.members
      });
    } catch (e) {
      alert(e.message);
      return;
    }

    onAddProduct({
      nombre: prodName.trim(),
      cat: prodCat,
      unit: prodUnit,
      stock: parseFloat(prodStock) || 0,
      minStock: parseFloat(prodMin) || 1,
      consumidores: consList.length > 0 ? consList : house.members
    });

    setIsAddProductOpen(false);
  };

  const openEditProduct = (p) => {
    setEditProduct(p);
    setEditProdName(p.nombre);
    setEditProdCat(p.cat);
    setEditProdUnit(p.unit);
    setEditProdMin(String(p.minStock || 1));
    const cons = {};
    house.members.forEach(uid => { cons[uid] = p.consumidores?.includes(uid) || false; });
    setEditConsumers(cons);
  };

  const closeEditProduct = () => {
    setEditProduct(null);
  };

  const handleSaveEditProduct = () => {
    if (!editProdName.trim()) return;
    const consList = Object.keys(editConsumers).filter(uid => editConsumers[uid]);

    try {
      validate(productSchema, {
        nombre: editProdName.trim(),
        cat: editProdCat,
        unit: editProdUnit,
        minStock: parseFloat(editProdMin) || 1,
        consumidores: consList.length > 0 ? consList : house.members
      });
    } catch (e) {
      alert(e.message);
      return;
    }

    onEditProduct(editProduct.id, {
      nombre: editProdName.trim(),
      cat: editProdCat,
      unit: editProdUnit,
      minStock: parseFloat(editProdMin) || 1,
      consumidores: consList.length > 0 ? consList : house.members
    });
    closeEditProduct();
  };

  const handleDeleteProductClick = (p) => {
    if (window.confirm(`¿Eliminar "${p.nombre}" del inventario?`)) {
      onDeleteProduct(p.id);
    }
  };

  // Si queda menos que una porción, se consume el resto.
  const porcion = (p) => ({ kg: 0.25, L: 0.25, g: 100, ml: 100 }[p.unit] || 1);
  const handleConsume = (p) => onConsumeProduct(p.id, Math.min(porcion(p), p.stock));

  // Agregar una nueva categoría a la casa
  const handleAddCategory = (e) => {
    e.preventDefault();
    const cleanCatName = newCatName.trim().toLowerCase();
    if (!cleanCatName || houseCategories.includes(cleanCatName)) return;

    const updated = [...houseCategories, cleanCatName];
    if (onUpdateCategories) {
      onUpdateCategories(updated);
    }
    setNewCatName('');
  };

  // Eliminar una categoría
  const handleRemoveCategory = (catToRemove) => {
    const updated = houseCategories.filter(c => c !== catToRemove);
    if (onUpdateCategories) {
      onUpdateCategories(updated);
    }
  };

  return (
    <div className="page active">
      <div className="page-header">
        <div className="page-title">
          Mi heladera
          <small>{products.filter(p => p.stock > 0).length} productos en {house.name}</small>
        </div>
        <div className="flex" style={{ gap: '10px' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setIsManageCatsOpen(true)}>
            ⚙️ Categorías
          </button>
          <button className="btn btn-secondary btn-sm" disabled={!products.length} onClick={() => setFotos({ producto: null })}>
            📷 Vencimientos
          </button>
          <button className="btn btn-primary btn-sm" onClick={handleOpenAddProduct}>
            + Producto
          </button>
        </div>
      </div>

      <input className="form-input mb-12" type="search" placeholder="🔍 Buscar producto" aria-label="Buscar producto" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />

      {urgentes.length > 0 && (
        <div className="aviso-revision">
          ⏰ {urgentes.map(p => `${p.nombre} (${textoVencimiento(p).toLowerCase()})`).join(', ')}
        </div>
      )}
      <div className="toggle-wrap mb-16" style={{ width: 'fit-content' }}>
        <button className={`toggle-btn ${vista === 'heladera' ? 'active' : ''}`} onClick={() => cambiarVista('heladera')}>🧊 Heladera</button>
        <button className={`toggle-btn ${vista === 'tabla' ? 'active' : ''}`} onClick={() => cambiarVista('tabla')}>📋 Lista</button>
      </div>

      {vista === 'heladera' && (products.length === 0
        ? <div className="card importador-texto">La heladera está vacía. Se llena sola cuando cargás un ticket, o agregá productos con "+ Producto".</div>
        : <Heladera products={filteredProducts} categorias={houseCategories} onTocar={(p) => setTocado(p.id)} />)}

      {fotos && <Vencimientos products={products} inicial={fotos.producto} onGuardar={onVencimientos} onCerrar={() => setFotos(null)} />}

      {producto && (
        <div className="modal-overlay open" onClick={(e) => e.target === e.currentTarget && setTocado(null)}>
          <div className="modal ficha" role="dialog" aria-modal="true" aria-label={producto.nombre}>
            <button className="btn-close" onClick={() => setTocado(null)} aria-label="Cerrar">×</button>
            <div className="ficha-emoji" aria-hidden="true">{emojiProducto(producto)}</div>
            <h2>{producto.nombre}</h2>
            <div className="ficha-stock">
              <button aria-label="Quitar" disabled={producto.stock <= 0} onClick={() => handleConsume(producto)}>−</button>
              <strong>{producto.stock > 0 ? `${String(producto.stock).replace('.', ',')} ${producto.unit}` : 'Se terminó'}</strong>
              <button aria-label="Agregar" onClick={() => onReponer(producto.id, porcion(producto))}>+</button>
            </div>
            <div className="ficha-datos">
              <label>Vencimiento {producto.vence && <em>{textoVencimiento(producto)}</em>}
                <span>
                  <input type="date" className="form-input" key={producto.vence} defaultValue={fechaAIso(producto.vence)}
                    onBlur={(e) => { const vence = isoAFecha(e.target.value); if (vence !== (producto.vence || '')) onVencimientos([{ id: producto.id, vence }]); }} />
                  <button className="btn btn-secondary btn-sm" aria-label="Leer vencimiento de una foto" onClick={() => { setFotos({ producto }); setTocado(null); }}>📷</button>
                </span>
              </label>
              <label>Guardado en
                <select className="form-select" value={lugarDe(producto)} onChange={(e) => onEditProduct(producto.id, { nombre: producto.nombre, lugar: e.target.value })}>
                  <option value="heladera">Heladera</option><option value="freezer">Freezer</option><option value="alacena">Alacena</option>
                </select>
              </label>
            </div>
            <div className="ficha-acciones">
              <button className="btn btn-secondary" disabled={producto.stock <= 0} onClick={() => onConsumeProduct(producto.id, producto.stock)}>Se terminó</button>
              <button className="btn btn-secondary" onClick={() => sumarALista(producto)}>📝 A la lista</button>
              <button className="btn btn-ghost" onClick={() => { setTocado(null); openEditProduct(producto); }}>Editar</button>
              <button className="btn btn-ghost" onClick={() => { setTocado(null); handleDeleteProductClick(producto); }}>Eliminar</button>
            </div>
          </div>
        </div>
      )}

      {/* FILTROS DE CATEGORIAS */}
      {vista === 'tabla' && <>
      <div className="flex mb-16" style={{ gap: '8px', flexWrap: 'wrap' }}>
        {categories.map(cat => (
          <button
            key={cat}
            className={`toggle-btn ${filterCat === cat ? 'active' : ''}`}
            onClick={() => setFilterCat(cat)}
          >
            {getCatEmoji(cat)}
          </button>
        ))}
      </div>

      {/* TABLA DE INVENTARIO */}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Categoría</th>
              <th>Stock actual</th>
              <th>Estado</th>
              <th>Consumidores</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filteredProducts.map(p => {
              const pct = Math.min(100, Math.round((p.stock / Math.max(p.minStock, 1)) * 100));
              const statusColor = p.stock <= 0 ? 'red' : p.stock <= p.minStock ? 'orange' : 'green';
              const statusText = p.stock <= 0 ? 'Agotado' : p.stock <= p.minStock ? 'Stock bajo' : 'OK';

              return (
                <tr key={p.id}>
                  <td>
                    <div className="product-name">{p.nombre}</div>
                    <div className="product-cat">{p.unit}</div>
                  </td>
                  <td>
                    <span style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--text3)', fontWeight: 600 }}>
                      {p.cat}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text)' }}>
                      {p.stock} {p.unit === 'unidades' ? 'un' : p.unit}
                    </div>
                    <div className="progress-wrap mt-8" style={{ width: '80px' }}>
                      <div className={`progress-bar ${statusColor}`} style={{ width: `${pct}%` }}></div>
                    </div>
                  </td>
                  <td>
                    <span className={`badge badge-${statusColor}`}>{statusText}</span>
                  </td>
                  <td>
                    <div className="flex" style={{ gap: '4px' }}>
                      {p.consumidores.map(uid => (
                        <span key={uid} className={`badge ${uid === house.owner ? 'badge-blue' : 'badge-purple'}`}>
                          {house.membersInfo[uid]?.name || 'Miembro'}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <div className="flex" style={{ gap: '4px', alignItems: 'center' }}>
                      <button 
                        className="btn btn-xs btn-ghost" 
                        onClick={() => handleConsume(p)}
                        disabled={p.stock <= 0}
                        style={{ opacity: p.stock <= 0 ? 0.4 : 1 }}
                      >
                        - Consumir
                      </button>
                      <button className="btn btn-xs btn-ghost" onClick={() => openEditProduct(p)}>
                        ✏️
                      </button>
                      <button className="btn btn-xs btn-ghost" style={{ color: 'var(--red)' }} onClick={() => handleDeleteProductClick(p)}>
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredProducts.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text3)', padding: '30px' }}>
                  {busqueda ? 'Ningún producto coincide con la búsqueda.' : 'No hay productos en esta categoría. Se agregan solos al cargar tickets.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      </>}

      {/* MODAL: AGREGAR PRODUCTO */}
      <div className={`modal-overlay ${isAddProductOpen ? 'open' : ''}`} onClick={(e) => e.target.classList.contains('modal-overlay') && setIsAddProductOpen(false)}>
        <div className="modal">
          <div className="modal-header">
            <div className="modal-title">📦 Nuevo producto en inventario</div>
            <button className="btn-close" onClick={() => setIsAddProductOpen(false)}>×</button>
          </div>
          <div className="modal-body">
            
            <div className="form-group">
              <label className="form-label">Nombre del producto</label>
              <input 
                className="form-input" 
                placeholder="Ej: Fideos Codito Matarazzo 500g" 
                value={prodName}
                onChange={(e) => cambiarNombre(e.target.value)}
                list="catalogo-stock"
              />
              <datalist id="catalogo-stock">
                {sugerencias.map(p => <option key={p.nombre} value={p.nombre} />)}
              </datalist>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Categoría</label>
                <select className="form-select" value={prodCat} onChange={(e) => setProdCat(e.target.value)}>
                  {houseCategories.map(cat => (
                    <option key={cat} value={cat}>{getCatEmoji(cat)}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Unidad de medida</label>
                <select className="form-select" value={prodUnit} onChange={(e) => setProdUnit(e.target.value)}>
                  <option value="unidades">unidades</option>
                  <option value="kg">kg (kilogramos)</option>
                  <option value="g">g (gramos)</option>
                  <option value="L">L (litros)</option>
                  <option value="ml">ml (mililitros)</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Stock inicial</label>
                <input 
                  className="form-input" 
                  type="number" 
                  step="any"
                  placeholder="0"
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Stock mínimo (umbral de alerta)</label>
                <input 
                  className="form-input" 
                  type="number" 
                  step="any"
                  placeholder="1"
                  value={prodMin}
                  onChange={(e) => setProdMin(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">¿Quiénes lo consumen?</label>
              <div className="flex gap-12" style={{ marginTop: '8px', flexWrap: 'wrap' }}>
                {house.members.map(uid => (
                  <label key={uid} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
                    <input 
                      type="checkbox" 
                      checked={!!consumers[uid]} 
                      onChange={(e) => setConsumers({ ...consumers, [uid]: e.target.checked })} 
                    />
                    {house.membersInfo[uid]?.name || 'Miembro'}
                  </label>
                ))}
              </div>
              <div className="form-hint" style={{ marginTop: '8px' }}>
                Si todos consumen, el costo de este producto en las facturas se dividirá proporcionalmente.
              </div>
            </div>

          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setIsAddProductOpen(false)}>Cancelar</button>
            <button className="btn btn-primary" onClick={handleAddProduct}>Guardar producto</button>
          </div>
        </div>
      </div>

      {/* MODAL: EDITAR PRODUCTO */}
      <div className={`modal-overlay ${editProduct ? 'open' : ''}`} onClick={(e) => e.target.classList.contains('modal-overlay') && closeEditProduct()}>
        <div className="modal">
          <div className="modal-header">
            <div className="modal-title">✏️ Editar producto</div>
            <button className="btn-close" onClick={closeEditProduct}>×</button>
          </div>
          <div className="modal-body">
            <div className="form-group">
              <label className="form-label">Nombre del producto</label>
              <input className="form-input" value={editProdName} onChange={(e) => setEditProdName(e.target.value)} />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Categoría</label>
                <select className="form-select" value={editProdCat} onChange={(e) => setEditProdCat(e.target.value)}>
                  {houseCategories.map(cat => (
                    <option key={cat} value={cat}>{getCatEmoji(cat)}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Unidad de medida</label>
                <select className="form-select" value={editProdUnit} onChange={(e) => setEditProdUnit(e.target.value)}>
                  <option value="unidades">unidades</option>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="L">L</option>
                  <option value="ml">ml</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Stock mínimo (umbral de alerta)</label>
              <input className="form-input" type="number" step="any" value={editProdMin} onChange={(e) => setEditProdMin(e.target.value)} />
            </div>

            <div className="form-group">
              <label className="form-label">¿Quiénes lo consumen?</label>
              <div className="flex gap-12" style={{ marginTop: '8px', flexWrap: 'wrap' }}>
                {house.members.map(uid => (
                  <label key={uid} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={!!editConsumers[uid]}
                      onChange={(e) => setEditConsumers({ ...editConsumers, [uid]: e.target.checked })}
                    />
                    {house.membersInfo[uid]?.name || 'Miembro'}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={closeEditProduct}>Cancelar</button>
            <button className="btn btn-primary" onClick={handleSaveEditProduct}>Guardar cambios</button>
          </div>
        </div>
      </div>

      {/* MODAL: GESTIÓN DE CATEGORÍAS */}
      <div className={`modal-overlay ${isManageCatsOpen ? 'open' : ''}`} onClick={(e) => e.target.classList.contains('modal-overlay') && setIsManageCatsOpen(false)}>
        <div className="modal" style={{ maxWidth: '420px' }}>
          <div className="modal-header">
            <div className="modal-title">⚙️ Administrar Categorías</div>
            <button className="btn-close" onClick={() => setIsManageCatsOpen(false)}>×</button>
          </div>
          <div className="modal-body">
            
            <form onSubmit={handleAddCategory} className="flex mb-16" style={{ gap: '8px' }}>
              <input 
                className="form-input" 
                placeholder="Nueva categoría (ej: helados)" 
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary btn-sm">+</button>
            </form>

            <div style={{ display: 'grid', gap: '8px', maxHeight: '250px', overflowY: 'auto' }}>
              {houseCategories.map(cat => (
                <div 
                  key={cat} 
                  className="flex-between" 
                  style={{ 
                    padding: '8px 12px', 
                    background: 'var(--surface2)', 
                    borderRadius: 'var(--r-sm)',
                    fontSize: '13px'
                  }}
                >
                  <span>{getCatEmoji(cat)}</span>
                  <button 
                    className="ocr-del" 
                    onClick={() => handleRemoveCategory(cat)}
                    title="Eliminar categoría"
                    style={{ fontSize: '14px' }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            
            <div className="form-hint" style={{ marginTop: '12px' }}>
              Nota: Agregar o eliminar categorías se aplicará instantáneamente a todos los miembros de la casa.
            </div>

          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setIsManageCatsOpen(false)}>Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  );
}
