import { useEffect, useState } from 'react';
import { dbProvider } from '../db/dbProvider';
import { crearBackup, prepararImportacion } from '../services/backup';
import { getUserName } from '../services/nombres';
import { claveMesActual } from '../services/fechas';
import { listarCopias, traerCopia } from '../services/avisos';
import { elegirTema, temaElegido } from '../services/tema';

export default function Mas({
  house, user, userHouses, unreadNotifs, modoLocal, setActivePage, intentar, showToast,
  onSwitchHouse, onJoinHouse, onLeaveHouse, onLogout
}) {
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [tema, setTema] = useState(temaElegido);
  const [ocupado, setOcupado] = useState(false);
  const [instalar, setInstalar] = useState(() => window.eventoInstalar || null);

  useEffect(() => {
    const alPoder = (e) => { e.preventDefault(); setInstalar(e); };
    window.addEventListener('beforeinstallprompt', alPoder);
    return () => window.removeEventListener('beforeinstallprompt', alPoder);
  }, []);

  const trabajar = async (accion, exito) => {
    setOcupado(true);
    await intentar(accion, exito);
    setOcupado(false);
  };

  const copiarCodigo = () => intentar(() => navigator.clipboard.writeText(house.inviteCode), '📋 Código copiado');

  const exportar = () => trabajar(async () => {
    const backup = crearBackup(house, await dbProvider.leerTodo(house.id));
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `alacena-copia-${claveMesActual()}-${new Date().getDate()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, '💾 Copia descargada');

  const importar = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    await restaurar(() => file.text());
  };

  const [copias, setCopias] = useState(null);
  const verCopias = () => trabajar(async () => setCopias(await listarCopias(house.id)));

  const restaurar = (traer) => trabajar(async () => {
    const { sinEquivalente, ...datos } = prepararImportacion(await traer(), house, user.uid);
    const aviso = sinEquivalente.length ? `\n\nEstas personas no están en la casa y sus gastos quedarán a tu nombre: ${sinEquivalente.join(', ')}.` : '';
    if (!window.confirm(`La copia tiene ${datos.purchases.length} compras y ${datos.products.length} productos. Se suman a "${house.name}" sin duplicar.${aviso}\n\n¿Importar?`)) return;
    const r = await dbProvider.importar(house.id, datos);
    showToast(`✅ Se agregaron ${r.compras} compras y ${r.productos} productos`, 'success');
  });

  const unirse = async (e) => {
    e.preventDefault();
    setOcupado(true);
    await onJoinHouse(codigo.trim().toUpperCase()).then(() => setCodigo(''), () => {}); // el error ya se avisa
    setOcupado(false);
  };

  const agregarMiembro = (e) => {
    e.preventDefault();
    trabajar(async () => { await dbProvider.agregarMiembro(nombre.trim().slice(0, 30)); setNombre(''); }, '✅ Agregado');
  };

  return (
    <div className="page active">
      <div className="page-header"><div className="page-title">Casa y ajustes<small>{house.name}</small></div></div>

      <div className="accesos mb-16">
        <button className="btn btn-secondary" onClick={() => setActivePage('recetas')}>🍽️ Recetas</button>
        <button className="btn btn-secondary" onClick={() => setActivePage('precios')}>🏷️ Precios</button>
        <button className="btn btn-secondary" onClick={() => setActivePage('notificaciones')}>🔔 Avisos{unreadNotifs > 0 && ` (${unreadNotifs})`}</button>
        <button className="btn btn-secondary" onClick={() => setActivePage('actividad')}>📋 Actividad</button>
        <button className="btn btn-secondary" onClick={() => setActivePage('ayuda')}>❓ Ayuda</button>
      </div>

      <section className="card mb-16">
        <div className="card-title mb-8">🔔 Avisos en este dispositivo</div>
        <p className="importador-texto">{modoLocal
          ? 'Para que te avise cuando alguien compra o paga, tenés que ingresar con una cuenta. Antes de cambiar, exportá una copia desde acá abajo.'
          : 'Te avisa con la app cerrada cuando alguien de la casa compra o paga, y lo que está por vencer.'}</p>
        {!modoLocal && <button className="btn btn-primary btn-sm" onClick={() => setActivePage('notificaciones')}>Configurar avisos</button>}
      </section>

      <section className="card mb-16">
        <div className="card-title mb-12">🌙 Aspecto</div>
        <div className="toggle-wrap" style={{ width: 'fit-content' }}>
          {[['auto', 'Automático'], ['claro', '☀️ Claro'], ['oscuro', '🌙 Oscuro']].map(([k, n]) => (
            <button key={k} className={`toggle-btn ${tema === k ? 'active' : ''}`} aria-pressed={tema === k} onClick={() => { elegirTema(k); setTema(k); }}>{n}</button>
          ))}
        </div>
      </section>

      <section className="card mb-16">
        <div className="card-title mb-12">👥 Quiénes viven acá</div>
        {house.members.map(uid => (
          <div key={uid} className="item-lista">
            <span>{getUserName(uid, house.membersInfo)}{uid === user.uid && ' (vos)'}</span>
            {modoLocal && uid !== user.uid && (
              <button className="btn btn-ghost btn-xs" disabled={ocupado} onClick={() => trabajar(() => dbProvider.quitarMiembro(uid), 'Quitado')}>Quitar</button>
            )}
          </div>
        ))}
        {modoLocal ? (
          <form className="flex mt-12" style={{ gap: '8px' }} onSubmit={agregarMiembro}>
            <input className="form-input" value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Nombre de conviviente" aria-label="Nombre de conviviente" />
            <button className="btn btn-primary btn-sm" disabled={ocupado || !nombre.trim()}>Agregar</button>
          </form>
        ) : house.inviteCode && (
          <div className="flex-between mt-12">
            <span>Código para invitar: <strong className="codigo">{house.inviteCode}</strong></span>
            <button className="btn btn-ghost btn-sm" onClick={copiarCodigo}>Copiar</button>
          </div>
        )}
      </section>

      {!modoLocal && (
        <section className="card mb-16">
          <div className="card-title mb-12">🏠 Mis casas</div>
          {userHouses.length > 1 && userHouses.map(h => (
            <div key={h.id} className="item-lista">
              <span>{h.name}</span>
              {h.id === house.id ? <span className="badge badge-green">Actual</span> : <button className="btn btn-ghost btn-xs" onClick={() => onSwitchHouse(h.id)}>Cambiar</button>}
            </div>
          ))}
          <form className="flex mt-12" style={{ gap: '8px' }} onSubmit={unirse}>
            <input className="form-input" maxLength={6} value={codigo} onChange={e => setCodigo(e.target.value.toUpperCase())} placeholder="Código de otra casa" aria-label="Código de otra casa" />
            <button className="btn btn-primary btn-sm" disabled={ocupado || codigo.trim().length !== 6}>Unirme</button>
          </form>
          <button className="btn btn-ghost btn-sm mt-12" onClick={() => window.confirm(`¿Salir de "${house.name}"? Para volver vas a necesitar el código.`) && onLeaveHouse()}>Salir de esta casa</button>
        </section>
      )}

      <section className="card mb-16">
        <div className="card-title mb-8">💾 Copia de seguridad</div>
        <p className="importador-texto">Un archivo con todas las compras y el stock. Sirve de respaldo y para pasar de "sin cuenta" a tu cuenta.</p>
        <div className="importador-botones">
          <button className="btn btn-primary btn-sm" disabled={ocupado} onClick={exportar}>Exportar</button>
          <label className="btn btn-ghost btn-sm">Importar<input type="file" accept="application/json,.json" hidden disabled={ocupado} onChange={importar} /></label>
          {!modoLocal && <button className="btn btn-ghost btn-sm" disabled={ocupado} onClick={verCopias}>Copias automáticas</button>}
          {modoLocal
            ? <button className="btn btn-ghost btn-sm" disabled={ocupado} onClick={() => trabajar(() => dbProvider.cargarEjemplo(), '✅ Datos de ejemplo cargados')}>Cargar datos de ejemplo</button>
            : <button className="btn btn-ghost btn-sm" disabled={ocupado} onClick={() => trabajar(() => dbProvider.recalcularSaldos(house.id), '✅ Saldos recalculados')}>Recalcular saldos</button>}
        </div>
        {copias && (copias.length ? copias.map(f => (
          <div key={f} className="item-lista">
            <span>{f.split('-').reverse().join('/')}</span>
            <button className="btn btn-ghost btn-xs" disabled={ocupado} onClick={() => restaurar(() => traerCopia(house.id, f))}>Restaurar</button>
          </div>
        )) : <p className="importador-texto mt-12">Todavía no hay copias. Se hace una por semana al abrir la app y se guardan dos meses.</p>)}
      </section>

      <section className="card mb-16">
        <div className="card-title mb-8">📱 Usarla como app</div>
        {instalar ? (
          <button className="btn btn-primary btn-sm" onClick={() => { instalar.prompt(); window.eventoInstalar = null; setInstalar(null); }}>Instalar AlacenaApp</button>
        ) : (
          <p className="importador-texto">En Android o computadora: menú del navegador → Instalar app. En iPhone: Safari → Compartir → Agregar a inicio. Si ya la abriste desde un ícono, está instalada.</p>
        )}
      </section>

      <p className="importador-texto"><a href="/privacidad.html">Privacidad y uso</a></p>
      {onLogout && <button className="btn btn-ghost" onClick={onLogout}>{modoLocal ? 'Ingresar con una cuenta' : 'Cerrar sesión'}</button>}
    </div>
  );
}
