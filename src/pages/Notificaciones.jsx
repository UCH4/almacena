import { useState } from 'react';
import { requestPermission, subscribeUser, unsubscribeUser, sendTestPush } from '../services/pushNotifications';
import { dejarDeAvisar, sincronizarAvisos } from '../services/avisos';
import { isFirebaseActive } from '../db/dbProvider';

export default function Notificaciones({ notifications, onMarkAllRead, house, products }) {
  const [pushEnabled, setPushEnabled] = useState(() =>
    'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('alacena_push') !== 'no');
  const [pushStatus, setPushStatus] = useState('');

  const handleTogglePush = async () => {
    try {
      if (pushEnabled) {
        await unsubscribeUser();
        await dejarDeAvisar(house.id);
        localStorage.setItem('alacena_push', 'no');
        setPushEnabled(false);
        setPushStatus('Avisos desactivados en este dispositivo');
        return;
      }
      if (await requestPermission() !== 'granted') {
        setPushStatus('❌ No hay permiso. En iPhone, primero agregá la app a la pantalla de inicio. En otros equipos, habilitalo en la configuración del navegador.');
        return;
      }
      const sub = await subscribeUser();
      if (!sub) throw new Error('este navegador no admite avisos.');
      localStorage.setItem('alacena_push', 'si');
      setPushEnabled(true);
      await sincronizarAvisos(house.id, products, JSON.parse(JSON.stringify(sub)));
      await sendTestPush(sub);
      setPushStatus('✅ Avisos activados. Te mandamos uno de prueba.');
    } catch (e) {
      setPushStatus(`❌ No se pudo completar: ${e.message}`);
    }
  };

  return (
    <div className="page active">
      <div className="page-header">
        <div className="page-title">
          Avisos
          <small>Compras, pagos y stock de la casa</small>
        </div>
        {notifications.some(n => !n.leida) && (
          <button className="btn btn-ghost btn-sm" onClick={onMarkAllRead}>
            Marcar todo leído
          </button>
        )}
      </div>

      {/* CONFIGURACIÓN PUSH */}
      {!isFirebaseActive && <p className="importador-texto mb-16">Estás usando la app sin cuenta. Para recibir avisos de tu grupo, ingresá con una cuenta desde Más.</p>}
      {isFirebaseActive && <div className="card mb-16" style={{ padding: '16px' }}>
        <div className="flex-between">
          <div>
            <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '4px' }}>
              🔔 Avisos con la app cerrada
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text2)' }}>
              Te avisa lo que vence hoy o mañana y las compras y pagos que cargan los demás
            </div>
          </div>
          <button
            className={`btn btn-sm ${pushEnabled ? 'btn-secondary' : 'btn-primary'}`}
            onClick={handleTogglePush}
          >
            {pushEnabled ? '🔕 Desactivar' : '🔔 Activar'}
          </button>
        </div>
        {pushStatus && (
          <div style={{ fontSize: '12px', marginTop: '8px', color: pushStatus.includes('✅') ? 'var(--green)' : pushStatus.includes('❌') ? 'var(--red)' : 'var(--text2)' }}>
            {pushStatus}
          </div>
        )}
      </div>}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {notifications.map(n => (
          <div 
            key={n.id} 
            style={{ 
              padding: '16px 20px', 
              borderBottom: '1px solid var(--border)', 
              display: 'flex', 
              gap: '14px', 
              alignItems: 'flex-start',
              background: n.leida ? 'transparent' : 'rgba(79, 142, 247, 0.04)'
            }}
          >
            <span style={{ fontSize: '22px' }}>{n.icon}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '14px', fontWeight: n.leida ? '400' : '600', marginBottom: '3px' }}>
                {n.titulo}
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text3)' }}>{n.msg}</div>
              <div style={{ fontSize: '11px', color: 'var(--text3)', marginTop: '4px' }}>{n.time}</div>
            </div>
            {!n.leida && (
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--accent)', flexShrink: 0, marginTop: '6px' }}></div>
            )}
          </div>
        ))}

        {notifications.length === 0 && (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text3)', fontSize: '14px' }}>
            No tenés notificaciones pendientes. ✨
          </div>
        )}
      </div>
    </div>
  );
}
