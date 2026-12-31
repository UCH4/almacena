import { useState, useMemo } from 'react';
import { dbProvider } from '../db/dbProvider';
import AdBanner from '../components/AdBanner';
import Presupuesto from '../components/Presupuesto';
import { getUserName } from '../services/nombres';
import { claveMes, claveMesActual } from '../services/fechas';
import { comprasDelMes } from '../services/gastos';
import { pesos } from '../services/dinero';

function toCSV(headers, rows) {
  // El apóstrofo evita que una planilla ejecute como fórmula un texto venido de un ticket.
  const esc = v => {
    const t = String(v ?? '');
    const seguro = typeof v === 'string' && /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
    return `"${seguro.replace(/"/g, '""')}"`;
  };
  const header = headers.map(esc).join(',');
  const body = rows.map(r => r.map(esc).join(','));
  return header + '\n' + body.join('\n');
}

function downloadCSV(filename, csv) {
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function Gastos({ purchases, balances, onSaldarDeudas, onUpdateHouse, showToast, house, products, user }) {
  const [sheetsOpen, setSheetsOpen] = useState(false);
  const [sheetUrl, setSheetUrl] = useState(house?.sheetUrl || '');
  const [webhookUrl, setWebhookUrl] = useState(house?.webhookUrl || '');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [monthFilter, setMonthFilter] = useState(claveMesActual);

  const membersInfo = house?.membersInfo || {};
  const members = house.members;
  const currentUid = user?.uid || members[0];

  function computeMemberSplit(item, membersList) {
    const totalCost = item.precio * item.qty;
    const consumers = item.consumidores || [];
    const activeConsumers = consumers.filter(c => membersList.includes(c));
    const count = activeConsumers.length;
    const byMember = {};
    if (item.shared || count >= 2) {
      const share = totalCost / Math.max(count, 1);
      activeConsumers.forEach(uid => { byMember[uid] = (byMember[uid] || 0) + share; });
    } else if (count === 1) {
      byMember[activeConsumers[0]] = totalCost;
    }
    return byMember;
  }

  const allItems = useMemo(() => {
    const items = [];
    purchases.forEach(p => {
      if (p.isSettlement || p.estado !== 'confirmada') return;
      p.items.forEach((item, n) => {
        const totalCost = item.precio * item.qty;
        const byMember = computeMemberSplit(item, members);
        items.push({
          id: `${p.id}-${n}`,
          comercio: p.comercio,
          fecha: p.fecha,
          quien: p.quien,
          nombre: item.nombre,
          qty: item.qty,
          unit: item.unit,
          precioTotal: totalCost,
          byMember,
          shared: Object.keys(byMember).length > 1
        });
      });
    });
    return items;
  }, [purchases, members]);

  const filteredItems = useMemo(() => {
    return allItems.filter(i => claveMes(i.fecha) === monthFilter);
  }, [allItems, monthFilter]);

  const monthlySummary = useMemo(() => {
    const delMes = comprasDelMes(purchases, monthFilter);
    // Los saldos guardados cubren también compras viejas que no están en la lista cargada.
    const guardado = house.saldosVersion === 2 ? house.monthlyBalances?.[monthFilter] : null;
    const pagado = (uid) => guardado
      ? guardado.byMember?.[uid]?.paid || 0
      : delMes.reduce((acc, p) => acc + (p.quien === uid ? p.total : 0), 0);
    const stores = {};
    delMes.forEach(p => { stores[p.comercio] = (stores[p.comercio] || 0) + p.total; });
    return {
      total: {
        general: guardado ? guardado.totalSpent || 0 : delMes.reduce((acc, p) => acc + p.total, 0),
        membersPaid: Object.fromEntries(members.map(uid => [uid, pagado(uid)]))
      },
      storeRank: Object.entries(stores).sort((a, b) => b[1] - a[1])
    };
  }, [purchases, house, monthFilter, members]);

  const guardarUrl = async (campo, url, exito) => {
    if (url && !/^https:\/\//.test(url)) {
      showToast('⚠️ La dirección tiene que empezar con https://', 'error');
      return;
    }
    setSaving(true);
    await onUpdateHouse([[[campo], url]], exito);
    setSaving(false);
  };
  const handleSaveSheetUrl = () => guardarUrl('sheetUrl', sheetUrl.trim(), '✅ URL de Google Sheets guardada');
  const handleSaveWebhookUrl = () => guardarUrl('webhookUrl', webhookUrl.trim(), '✅ URL de Webhook guardada');

  const registrarPago = (pago) => {
    const detalle = `${getUserName(pago.fromUser, membersInfo)} le pagó ${pesos(pago.amount)} a ${getUserName(pago.toUser, membersInfo)}`;
    if (window.confirm(`¿Confirmás que ${detalle}?`)) onSaldarDeudas(pago);
  };

  const handleSyncNow = async () => {
    if (!webhookUrl) {
      showToast('⚠️ Configurá la URL del webhook primero', 'info');
      return;
    }
    setSyncing(true);
    try {
      const purchasesData = filteredItems.map(i => ({
        fecha: i.fecha,
        comercio: i.comercio,
        comprador: getUserName(i.quien, membersInfo),
        producto: i.nombre,
        cantidad: i.qty,
        unidad: i.unit,
        precioTotal: i.precioTotal,
        ...Object.fromEntries(members.map(uid => [getUserName(uid, membersInfo), Math.round(i.byMember[uid] || 0)])),
        tipo: i.shared ? 'Compartido' : 'Exclusivo'
      }));

      const productsData = (products || []).map(p => ({
        nombre: p.nombre,
        categoria: p.cat,
        stock: p.stock,
        unidad: p.unit,
        stockMinimo: p.minStock || 1
      }));

      const summary = {
        totalGastado: monthlySummary.total.general,
        balanceNeto: balances.net.amount || 0,
        fechaActualizacion: new Date().toISOString()
      };

      await dbProvider.syncToWebhook(house.id, {
        purchases: purchasesData,
        products: productsData,
        summary
      });
      showToast('✅ Datos sincronizados con Google Sheets', 'success');
    } catch (e) {
      showToast(`❌ Error de sincronización: ${e.message}`, 'error');
    }
    setSyncing(false);
  };

  const handleExportPurchases = () => {
    const headers = ['Fecha', 'Comercio', 'Comprador', 'Producto', 'Cant.', 'Precio Total', ...members.map(uid => `${getUserName(uid, membersInfo)} paga`), 'Tipo'];
    const rows = filteredItems.map(i => [
      i.fecha, i.comercio, getUserName(i.quien, membersInfo),
      i.nombre, `${i.qty} ${i.unit}`, i.precioTotal,
      ...members.map(uid => Math.round(i.byMember[uid] || 0)),
      i.shared ? 'Compartido' : 'Exclusivo'
    ]);
    const csv = toCSV(headers, rows);
    downloadCSV(`alacena-gastos-${monthFilter}.csv`, csv);
    showToast(`📥 CSV de gastos ${monthFilter} descargado`, 'success');
    if (sheetUrl) showToast('📊 Pegá el CSV en tu Google Sheet', 'info');
  };

  const handleExportStock = () => {
    if (!products || products.length === 0) {
      showToast('⚠️ No hay productos en stock', 'error');
      return;
    }
    const headers = ['Producto', 'Categoría', 'Stock', 'Unidad', 'Stock Mínimo'];
    const rows = products.map(p => [
      p.nombre, p.cat, p.stock, p.unit, p.minStock || 1
    ]);
    const csv = toCSV(headers, rows);
    downloadCSV(`alacena-stock-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    showToast('📥 CSV de stock descargado', 'success');
    if (sheetUrl) showToast('📊 Pegá el CSV en tu Google Sheet', 'info');
  };

  const handleOpenSheet = () => {
    const url = sheetUrl || house?.sheetUrl;
    if (url) window.open(url, '_blank', 'noopener');
    else showToast('⚠️ Configurá la URL de tu Google Sheet primero', 'info');
  };

  return (
    <div className="page active">
      <div className="page-header">
        <div className="page-title">
          Gastos & Deudas
          <small>Distribución proporcional de costos y balance neto del hogar</small>
        </div>
      </div>

      <div className="grid-2 mb-20">
        <div className="card">
          <div className="card-title">Balance por miembro</div>
          <div style={{ display: 'grid', gap: '12px', marginTop: '12px' }}>
            {balances.members.map(m => {
              const netAmount = m.net || 0;
              return (
                <div key={m.uid} className="flex-between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '14px' }}>{m.name || getUserName(m.uid, membersInfo)}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text3)' }}>
                      Pagó: ${Math.round(m.paid || 0).toLocaleString('es-AR')} · Le corresponde: ${Math.round(m.shouldPay || 0).toLocaleString('es-AR')}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, fontSize: '16px', color: netAmount === 0 ? 'var(--text2)' : netAmount > 0 ? 'var(--green)' : 'var(--red)' }}>
                      {netAmount > 0 ? '+' : netAmount < 0 ? '−' : ''}{pesos(Math.abs(netAmount))}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text3)' }}>
                      {netAmount === 0 ? 'Saldado' : netAmount > 0 ? 'Saldo a favor' : 'Saldo en contra'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {balances.pagos.length > 0 && (
            <div className="mt-16">
              <div className="card-title mb-8">Para quedar a mano</div>
              {balances.pagos.map(p => (
                <div key={`${p.fromUser}-${p.toUser}`} className="flex-between pago">
                  <span>{getUserName(p.fromUser, membersInfo)} → {getUserName(p.toUser, membersInfo)}: <strong>{pesos(p.amount)}</strong></span>
                  <button className="btn btn-sm btn-primary" onClick={() => registrarPago(p)}>Registrar pago</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">Resumen financiero consolidado</div>
          <div style={{ display: 'grid', gap: '10px', marginTop: '12px' }}>
            {members.map(uid => {
              const m = (balances.members || []).find(b => b.uid === uid);
              return (
                <div key={uid} className="flex-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ fontSize: '13px', color: 'var(--text2)' }}>Total pagado por {getUserName(uid, membersInfo)}</span>
                  <span style={{ fontWeight: 600 }}>
                    ${Math.round(m?.paid || 0).toLocaleString('es-AR')}
                  </span>
                </div>
              );
            })}
            {members.map(uid => {
              const m = (balances.members || []).find(b => b.uid === uid);
              return (
                <div key={`sp-${uid}`} className="flex-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ fontSize: '13px', color: 'var(--text2)' }}>Le corresponde pagar a {getUserName(uid, membersInfo)}</span>
                  <span style={{ fontWeight: 500, color: 'var(--text)' }}>
                    ${Math.round(m?.shouldPay || 0).toLocaleString('es-AR')}
                  </span>
                </div>
              );
            })}
            <div className="flex-between" style={{ padding: '8px 0' }}>
              <span style={{ fontSize: '13px', fontWeight: 600 }}>Estado de balance neto</span>
              <span style={{ fontWeight: 700, color: balances.net.amount === 0 ? 'var(--text2)' : 'var(--green)' }}>
                {balances.net.amount === 0
                  ? 'Sin deudas'
                  : `${getUserName(balances.net.fromUser, membersInfo)} debe $${Math.round(balances.net.amount).toLocaleString('es-AR')} a ${getUserName(balances.net.toUser, membersInfo)}`}
              </span>
            </div>
          </div>
        </div>
      </div>

      <Presupuesto key={house.id} purchases={purchases} house={house} mes={monthFilter} onMes={setMonthFilter} onUpdateHouse={onUpdateHouse} />

      <AdBanner />

      <div className="card">
        <div className="flex-between mb-16">
          <div className="card-title">Desglose por producto · {monthFilter}</div>
          <button className="btn btn-ghost btn-sm" onClick={() => setSheetsOpen(true)}>
            📊 Exportar
          </button>
        </div>
        <div className="table-wrap" style={{ maxHeight: '400px', overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Producto / Origen</th>
                <th>Comprador</th>
                <th>Costo total</th>
                {members.map(uid => (
                  <th key={uid}>{getUserName(uid, membersInfo)} paga</th>
                ))}
                <th>Tipo</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map(item => (
                <tr key={item.id}>
                  <td>
                    <div className="product-name">{item.nombre}</div>
                    <div className="product-cat">{item.comercio} · {item.fecha}</div>
                  </td>
                  <td>
                    <span className="badge badge-blue">{getUserName(item.quien, membersInfo)}</span>
                  </td>
                  <td style={{ fontWeight: 600 }}>${item.precioTotal.toLocaleString('es-AR')}</td>
                  {members.map(uid => (
                    <td key={uid} style={{ color: uid === currentUid ? 'var(--accent)' : 'var(--accent2)' }}>
                      {(item.byMember[uid] || 0) > 0 ? `$${Math.round(item.byMember[uid]).toLocaleString('es-AR')}` : '—'}
                    </td>
                  ))}
                  <td>
                    <span className={`badge ${item.shared ? 'badge-green' : 'badge-orange'}`}>
                      {item.shared ? 'Compartido' : 'Exclusivo'}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={3 + members.length} style={{ textAlign: 'center', color: 'var(--text3)', padding: '20px' }}>
                    No hay compras en este mes.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL GOOGLE SHEETS */}
      <div className={`modal-overlay ${sheetsOpen ? 'open' : ''}`} onClick={(e) => e.target.classList.contains('modal-overlay') && setSheetsOpen(false)}>
        <div className="modal" style={{ maxWidth: '520px' }}>
          <div className="modal-header">
            <div className="modal-title">📊 Google Sheets</div>
            <button className="btn-close" onClick={() => setSheetsOpen(false)}>×</button>
          </div>
          <div className="modal-body" style={{ padding: '20px' }}>
            <p style={{ fontSize: '13px', color: 'var(--text2)', marginBottom: '16px' }}>
              Vinculá tu Google Sheet y configurá el webhook de Apps Script para sincronización automática.
            </p>

            {/* ── Monthly Report ── */}
            <div style={{ marginBottom: '20px', padding: '14px', background: 'var(--surface2)', borderRadius: '10px' }}>
              <div className="flex-between mb-12">
                <label className="form-label" style={{ marginBottom: 0 }}>📆 Resumen mensual</label>
                <input
                  type="month"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  style={{
                    padding: '4px 8px', fontSize: '12px', borderRadius: '6px',
                    border: '1px solid var(--border)', background: 'var(--surface)',
                    color: 'var(--text1)'
                  }}
                />
              </div>
              <div style={{ fontSize: '13px', lineHeight: '1.6' }}>
                <div className="flex-between">
                  <span style={{ color: 'var(--text2)' }}>Total gastado</span>
                  <span style={{ fontWeight: 700, color: 'var(--accent)' }}>
                    {pesos(monthlySummary.total.general)}
                  </span>
                </div>
                {members.map(uid => (
                  <div key={uid} className="flex-between">
                    <span style={{ color: 'var(--text2)' }}>Pagó <b>{getUserName(uid, membersInfo)}</b></span>
                    <span style={{ color: uid === currentUid ? 'var(--accent)' : 'var(--accent2)' }}>
                      {pesos(monthlySummary.total.membersPaid[uid])}
                    </span>
                  </div>
                ))}
                {monthlySummary.storeRank.length > 0 && (
                  <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text3)', marginBottom: '4px' }}>Por comercio:</div>
                    {monthlySummary.storeRank.slice(0, 4).map(([store, amount]) => (
                      <div key={store} className="flex-between" style={{ fontSize: '12px' }}>
                        <span style={{ color: 'var(--text2)' }}>{store}</span>
                        <span>${Math.round(amount).toLocaleString('es-AR')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="form-group mb-12">
              <label className="form-label">URL de tu Google Sheet</label>
              <input 
                className="form-input" 
                placeholder="https://docs.google.com/spreadsheets/d/..." 
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
              />
              <div className="form-hint" style={{ marginTop: '4px' }}>
                Solo se guarda en el hogar para acceso rápido.
              </div>
            </div>

            <button 
              className="btn btn-sm btn-primary" 
              style={{ width: '100%', marginBottom: '16px' }}
              onClick={handleSaveSheetUrl}
              disabled={saving}
            >
              {saving ? 'Guardando...' : 'Guardar URL'}
            </button>

            <hr className="sep" />

            <div className="form-group mb-12">
              <label className="form-label">URL del Webhook (Apps Script)</label>
              <input 
                className="form-input" 
                placeholder="https://script.google.com/macros/s/..." 
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
              />
              <div className="form-hint" style={{ marginTop: '4px' }}>
                URL de tu Google Apps Script desplegado como webhook. Recibe POST con compras, stock y resumen.
              </div>
            </div>

            <button 
              className="btn btn-sm btn-primary" 
              style={{ width: '100%', marginBottom: '16px' }}
              onClick={handleSaveWebhookUrl}
              disabled={saving}
            >
              {saving ? 'Guardando...' : 'Guardar Webhook'}
            </button>

            <button 
              className="btn btn-sm" 
              style={{ width: '100%', marginBottom: '16px', background: 'var(--green)', color: '#fff' }}
              onClick={handleSyncNow}
              disabled={syncing}
            >
              {syncing ? 'Sincronizando...' : '🔄 Sincronizar ahora'}
            </button>

            <hr className="sep" />

            <div style={{ display: 'grid', gap: '8px', marginTop: '12px' }}>
              <button className="btn btn-ghost" onClick={handleExportPurchases}>
                📥 Exportar gastos (CSV)
              </button>
              <button className="btn btn-ghost" onClick={handleExportStock}>
                📥 Exportar stock (CSV)
              </button>
              {sheetUrl && (
                <button className="btn btn-ghost" onClick={handleOpenSheet}>
                  🌐 Abrir Google Sheet
                </button>
              )}
            </div>

            <div style={{ marginTop: '16px', padding: '12px', background: 'var(--surface2)', borderRadius: '8px', fontSize: '12px', color: 'var(--text3)' }}>
              <strong>💡 Cómo configurar sincronización automática:</strong>
              <ol style={{ margin: '8px 0 0 16px', padding: 0 }}>
                <li>Creá un Google Sheet</li>
                <li>Andá a Extensiones → Apps Script</li>
                <li>Pegá el código de <code>google_sheets_setup.md</code></li>
                <li>Desplegá como Web App (acceso: cualquiera, incluso anónimo)</li>
                <li>Copiá la URL del webhook y pegalá acá arriba</li>
                <li>¡Usá "Sincronizar ahora" para enviar los datos!</li>
              </ol>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-ghost" onClick={() => setSheetsOpen(false)}>Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  );
}
