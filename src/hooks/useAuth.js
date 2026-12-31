import { useState, useEffect } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../db/firebase';
import { dbProvider, isFirebaseActive } from '../db/dbProvider';
import { UID_LOCAL } from '../db/mockDb';
import { elegirModoLocal, modoLocalElegido } from '../db/modo';

export function useAuth(showToast) {
  const [user, setUser] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    if (!isFirebaseActive) {
      // Modo local: el perfil está en este dispositivo.
      dbProvider.getUserProfile(UID_LOCAL).then(perfil => {
        setUser({ uid: UID_LOCAL, displayName: perfil?.nickname || 'Yo', nickname: '', emoji: '', activeHouseId: 'local_house', ...perfil });
        setLoadingAuth(false);
      });
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoadingAuth(true);
      try {
        if (firebaseUser) {
          await dbProvider.saveUserProfile(firebaseUser.uid, {
            displayName: firebaseUser.displayName,
            email: firebaseUser.email,
            photoURL: firebaseUser.photoURL
          });
          const profile = await dbProvider.getUserProfile(firebaseUser.uid);
          const fbUser = {
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName,
            email: firebaseUser.email,
            photoURL: firebaseUser.photoURL,
            ...profile
          };
          setUser(fbUser);
          dbProvider.setCurrentUser(fbUser);
        } else {
          setUser(null);
        }
      } catch (e) {
        console.error('Error cargando el perfil:', e);
        setLoginError('No se pudo cargar tu perfil. Revisá tu conexión y volvé a intentar.');
        setUser(null);
      } finally {
        setLoadingAuth(false);
      }
    });

    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    setLoginError('');
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('🔑 Sesión iniciada con Google', 'success');
    } catch (err) {
      console.error(err);
      setLoginError('No se pudo iniciar sesión. Verificá tu conexión.');
    }
  };

  const handleLogout = async () => {
    if (modoLocalElegido()) {
      elegirModoLocal(false); // vuelve a la pantalla de ingreso; los datos quedan guardados
      return;
    }
    if (isFirebaseActive) await signOut(auth);
    setUser(null);
    showToast('🔑 Sesión cerrada', 'info');
  };

  return { user, setUser, loadingAuth, loginError, handleLogin, handleLogout };
}
