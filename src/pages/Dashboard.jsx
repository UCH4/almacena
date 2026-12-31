import { useState } from 'react';
import AdBanner from '../components/AdBanner';
import { emojiProducto } from '../services/emojis';
import { porVencer } from '../services/vencimientos';
import { getUserName } from '../services/nombres';
import { claveMesActual, partesFecha } from '../services/fechas';
import { comprasDelMes, gastoDelMes, avance } from '../services/gastos';
import { pesos } from '../services/dinero';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const CURRENT_MONTH_INDEX = new Date().getMonth();

export default function Dashboard({ 
  purchases, 
  products, 
  balances, 
  onOpenNewPurchase, 
  onViewPurchaseDetail, 
  setActivePage,
  house,
  user
}) {
  const [chartMode, setChartMode] = useState('semana');

  const membersInfo = house?.membersInfo || {};
  const members = house?.members || [user?.uid || 'T'];
  const currentUserUid = user?.uid || members[0];
  const otherMembers = members.filter(m => m !== currentUserUid);
  const currentUserName = getUserName(currentUserUid, membersInfo);

  const lowStockProducts = products.filter(p => p.stock <= p.minStock);
  const porVencerCant = products.filter(p => porVencer(p)).length;
  const recentPurchases = purchases.slice(0, 3);
  const delMes = comprasDelMes(purchases, claveMesActual());
  const { total: gastadoMes } = gastoDelMes(purchases, claveMesActual());
  const progreso = avance(gastadoMes, house.presupuesto?.total);

  const COLORS = ['var(--accent)', 'var(--accent2)', 'var(--green)', 'var(--orange)', 'var(--red)', 'var(--purple)'];

  const getChartDataMes = () => {
    const data = MONTHS.slice(0, CURRENT_MONTH_INDEX + 1).map(m => {
      const entry = { label: m };
      members.forEach(uid => { entry[uid] = 0; });
      return entry;
    });
    purchases.forEach(p => {
      if (p.isSettlement || p.estado !== 'confirmada') return;
      const f = partesFecha(p.fecha);
      if (f?.a === new Date().getFullYear() && data[f.m - 1]?.[p.quien] !== undefined) data[f.m - 1][p.quien] += p.total;
    });
    return data;
  };

  const getChartDataSemana = () => {
    const data = [
      { label: 'S1' }, { label: 'S2' }, { label: 'S3' }, { label: 'S4' },
    ];
    data.forEach(d => { members.forEach(uid => { d[uid] = 0; }); });

    delMes.forEach(p => {
      const semana = data[Math.min(3, Math.floor((partesFecha(p.fecha).d - 1) / 7))];
      if (semana[p.quien] !== undefined) semana[p.quien] += p.total;
    });
    return data;
  };

  const chartData = chartMode === 'semana' ? getChartDataSemana() : getChartDataMes();
  const allValues = chartData.flatMap(d => members.flatMap(uid => d[uid] || 0));
  const maxVal = Math.max(...allValues, 1);

  const getGastadoEsteMes = (uid) => delMes.reduce((acc, p) => acc + (p.quien === uid ? p.total : 0), 0);

  const getBalanceText = () => {
    if (balances.net.amount === 0) return 'Cuentas saldadas';
    return `${getUserName(balances.net.fromUser, membersInfo)} debe a ${getUserName(balances.net.toUser, membersInfo)}`;
  };

  return (
    <div className="page active">
      <div className="page-header">
        <div className="page-title">
          ¡Hola, {currentUserName}! 👋
          <small>Resumen de la alacena · {MONTHS[CURRENT_MONTH_INDEX]} {new Date().getFullYear()}</small>
        </div>
        <button className="btn btn-primary" onClick={onOpenNewPurchase}>🧾 Escanear ticket</button>
      </div>

      {/* METRIC CARDS */}
      <div className="grid-4 mb-20">
        <div className="stat-card blue">
          <div className="stat-icon">💳</div>
          <div className="stat-label">Gasté este mes</div>
          <div className="stat-value">{pesos(getGastadoEsteMes(currentUserUid))}</div>
        </div>
        {otherMembers.slice(0, 2).map(uid => (
          <div key={uid} className="stat-card purple">
            <div className="stat-icon">👤</div>
            <div className="stat-label">Gastó {getUserName(uid, membersInfo)}</div>
            <div className="stat-value">{pesos(getGastadoEsteMes(uid))}</div>
          </div>
        ))}
        <div className="stat-card green">
          <div className="stat-icon">📦</div>
          <div className="stat-label">Productos en stock</div>
          <div className="stat-value">{products.filter(p => p.stock > 0).length}</div>
          <div className="stat-sub">{lowStockProducts.length} con stock bajo</div>
        </div>
        <div className="stat-card orange">
          <div className="stat-icon">⚖️</div>
          <div className="stat-label">Balance neto</div>
          <div className="stat-value">{balances.net.formattedAmount}</div>
          <div className="stat-sub">{getBalanceText()}</div>
        </div>
      </div>

      <button className="mini-heladera mb-20" onClick={() => setActivePage('stock')}>
        <span className="mini-titulo">Mi heladera <small>{[porVencerCant && `${porVencerCant} por vencer`, lowStockProducts.length && `${lowStockProducts.length} por reponer`].filter(Boolean).join(' · ') || 'Todo en orden'}</small></span>
        <span className="mini-estante" aria-hidden="true">
          {products.filter(p => p.stock > 0).slice(0, 12).map(p => <span key={p.id}>{emojiProducto(p)}</span>)}
          {!products.some(p => p.stock > 0) && <small>Vacía por ahora</small>}
        </span>
      </button>

      {progreso && (
        <button className="card mb-20 presupuesto-resumen" onClick={() => setActivePage('gastos')}>
          <div className="flex-between mb-8">
            <span>Presupuesto del mes: {pesos(gastadoMes)} de {pesos(house.presupuesto.total)}</span>
            <strong style={{ color: `var(--${progreso.color})` }}>{progreso.pct}%</strong>
          </div>
          <div className="progress-wrap"><div className={`progress-bar ${progreso.color}`} style={{ width: `${Math.min(100, progreso.pct)}%` }}></div></div>
        </button>
      )}

      <div className="grid-2">
        {/* GRÁFICO */}
        <div className="card">
          <div className="flex-between mb-12">
            <div className="card-title">Gastos por {chartMode}</div>
            <div className="toggle-wrap">
              <button 
                className={`toggle-btn ${chartMode === 'semana' ? 'active' : ''}`} 
                onClick={() => setChartMode('semana')}
              >
                Semana
              </button>
              <button 
                className={`toggle-btn ${chartMode === 'mes' ? 'active' : ''}`} 
                onClick={() => setChartMode('mes')}
              >
                Mes
              </button>
            </div>
          </div>
          <div className="bar-chart" id="bar-chart">
            {chartData.map((d, idx) => (
              <div className="bar-group" key={idx}>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '3px', flex: 1, width: '100%' }}>
                  {members.map((uid, mi) => (
                    <div
                      key={uid}
                      className="bar-col"
                      style={{
                        height: `${((d[uid] || 0) / maxVal) * 120}px`,
                        background: COLORS[mi % COLORS.length],
                        borderRadius: '4px 4px 0 0',
                        flex: 1,
                        transition: 'height 0.3s'
                      }}
                      title={`${getUserName(uid, membersInfo)}: $${(d[uid] || 0).toLocaleString()}`}
                    ></div>
                  ))}
                </div>
                <div className="bar-label">{d.label}</div>
              </div>
            ))}
          </div>
          <div className="bar-legend">
            {members.map((uid, mi) => (
              <div key={uid} className="bar-legend-item">
                <div className="bar-dot" style={{ backgroundColor: COLORS[mi % COLORS.length] }}></div>
                {getUserName(uid, membersInfo)}
              </div>
            ))}
          </div>
        </div>

        {/* ÚLTIMAS COMPRAS */}
        <div className="card">
          <div className="flex-between mb-12">
            <div className="card-title">Últimas cargas</div>
            <button className="btn btn-ghost btn-sm" onClick={() => setActivePage('compras')}>Ver todas</button>
          </div>
          <div id="recent-purchases">
            {recentPurchases.length === 0 && (
              <p style={{ color: 'var(--text2)', fontSize: '13px', padding: '10px 0' }}>Todavía no hay compras. Escaneá tu primer ticket.</p>
            )}
            {recentPurchases.map(c => (
              <div 
                className="flex-between" 
                style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', cursor: 'pointer' }} 
                onClick={() => onViewPurchaseDetail(c)}
                key={c.id}
              >
                <div>
                  <div style={{ fontSize: '14px', fontWeight: '500' }}>
                    {c.comercio} {c.isSettlement && <span className="badge badge-green">Pago</span>}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text3)' }}>
                    {c.fecha} · {getUserName(c.quien, membersInfo)}
                  </div>
                </div>
                <div className="text-right">
                  <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text)' }}>
                    {pesos(c.total)}
                  </div>
                  <span className={`badge ${c.estado === 'confirmada' ? 'badge-green' : 'badge-orange'}`}>
                    {c.estado}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <AdBanner />

      <div className="mt-16 grid-2">
        {/* STOCK BAJO */}
        <div className="card">
          <div className="card-title mb-12">⚠️ Alerta de Stock Bajo</div>
          <div id="low-stock-list">
            {lowStockProducts.length === 0 ? (
              <div style={{ color: 'var(--text3)', fontSize: '13px', padding: '10px 0' }}>
                ¡Todos los productos tienen stock suficiente! 🥳
              </div>
            ) : (
              lowStockProducts.slice(0, 4).map(p => {
                const pct = Math.min(100, Math.round((p.stock / Math.max(p.minStock, 1)) * 100));
                const color = pct < 50 ? 'red' : 'orange';
                return (
                  <div style={{ marginBottom: '14px' }} key={p.id}>
                    <div className="flex-between mb-8">
                      <span style={{ fontSize: '13px', fontWeight: '500' }}>{p.nombre}</span>
                      <span style={{ fontSize: '12px', color: 'var(--text3)' }}>
                        {p.stock} {p.unit} (Mín: {p.minStock})
                      </span>
                    </div>
                    <div className="progress-wrap">
                      <div className={`progress-bar ${color}`} style={{ width: `${pct}%` }}></div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* BALANCE RAPIDO */}
        <div className="card">
          <div className="card-title mb-12">Balance actual</div>
          <div style={{ display: 'grid', gap: '8px' }}>
            {(balances.members || []).slice(0, 4).map((m, mi) => {
              const netAmount = m.net || 0;
              return (
                <div key={m.uid} className="flex-between" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <div className="flex" style={{ gap: '8px', alignItems: 'center' }}>
                    <div className="debt-avatar" style={{ width: '28px', height: '28px', fontSize: '12px', background: COLORS[mi % COLORS.length], display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', color: '#fff', fontWeight: 700 }}>
                      {(getUserName(m.uid, membersInfo) || '?').charAt(0).toUpperCase()}
                    </div>
                    <span style={{ fontSize: '13px' }}>{getUserName(m.uid, membersInfo)}</span>
                  </div>
                  <span style={{ fontWeight: 600, fontSize: '13px', color: netAmount === 0 ? 'var(--text2)' : netAmount > 0 ? 'var(--green)' : 'var(--red)' }}>
                    {netAmount > 0 ? '+' : netAmount < 0 ? '−' : ''}{pesos(Math.abs(netAmount))}
                  </span>
                </div>
              );
            })}
          </div>
          <hr className="sep" />
          <div className="flex-between">
            <span style={{ fontSize: '13px', color: 'var(--text3)' }}>
              Verde: a favor. Rojo: debe.
            </span>
            <button className="btn btn-primary btn-sm" onClick={() => setActivePage('gastos')}>Ver detalles</button>
          </div>
        </div>
      </div>
    </div>
  );
}
