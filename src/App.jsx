import { useCallback, useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import MobileTabs from './components/MobileTabs';
import Login from './components/Login';
import HouseSetup from './components/HouseSetup';
import ProfileSetup from './components/ProfileSetup';
import Dashboard from './pages/Dashboard';
import Compras from './pages/Compras';
import Stock from './pages/Stock';
import Gastos from './pages/Gastos';
import Recetas from './pages/Recetas';
import Notificaciones from './pages/Notificaciones';
import Precios from './pages/Precios';
import Actividad from './pages/Actividad';
import Lista from './pages/Lista';
import Mas from './pages/Mas';
import Ayuda from './pages/Ayuda';
import UpdateBanner from './components/UpdateBanner';
import ErrorBoundary from './components/ErrorBoundary';
import ConnectivityIndicator from './components/ConnectivityIndicator';
import { dbProvider, isFirebaseActive } from './db/dbProvider';
import { modoLocalElegido } from './db/modo';
import { getUserName } from './services/nombres';
import { pesos } from './services/dinero';
import { reportarError } from './services/errores';
import { useToast } from './hooks/useToast';
import { useAuth } from './hooks/useAuth';
import { useHouse } from './hooks/useHouse';
import { useDataSync } from './hooks/useDataSync';
import { useBalances } from './hooks/useBalances';
import { useAvisos } from './hooks/useAvisos';
import { avisarCompra, avisarPago, dejarDeAvisar } from './services/avisos';
import { unsubscribeUser } from './services/pushNotifications';
import { useImportador, tomarCompartidos } from './hooks/useImportador';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  // Cada pantalla abre desde arriba, no donde quedó la anterior.
  useEffect(() => { window.scrollTo(0, 0); }, [activePage]);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const { toasts, showToast } = useToast();
  const { user, setUser, loadingAuth, loginError, handleLogin, handleLogout: cerrarSesion } = useAuth(showToast);
  const { house, setHouse, userHouses, inviteCode, cargandoCasa, handleCreateHouse, handleCloseInviteModal, handleJoinHouse, handleLeaveHouse: salirDeCasa, handleSwitchHouse } = useHouse(user, showToast);
  const { purchases, products, notifications } = useDataSync(house?.id, setHouse);
  const balances = useBalances(house, purchases, user?.uid);
  useAvisos(house, products, user?.uid);
  const alCargar = useCallback((compra) => avisarCompra(house, user.nickname, compra), [house, user]);
  const importador = useImportador({ house, user, purchases, alCargar });

  // Los avisos se cortan antes: después ya no hay permiso para pedirlo.
  const handleLeaveHouse = async () => { await dejarDeAvisar(house.id); await salirDeCasa(); };
  const handleLogout = async () => {
    if (isFirebaseActive && house) {
      await dejarDeAvisar(house.id);
      await unsubscribeUser().catch(() => {});
    }
    await cerrarSesion();
  };
  const { importar } = importador;

  const listo = Boolean(user?.nickname && house);
  useEffect(() => {
    if (!listo) return;
    tomarCompartidos().then(archivos => {
      if (!archivos.length) return;
      setActivePage('compras');
      importar(archivos);
    }).catch(e => console.error('Archivos compartidos:', e));
  }, [listo, importar]);

  const handleSaveProfile = async (nickname, emoji, birthDate) => {
    if (!user) return;
    const age = birthDate ? Math.floor((new Date() - new Date(birthDate)) / 31557600000) : null;
    const profileData = { nickname, emoji };
    if (birthDate) profileData.birthDate = birthDate;
    if (age) profileData.age = age;
    await dbProvider.saveUserProfile(user.uid, profileData);
    if (house) {
      await dbProvider.updateMemberInfo(house.id, user.uid, { nickname, emoji, age });
      setHouse(prev => ({
        ...prev,
        membersInfo: {
          ...prev.membersInfo,
          [user.uid]: { ...prev.membersInfo[user.uid], nickname, emoji, age, name: nickname }
        }
      }));
    }
    setUser(prev => ({ ...prev, ...profileData }));
    const ageText = age ? ` (${age} años)` : '';
    showToast(`✅ Perfil guardado como ${emoji} ${nickname}${ageText}`, 'success');
  };

  /** Ejecuta una escritura y avisa el resultado. Devuelve si salió bien. */
  const intentar = async (accion, exito) => {
    try {
      await accion();
      if (exito) showToast(exito, 'success');
      return true;
    } catch (err) {
      console.error(err);
      reportarError('accion', err);
      showToast(`❌ ${err.message}`, 'error');
      return false;
    }
  };

  // Los errores los muestra el editor, que sigue abierto con lo cargado.
  const handleGuardarCompra = async (id, datos) => {
    if (id) await dbProvider.updatePurchase(house.id, id, datos);
    else {
      await dbProvider.addPurchase(house.id, datos);
      alCargar(datos);
    }
    showToast(`✅ Compra de ${pesos(datos.total)} guardada`, 'success');
  };

  const handleDeletePurchase = (id) => intentar(() => dbProvider.deletePurchase(house.id, id), '✅ Anulada');
  const handleConsumeProduct = (id, amount) => intentar(() => dbProvider.consumeProduct(house.id, id, amount), '📦 Stock actualizado');
  const handleConsumeMultiple = (consumos) => intentar(() => dbProvider.consumeMultipleProducts(house.id, consumos), '🍳 Ingredientes descontados del stock');
  const handleAddProduct = (datos) => intentar(() => dbProvider.addProduct(house.id, datos), `✅ Producto "${datos.nombre}" creado`);
  const handleEditProduct = (id, datos) => intentar(() => dbProvider.updateProduct(house.id, id, datos), '✅ Producto actualizado');
  const handleDeleteProduct = (id) => intentar(() => dbProvider.deleteProduct(house.id, id), '✅ Producto eliminado');
  // Queda en el perfil privado, no en la casa: es información de salud.
  const handleGuardarAlimentacion = (alimentacion) => {
    setUser(prev => ({ ...prev, alimentacion }));
    return intentar(() => dbProvider.saveUserProfile(user.uid, { alimentacion }));
  };
  const handleVencimientos = (lista) => intentar(
    () => Promise.all(lista.map(({ id, vence }) => dbProvider.updateProduct(house.id, id, { nombre: products.find(p => p.id === id).nombre, vence }))),
    lista.length === 1 ? '📅 Vencimiento guardado' : `📅 ${lista.length} vencimientos guardados`
  );
  const handleMarkAllRead = () => intentar(() => dbProvider.markNotificationsRead(house.id, notifications), '✅ Avisos marcados como leídos');
  const handleUpdateCategories = (cats) => intentar(() => dbProvider.updateHouseCategories(house.id, cats), '✅ Categorías actualizadas');
  const handleUpdateHouse = (cambios, exito) => intentar(() => dbProvider.updateHouseFields(house.id, cambios), exito);
  const handleSaldarDeudas = async (pago) => {
    const nombres = { de: getUserName(pago.fromUser, house.membersInfo), a: getUserName(pago.toUser, house.membersInfo) };
    const ok = await intentar(() => dbProvider.saldarDeudas(house.id, pago, nombres), '✅ Pago registrado');
    if (ok) avisarPago(house, nombres.de, nombres.a, pago.amount);
    return ok;
  };

  const handleViewPurchaseDetail = (purchase) => {
    setSelectedPurchase(purchase);
    setIsDetailOpen(true);
  };

  const handleCloseDetail = () => {
    setSelectedPurchase(null);
    setIsDetailOpen(false);
  };

  if (loadingAuth || (user && cargandoCasa)) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100dvh', background: 'var(--bg)', color: 'var(--text2)' }}>
        <div className="ai-thinking">
          <div className="dots"><div className="dot"></div><div className="dot"></div><div className="dot"></div></div>
          <span>Abriendo tu alacena…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={isFirebaseActive ? handleLogin : null} error={loginError} />;
  }

  if (!user.nickname) {
    return (
      <ProfileSetup
        user={user}
        onSave={handleSaveProfile}
        onLogout={handleLogout}
      />
    );
  }

  if (!house) {
    return (
      <HouseSetup
        onCreateHouse={handleCreateHouse}
        onJoinHouse={handleJoinHouse}
        onLogout={handleLogout}
        user={user}
      />
    );
  }

  const modoLocal = !isFirebaseActive;
  const puedeSalir = isFirebaseActive || modoLocalElegido();
  const unreadNotifs = notifications.filter(n => !n.leida).length;
  const pendingPurchases = purchases.filter(p => p.estado === 'pendiente').length;

  return (
    <ErrorBoundary>
    <div className="app-container">
      <ConnectivityIndicator />
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        unreadNotifs={unreadNotifs}
        pendingPurchases={pendingPurchases}
        currentUser={user.nickname + (user.emoji ? ' ' + user.emoji : '')}
        userEmoji={user.emoji}
        inviteCode={house?.inviteCode}
        onCopyInvite={() => { navigator.clipboard?.writeText(house?.inviteCode || ''); showToast('📋 Código copiado', 'success'); }}
        house={house}
        onLeaveHouse={modoLocal ? null : handleLeaveHouse}
        user={user}
        userHouses={userHouses}
        onSwitchHouse={handleSwitchHouse}
        onJoinHouse={modoLocal ? null : handleJoinHouse}
        onLogout={puedeSalir ? handleLogout : null}
      />

      <MobileTabs
        activePage={activePage}
        setActivePage={setActivePage}
        pendingPurchases={pendingPurchases}
        unreadNotifs={unreadNotifs}
      />

      <main>
        {activePage === 'dashboard' && (
          <Dashboard
            purchases={purchases}
            products={products}
            balances={balances}
            onOpenNewPurchase={() => setActivePage('compras')}
            onViewPurchaseDetail={handleViewPurchaseDetail}
            setActivePage={setActivePage}
            house={house}
            user={user}
          />
        )}
        {activePage === 'compras' && (
          <Compras
            purchases={purchases}
            onGuardarCompra={handleGuardarCompra}
            importador={importador}
            modoLocal={modoLocal}
            onDeletePurchase={handleDeletePurchase}
            onViewPurchaseDetail={handleViewPurchaseDetail}
            house={house}
            user={user}
          />
        )}
        {activePage === 'stock' && (
          <Stock
            products={products}
            onAddProduct={handleAddProduct}
            onEditProduct={handleEditProduct}
            onDeleteProduct={handleDeleteProduct}
            onConsumeProduct={handleConsumeProduct}
            house={house}
            onReponer={(id, n) => intentar(() => dbProvider.reponerProducto(house.id, id, n))}
            onVencimientos={handleVencimientos}
            onUpdateCategories={handleUpdateCategories}
            onUpdateHouse={handleUpdateHouse}
          />
        )}
        {activePage === 'gastos' && (
          <Gastos
            purchases={purchases}
            products={products}
            balances={balances}
            onSaldarDeudas={handleSaldarDeudas}
            onUpdateHouse={handleUpdateHouse}
            showToast={showToast}
            house={house}
            user={user}
          />
        )}
        {activePage === 'recetas' && (
          <Recetas
            products={products}
            onConsumeMultiple={handleConsumeMultiple}
            showToast={showToast}
            house={house}
            user={user}
            onUpdateHouse={handleUpdateHouse}
            onGuardarAlimentacion={handleGuardarAlimentacion}
            onUpdateMealPlan={(plan) => handleUpdateHouse([[['mealPlan'], plan]])}
          />
        )}
        {activePage === 'notificaciones' && (
          <Notificaciones
            notifications={notifications}
            onMarkAllRead={handleMarkAllRead}
            house={house}
            products={products}
            user={user}
          />
        )}
        {activePage === 'precios' && <Precios house={house} purchases={purchases} onUpdateHouse={handleUpdateHouse} />}
        {activePage === 'actividad' && (
          <Actividad house={house} />
        )}
        {activePage === 'lista' && (
          <Lista
            purchases={purchases} house={house} products={products} onUpdateHouse={handleUpdateHouse} showToast={showToast} />
        )}
        {activePage === 'mas' && (
          <Mas
            house={house}
            user={user}
            userHouses={userHouses}
            unreadNotifs={unreadNotifs}
            modoLocal={modoLocal}
            setActivePage={setActivePage}
            intentar={intentar}
            showToast={showToast}
            onSwitchHouse={handleSwitchHouse}
            onJoinHouse={handleJoinHouse}
            onLeaveHouse={handleLeaveHouse}
            onLogout={puedeSalir ? handleLogout : null}
          />
        )}
        {activePage === 'ayuda' && <Ayuda modoLocal={modoLocal} />}
      </main>

      <div id="toasts" aria-live="polite">
        {toasts.map(t => (
          <div className={`toast ${t.type}`} key={t.id} role="alert">
            <span>{t.msg}</span>
          </div>
        ))}
      </div>

      <UpdateBanner />

      {inviteCode && (
        <div className="modal-overlay open" onClick={(e) => e.target.classList.contains('modal-overlay') && handleCloseInviteModal()}>
          <div className="modal" style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <div className="modal-title">🏡 Casa creada</div>
              <button className="btn-close" onClick={handleCloseInviteModal}>×</button>
            </div>
            <div className="modal-body" style={{ textAlign: 'center', padding: '24px' }}>
              <p style={{ color: 'var(--text2)', marginBottom: '16px' }}>
                Compartí este código para que otros miembros se unan:
              </p>
              <div
                style={{
                  fontSize: '36px', fontWeight: 800, letterSpacing: '8px',
                  fontFamily: 'monospace', color: 'var(--accent)',
                  background: 'var(--surface2)', padding: '20px',
                  borderRadius: '12px', marginBottom: '16px',
                  cursor: 'pointer', userSelect: 'all'
                }}
                onClick={() => { navigator.clipboard?.writeText(inviteCode); showToast('📋 Copiado', 'success'); }}
              >
                {inviteCode}
              </div>
              <p style={{ fontSize: '12px', color: 'var(--text3)' }}>
                Tocá el código para copiarlo automáticamente
              </p>
            </div>
            <div className="modal-footer" style={{ justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={handleCloseInviteModal}>Listo, ya lo copié</button>
            </div>
          </div>
        </div>
      )}

      {isDetailOpen && selectedPurchase && (
        <div className="modal-overlay open" onClick={(e) => e.target.classList.contains('modal-overlay') && handleCloseDetail()}>
          <div className="modal">
            <div className="modal-header">
              <div className="modal-title">
                {selectedPurchase.comercio} · {selectedPurchase.fecha}
              </div>
              <button className="btn-close" onClick={handleCloseDetail}>×</button>
            </div>
            <div className="modal-body">
              <div className="flex-between mb-16">
                <span className={`badge ${selectedPurchase.quien === user.uid ? 'badge-blue' : 'badge-purple'}`}>
                  Pagó {getUserName(selectedPurchase.quien, house.membersInfo)}
                </span>
                <span style={{ fontSize: '16px', fontWeight: 700 }}>
                  Total: {pesos(selectedPurchase.total)}
                </span>
              </div>

              {selectedPurchase.isSettlement ? (
                <div style={{ color: 'var(--text2)', fontSize: '14px', padding: '10px 0', textAlign: 'center' }}>
                  {selectedPurchase.items[0]?.nombre}
                </div>
              ) : (
                <>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Ítem</th>
                          <th>Cant.</th>
                          <th>Precio Total</th>
                          <th>División</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPurchase.items.map((item, idx) => {
                          const cost = item.precio * item.qty;
                          const isShared = item.consumidores.length > 1;
                          return (
                            <tr key={idx}>
                              <td>
                                <div className="product-name">{item.nombre}</div>
                                <div style={{ fontSize: '11px', color: 'var(--text3)' }}>
                                  Consumidores: {item.consumidores.map(uid => getUserName(uid, house.membersInfo)).join(', ')}
                                </div>
                              </td>
                              <td>{item.qty} {item.unit}</td>
                              <td>{pesos(cost)}</td>
                              <td>
                                <span className={`badge ${isShared ? 'badge-green' : 'badge-orange'}`}>
                                  {isShared ? `Entre ${item.consumidores.length}` : 'Individual'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <hr className="sep" />
                  <div className="grid-2 mt-12">
                    <div className="card" style={{ background: 'var(--surface2)', padding: '14px' }}>
                      <div style={{ fontSize: '12px', color: 'var(--text3)' }}>Gastos compartidos en esta compra</div>
                      <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--green)', marginTop: '4px' }}>
                        {pesos(selectedPurchase.items
                          .filter(i => i.consumidores.length > 1)
                          .reduce((acc, i) => acc + (i.precio * i.qty), 0))}
                      </div>
                    </div>
                    <div className="card" style={{ background: 'var(--surface2)', padding: '14px' }}>
                      <div style={{ fontSize: '12px', color: 'var(--text3)' }}>Gastos exclusivos en esta compra</div>
                      <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--orange)', marginTop: '4px' }}>
                        {pesos(selectedPurchase.items
                          .filter(i => i.consumidores.length <= 1)
                          .reduce((acc, i) => acc + (i.precio * i.qty), 0))}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={handleCloseDetail}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
    </ErrorBoundary>
  );
}
