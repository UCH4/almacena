import { useEffect } from 'react';
import { subscribeUser, saveSubscriptionToFirestore } from '../services/pushNotifications';
import { dbProvider, isFirebaseActive } from '../db/dbProvider';

export function usePushInit(houseId, userId) {
  useEffect(() => {
    if (!isFirebaseActive || !houseId || !userId) return;
    // En iPhone, Notification no existe hasta instalar la app.
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (localStorage.getItem('alacena_push') === 'no') return;

    const initPush = async () => {
      const subscription = await subscribeUser();
      // Solo si cambió: antes se reescribía en cada apertura.
      const clave = subscription && `${houseId}|${userId}|${subscription.endpoint}`;
      if (subscription && localStorage.getItem('alacena_push_guardada') !== clave) {
        await saveSubscriptionToFirestore(subscription, dbProvider, houseId, userId);
        localStorage.setItem('alacena_push_guardada', clave);
      }
    };

    const timer = setTimeout(() => initPush().catch(e => console.warn('Avisos push:', e.message)), 3000);
    return () => clearTimeout(timer);
  }, [houseId, userId]);
}
