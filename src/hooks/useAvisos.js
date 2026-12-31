import { useEffect } from 'react';
import { subscribeUser } from '../services/pushNotifications';
import { copiaSemanal, sincronizarAvisos } from '../services/avisos';
import { dbProvider, isFirebaseActive } from '../db/dbProvider';

const fallo = (e) => console.warn('Avisos y copias:', e.message);

/** Mantiene al día los avisos con la app cerrada y la copia semanal. Nunca interrumpe el uso. */
export function useAvisos(house, products, userId) {
  const houseId = house?.id;

  useEffect(() => {
    if (!isFirebaseActive || !houseId || !userId || !products.length) return;
    const timer = setTimeout(async () => {
      try {
        // En iPhone, Notification no existe hasta instalar la app.
        const activados = 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('alacena_push') !== 'no';
        const sub = activados ? await subscribeUser() : null;
        await sincronizarAvisos(houseId, products, sub && JSON.parse(JSON.stringify(sub)));
      } catch (e) {
        fallo(e);
      }
    }, 5000);
    return () => clearTimeout(timer);
  }, [houseId, userId, products]);

  const lista = Boolean(isFirebaseActive && house?.membersInfo && userId);
  useEffect(() => {
    if (!lista) return;
    const timer = setTimeout(() => copiaSemanal(house, id => dbProvider.leerTodo(id)).catch(fallo), 20000);
    return () => clearTimeout(timer);
    // Una vez por casa: no hace falta repetirlo con cada cambio de sus datos.
  }, [lista, houseId]); // eslint-disable-line react-hooks/exhaustive-deps
}
