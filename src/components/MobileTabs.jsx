export default function MobileTabs({ activePage, setActivePage, pendingPurchases, unreadNotifs }) {
  const tabs = [
    ['dashboard', '📊', 'Inicio'],
    ['compras', '🛒', 'Compras', pendingPurchases],
    ['stock', '🧊', 'Heladera'],
    ['lista', '📝', 'Lista'],
    ['gastos', '💸', 'Gastos'],
    ['mas', '☰', 'Más', unreadNotifs]
  ];
  return (
    <div className="mobile-bar">
      {tabs.map(([pagina, icono, nombre, cantidad]) => (
        <button key={pagina} className={`mobile-tab ${activePage === pagina ? 'active' : ''}`} onClick={() => setActivePage(pagina)}>
          <span className="m-icon">{icono}</span>{nombre}
          {cantidad > 0 && <span className="m-badge">{cantidad}</span>}
        </button>
      ))}
    </div>
  );
}
