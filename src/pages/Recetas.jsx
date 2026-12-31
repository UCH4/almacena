import { useMemo, useState } from 'react';
import { suggestRecipes, generateMealPlan } from '../services/gemini';
import CierreReceta from '../components/CierreReceta';
import { iaDisponible } from '../services/workerClient';
import {
  ACTIVIDADES, MOMENTOS, DIETAS, GRUPOS, preferenciasDe, sugerir, armarPlan, armarTanda, consejoDePlato, productosUsados, rompeDieta, normalizarReceta
} from '../services/recetas';

const COLORES = ['var(--green)', 'var(--accent2)', 'var(--yellow)'];
const numero = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const medida = (i) => (i.cantidad ? `${numero(i.cantidad)} ${i.unidad === 'un' ? (i.cantidad === 1 ? 'unidad' : 'unidades') : i.unidad}` : '');

function Plato({ plato, chico }) {
  const [v, p] = plato;
  return (
    <div className={`plato ${chico ? 'chico' : ''}`} role="img" aria-label={GRUPOS.map(([n], i) => `${n} ${plato[i]}%`).join(', ')}
      style={{ background: `conic-gradient(${COLORES[0]} 0 ${v}%, ${COLORES[1]} 0 ${v + p}%, ${COLORES[2]} 0)` }}></div>
  );
}

function Personas({ personas, onCambiar }) {
  return (
    <span className="personas">
      <button className="btn btn-ghost btn-xs" aria-label="Menos personas" disabled={personas <= 1} onClick={() => onCambiar(personas - 1)}>−</button>
      {personas} {personas === 1 ? 'persona' : 'personas'}
      <button className="btn btn-ghost btn-xs" aria-label="Más personas" disabled={personas >= 12} onClick={() => onCambiar(personas + 1)}>+</button>
    </span>
  );
}

function Detalle({ receta, actividad, personas, onPersonas, onCerrar, onFaltantes, onCocinar }) {
  const [hechos, setHechos] = useState([]);
  const [terminada, setTerminada] = useState(false);
  const usados = productosUsados(receta);
  const comprar = [...receta.faltan, ...receta.noAlcanzan];

  return (
    <div className="modal-overlay open" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="modal receta" role="dialog" aria-modal="true" aria-label={receta.nombre}>
        <div className="modal-header">
          <div className="modal-title">{receta.nombre}</div>
          <button className="btn-close" onClick={onCerrar} aria-label="Cerrar">×</button>
        </div>
        {terminada ? (
          <CierreReceta usados={usados} onVolver={() => setTerminada(false)} onDescontar={onCocinar} onSinDescontar={onCerrar} />
        ) : <>
        <div className="modal-body">
          <div className="receta-portada">
            <span aria-hidden="true">{receta.emoji}</span>
            <p>{receta.dificultad}{receta.ia && ' · idea de la IA'}</p>
          </div>
          <dl className="rendimiento">
            <div><dt>Trabajo</dt><dd>{receta.activos} min</dd><small>{receta.minutos ? `${receta.minutos} en total` : ''}</small></div>
            <div><dt>Rinde</dt><dd>{receta.rinde} {receta.rinde === 1 ? 'porción' : 'porciones'}</dd><small>{receta.dias > 1 ? `${receta.dias} días` : 'para hoy'}</small></div>
            <div><dt>Dura</dt><dd>{receta.dura} {receta.dura === 1 ? 'día' : 'días'}</dd><small>{receta.freezer ? 'o al freezer' : 'en heladera'}</small></div>
          </dl>
          {receta.dias > 1 && <p className="importador-nota mb-16">Guardala tapada en la heladera apenas se entibie, antes de 2 horas, y recalentá solo lo que vayas a comer.</p>}

          {receta.plato && (
            <div className="receta-plato">
              <Plato plato={receta.plato} />
              <div>
                {GRUPOS.map(([nombre], i) => <div key={nombre}><i style={{ background: COLORES[i] }}></i>{nombre} <strong>{receta.plato[i]}%</strong></div>)}
                <p>{consejoDePlato(receta.plato, actividad)}</p>
              </div>
            </div>
          )}

          <div className="receta-para">
            <div className="card-title">Qué necesitás para</div>
            <Personas personas={personas} onCambiar={onPersonas} />
          </div>
          <ul className="receta-ingredientes">
            {receta.ingredientes.map((i, n) => (
              <li key={n} className={!i.producto ? 'falta' : i.noAlcanza ? 'poco' : 'hay'}>
                <span>{!i.producto ? '○' : i.noAlcanza ? '◐' : '✓'} {i.nombre}</span>
                <span>{medida(i)}{!i.producto ? ' · falta' : i.noAlcanza && ` · tenés ${numero(i.producto.stock)} ${i.producto.unit}`}</span>
              </li>
            ))}
          </ul>
          {comprar.length > 0 && <button className="btn btn-ghost btn-sm mb-16" onClick={() => onFaltantes(comprar)}>📝 Sumar lo que falta a la lista</button>}

          <div className="card-title mb-8">Preparación</div>
          <ol className="receta-pasos">
            {receta.pasos.map((paso, n) => (
              <li key={n} className={hechos.includes(n) ? 'hecho' : ''}>
                <button aria-pressed={hechos.includes(n)} onClick={() => setHechos(h => (h.includes(n) ? h.filter(x => x !== n) : [...h, n]))}>
                  <b>{hechos.includes(n) ? '✓' : n + 1}</b><span>{paso}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="modal-footer receta-pie">
          <button className="btn btn-primary" onClick={() => (usados.length ? setTerminada(true) : onCerrar())}>✓ Terminé de cocinar</button>
        </div>
        </>}
      </div>
    </div>
  );
}

export default function Recetas({ products, onConsumeMultiple, showToast, house, user, onUpdateMealPlan, onUpdateHouse, onGuardarAlimentacion }) {
  const [vista, setVista] = useState('recetas');
  const [personas, setPersonas] = useState(house.members.length);
  const [abierta, setAbierta] = useState(null);
  const [deIA, setDeIA] = useState([]);
  const [cargando, setCargando] = useState(false);
  const preferencias = useMemo(() => preferenciasDe(user), [user]);
  const { actividad, dietas, momento, dias } = preferencias;
  const conIA = iaDisponible();

  const recetas = useMemo(
    () => [...sugerir(products, preferencias, personas, deIA), ...sugerir(products, preferencias, personas)],
    [products, preferencias, personas, deIA]
  );
  const receta = recetas.find(r => r.id === abierta);
  const tanda = armarTanda(recetas, dias);

  const cambiar = (datos) => { setDeIA([]); onGuardarAlimentacion({ ...preferencias, ...datos }); };
  const alternarDieta = (d) => cambiar({ dietas: dietas.includes(d) ? dietas.filter(x => x !== d) : [...dietas, d] });

  const conCarga = async (accion) => {
    setCargando(true);
    try {
      await accion();
    } catch (e) {
      showToast(`⚠️ ${e.message}`, 'error');
    }
    setCargando(false);
  };

  const pedirRecetas = () => conCarga(async () => {
    const nuevas = (await suggestRecipes(products, preferencias, personas)).map((r, i) => normalizarReceta({ ...r, id: undefined }, i)).filter(Boolean)
      .filter(r => ![r.nombre, ...r.ingredientes.map(i => i.nombre)].some(t => rompeDieta(t, dietas)));
    if (!nuevas.length) throw new Error('Ninguna idea de la IA sirvió para tus preferencias. Probá con las recetas de abajo.');
    setDeIA(nuevas);
  });

  const guardarPlan = async (plan) => { if (await onUpdateMealPlan(plan)) showToast('📅 Plan semanal guardado', 'success'); };

  const sumarFaltantes = async (nombres) => {
    const pendientes = new Set(Object.values(house.listaCompras || {}).filter(i => !i.listo).map(i => i.nombre.toLowerCase()));
    const nuevos = nombres.filter(n => !pendientes.has(n.toLowerCase()));
    if (!nuevos.length) return showToast('Ya estaban en la lista', 'info');
    await onUpdateHouse(nuevos.map((nombre, i) => [['listaCompras', crypto.randomUUID()], { nombre, listo: false, creado: Date.now() + i }]), '📝 Agregado a la lista');
  };

  const cocinar = async (usados) => {
    if (await onConsumeMultiple(usados)) setAbierta(null);
  };

  return (
    <div className="page active">
      <div className="page-header">
        <div className="page-title">¿Qué cocinamos?<small>Según lo que hay en casa y tu día</small></div>
        <div className="toggle-wrap">
          <button className={`toggle-btn ${vista === 'recetas' ? 'active' : ''}`} onClick={() => setVista('recetas')}>Recetas</button>
          <button className={`toggle-btn ${vista === 'plan' ? 'active' : ''}`} onClick={() => setVista('plan')}>Plan semanal</button>
        </div>
      </div>

      <section className="card mb-20 comer" aria-label="Tus preferencias">
        <div className="card-title mb-8">¿Cómo viene tu semana?</div>
        <div className="opciones momentos mb-20">
          {Object.entries(MOMENTOS).map(([k, m]) => (
            <button key={k} className={`opcion ${momento === k ? 'elegida' : ''}`} aria-pressed={momento === k} onClick={() => cambiar({ momento: k, dias: m.dias })}>
              <span aria-hidden="true">{m.icono}</span><strong>{m.nombre}</strong><small>{m.detalle}</small>
            </button>
          ))}
        </div>
        <div className="comer-actividad">
          <div>
            <div className="card-title mb-8">Tu actividad física</div>
            <div className="opciones">
              {Object.entries(ACTIVIDADES).map(([k, a]) => (
                <button key={k} className={`opcion ${actividad === k ? 'elegida' : ''}`} aria-pressed={actividad === k} onClick={() => cambiar({ actividad: k })}>
                  <span aria-hidden="true">{a.icono}</span><strong>{a.nombre}</strong><small>{a.detalle}</small>
                </button>
              ))}
            </div>
          </div>
          <div className="comer-plato">
            <Plato plato={ACTIVIDADES[actividad].plato} />
            <small>{GRUPOS.map(([n], i) => <span key={n}><i style={{ background: COLORES[i] }}></i>{n} {ACTIVIDADES[actividad].plato[i]}%</span>)}</small>
          </div>
        </div>
        <div className="sugerencias mt-16">
          {Object.entries(DIETAS).map(([k, n]) => (
            <button key={k} className={`toggle-btn ${dietas.includes(k) ? 'active' : ''}`} aria-pressed={dietas.includes(k)} onClick={() => alternarDieta(k)}>{n}</button>
          ))}
          <label className="personas">Que alcance
            <select className="form-select" value={dias} onChange={(e) => cambiar({ dias: Number(e.target.value) })}>
              <option value={1}>1 día</option><option value={2}>2 días</option><option value={3}>3 días</option>
            </select>
          </label>
          <Personas personas={personas} onCambiar={setPersonas} />
        </div>
        <p className="importador-nota">
          Es una guía general, no reemplaza a un profesional de nutrición.
          {dietas.includes('sin-tacc') && ' Si hay celiaquía, verificá el logo Sin TACC en cada envase.'}
        </p>
      </section>

      {vista === 'recetas' ? (
        <>
          {conIA && <button className="btn btn-secondary mb-16" onClick={pedirRecetas} disabled={cargando}>{cargando ? 'Pensando recetas…' : '✨ Pedir ideas nuevas a la IA'}</button>}
          {tanda && (
            <div className="tanda mb-16">
              <strong>Cocinás una vez, comés {dias} días</strong>
              <p>
                {tanda.recetas.map((r, i) => <span key={r.id}>{i > 0 && ' y '}<button onClick={() => setAbierta(r.id)}>{r.emoji} {r.nombre}</button></span>)} resuelven almuerzo y cena:{' '}
                <b>{tanda.porciones} porciones con {tanda.activos} min de trabajo</b>, unos {tanda.porDia} min por día.
              </p>
            </div>
          )}
          <div className="recetas">
            {recetas.map(r => (
              <button className="receta-tarjeta" key={r.id} onClick={() => setAbierta(r.id)}>
                <span className="receta-emoji" aria-hidden="true">{r.emoji}</span>
                <span className="receta-datos">
                  <strong>{r.nombre}</strong>
                  <small>{r.ia && '✨ IA · '}{r.activos} min de trabajo · rinde {r.rinde} · dura {r.dura} d</small>
                  {r.aprovecha.length > 0 && <small className="urgente">⏰ Usa {r.aprovecha.join(', ')}</small>}
                  <small className={r.faltan.length || r.noAlcanzan.length ? '' : 'completa'}>
                    {!r.faltan.length ? (r.noAlcanzan.length ? `No alcanza: ${r.noAlcanzan.join(', ')}` : 'Tenés todo') : `Tenés ${r.ingredientes.length - r.faltan.length} de ${r.ingredientes.length}`}
                  </small>
                </span>
                {r.plato && <Plato plato={r.plato} chico />}
              </button>
            ))}
          </div>
          {recetas.length === 0 && <p className="importador-texto">Ninguna receta cumple con todos los filtros.</p>}
        </>
      ) : (
        <>
          <div className="importador-botones mb-16">
            <button className="btn btn-primary btn-sm" disabled={cargando} onClick={() => conCarga(() => guardarPlan(armarPlan(products, preferencias, personas)))}>📅 Armar semana</button>
            {conIA && <button className="btn btn-secondary btn-sm" disabled={cargando} onClick={() => conCarga(async () => guardarPlan(await generateMealPlan(products, preferencias, personas)))}>{cargando ? 'Armando…' : '✨ Armar con IA'}</button>}
          </div>
          {!house.mealPlan && <p className="importador-texto">Todavía no hay plan. Se arma con lo que tenés en casa y tus preferencias, y lo ve toda la casa.</p>}
          {['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].filter(d => house.mealPlan?.[d]).map(dia => (
            <div key={dia} className="card mb-12 dia">
              <strong>{dia}</strong>
              {[['Desayuno', 'breakfast'], ['Almuerzo', 'lunch'], ['Cena', 'dinner']].map(([n, k]) => <div key={k}><small>{n}</small>{house.mealPlan[dia][k]}</div>)}
            </div>
          ))}
        </>
      )}

      {receta && <Detalle key={receta.id} receta={receta} actividad={actividad} personas={personas} onPersonas={setPersonas} onCerrar={() => setAbierta(null)} onFaltantes={sumarFaltantes} onCocinar={cocinar} />}
    </div>
  );
}
