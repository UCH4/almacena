import { useState, useEffect, useCallback } from 'react';
import { dbProvider } from '../db/dbProvider';

export function useHouse(user, showToast) {
  const [house, setHouse] = useState(null);
  const [userHouses, setUserHouses] = useState([]);
  const [inviteCode, setInviteCode] = useState(null);
  const [cargadoPara, setCargadoPara] = useState(null); // uid cuya casa ya se buscó

  useEffect(() => {
    if (!user?.uid) return;
    let vigente = true; // si se cambia de cuenta mientras carga, no mostrar la casa anterior

    const initHouse = async () => {
      let casa = null;
      try {
        const houses = await dbProvider.getUserHouses(user.uid);
        if (!vigente) return;
        setUserHouses(houses);

        if (user.activeHouseId) {
          const houseData = houses.find(h => h.id === user.activeHouseId) || await dbProvider.getHouse(user.activeHouseId);
          casa = houseData || null;
          if (houseData && (!user.houseIds || !user.houseIds.includes(user.activeHouseId))) {
            const updatedHouseIds = [...(user.houseIds || []), user.activeHouseId];
            await dbProvider.saveUserProfile(user.uid, { houseIds: updatedHouseIds });
          }
        } else if (houses.length > 0) {
          const firstHouse = houses[0];
          casa = firstHouse;
          await dbProvider.saveUserProfile(user.uid, { activeHouseId: firstHouse.id });
        }
      } catch (e) {
        console.error('Error loading house:', e);
      } finally {
        if (vigente) {
          setHouse(casa);
          setCargadoPara(user.uid);
        }
      }
    };

    initHouse();
    return () => { vigente = false; };
  }, [user?.uid]);

  const handleCreateHouse = useCallback(async (houseName) => {
    if (!user) return;
    const newHouse = await dbProvider.createHouse(
      user.uid, houseName, user.nickname || user.displayName, user.photoURL, user.emoji
    );
    setHouse(newHouse);
    setInviteCode(newHouse.inviteCode);
    setUserHouses(prev => {
      if (prev.find(h => h.id === newHouse.id)) return prev;
      return [...prev, newHouse];
    });
    showToast(`🏡 Casa "${houseName}" creada. Código: ${newHouse.inviteCode}`, 'success');
  }, [user, showToast]);

  const handleCloseInviteModal = useCallback(() => {
    setInviteCode(null);
  }, []);

  const handleJoinHouse = useCallback(async (code) => {
    if (!user) return;
    try {
      const joinedHouse = await dbProvider.joinHouse(
        user.uid, code, user.nickname || user.displayName, user.photoURL, user.emoji
      );
      setHouse(joinedHouse);
      setUserHouses(prev => {
        if (prev.find(h => h.id === joinedHouse.id)) return prev;
        return [...prev, joinedHouse];
      });
      showToast(`🏡 Te uniste a la casa: ${joinedHouse.name}`, 'success');
    } catch (e) {
      showToast(`❌ ${e.message}`, 'error');
      throw e;
    }
  }, [user, showToast]);

  const handleLeaveHouse = useCallback(async () => {
    if (!user || !house) return;
    try {
      const result = await dbProvider.leaveHouse(house.id, user.uid, user.displayName);
      showToast(result.remainingMembers.length === 0 ? '🏚️ Abandonaste la casa (no quedan miembros)' : '🚪 Saliste de la casa', 'info');
      setHouse(null);
      setUserHouses(prev => prev.filter(h => h.id !== house.id));
    } catch (e) {
      showToast(`❌ Error al salir: ${e.message}`, 'error');
    }
  }, [user, house, showToast]);

  const handleSwitchHouse = useCallback(async (houseId) => {
    if (!user) return;
    try {
      const houseData = await dbProvider.switchHouse(user.uid, houseId);
      setHouse(houseData);
      showToast(`🏠 Cambiaste a: ${houseData.name}`, 'success');
    } catch (e) {
      showToast(`❌ Error al cambiar de casa: ${e.message}`, 'error');
    }
  }, [user, showToast]);

  const cargandoCasa = !user?.uid || cargadoPara !== user.uid;
  return {
    house: cargandoCasa ? null : house, setHouse, userHouses, inviteCode, cargandoCasa,
    handleCreateHouse, handleCloseInviteModal, handleJoinHouse,
    handleLeaveHouse, handleSwitchHouse
  };
}
