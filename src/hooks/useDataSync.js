import { useState, useEffect } from 'react';
import { dbProvider, isFirebaseActive } from '../db/dbProvider';

export function useDataSync(houseId, setHouse) {
  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    if (!houseId) return;
    let recalculado = false;

    const cancelar = [
      dbProvider.subscribeToHouse(houseId, (data) => {
        setHouse(prev => (prev?.id === data.id ? data : prev));
        // Casas de la versión anterior: rehacer los saldos una sola vez.
        if (isFirebaseActive && data.saldosVersion !== 2 && !recalculado) {
          recalculado = true;
          dbProvider.recalcularSaldos(houseId).catch(e => console.warn('Saldos sin recalcular:', e.message));
        }
      }),
      dbProvider.subscribeToPurchases(houseId, setPurchases),
      dbProvider.subscribeToProducts(houseId, setProducts),
      dbProvider.subscribeToNotifications(houseId, setNotifications)
    ];

    return () => {
      cancelar.forEach(f => f());
      // Que no queden a la vista los datos de otra casa.
      setPurchases([]);
      setProducts([]);
      setNotifications([]);
    };
  }, [houseId, setHouse]);

  return { purchases, products, notifications };
}
