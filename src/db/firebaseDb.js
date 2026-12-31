import * as casas from './repos/house';
import * as perfiles from './repos/profile';
import * as compras from './repos/purchase';
import * as productos from './repos/product';
import * as avisos from './repos/notification';

/** Datos en Firestore. Misma interfaz que mockDb (modo local). */
class FirebaseDb {
  currentUser = null;

  setCurrentUser(user) { this.currentUser = user; }

  get meta() {
    const u = this.currentUser;
    return u ? { uid: u.uid, displayName: u.nickname || u.displayName || u.email || 'Usuario' } : null;
  }

  // Perfiles
  getUserProfile(userId) { return perfiles.getUserProfile(userId); }
  saveUserProfile(userId, data) { return perfiles.saveUserProfile(userId, data); }

  // Casas
  getHouse(houseId) { return casas.getHouse(houseId); }
  getUserHouses(userId) { return casas.getUserHouses(userId); }
  switchHouse(userId, houseId) { return casas.switchHouse(userId, houseId); }
  createHouse(...args) { return casas.createHouse(...args); }
  joinHouse(...args) { return casas.joinHouse(...args); }
  leaveHouse(...args) { return casas.leaveHouse(...args); }
  updateHouseCategories(houseId, categories) { return casas.updateHouseCategories(houseId, categories); }
  updateMemberInfo(houseId, userId, data) { return casas.updateMemberInfo(houseId, userId, data); }
  updateHouseFields(houseId, cambios) { return casas.updateHouseFields(houseId, cambios); }
  syncToWebhook(houseId, data) { return casas.syncToWebhook(houseId, data); }

  // Suscripciones
  subscribeToHouse(houseId, cb) { return casas.subscribeToHouse(houseId, cb); }
  subscribeToPurchases(houseId, cb) { return compras.subscribeToPurchases(houseId, cb); }
  subscribeToProducts(houseId, cb) { return productos.subscribeToProducts(houseId, cb); }
  subscribeToNotifications(houseId, cb) { return avisos.subscribeToNotifications(houseId, cb); }
  subscribeToAuditLog(houseId, cb) { return avisos.subscribeToAuditLog(houseId, cb); }

  // Compras y pagos
  addPurchase(houseId, purchase) { return compras.addPurchase(houseId, purchase, this.meta); }
  updatePurchase(houseId, id, data) { return compras.updatePurchase(houseId, id, data, this.meta); }
  deletePurchase(houseId, id) { return compras.deletePurchase(houseId, id, this.meta); }
  saldarDeudas(houseId, pago, nombres) { return compras.saldarDeudas(houseId, pago, nombres, this.meta); }
  recalcularSaldos(houseId) { return compras.recalcularSaldos(houseId); }
  leerTodo(houseId) { return compras.leerTodo(houseId); }
  importar(houseId, datos) { return compras.importar(houseId, datos, this.meta); }

  // Productos
  consumeProduct(houseId, id, amount) { return productos.consumeProduct(houseId, id, amount, this.meta); }
  reponerProducto(houseId, id, amount) { return productos.reponerProducto(houseId, id, amount, this.meta); }
  consumeMultipleProducts(houseId, consumos) { return productos.consumeMultipleProducts(houseId, consumos, this.meta); }
  addProduct(houseId, product) { return productos.addProduct(houseId, product, this.meta); }
  updateProduct(houseId, id, data) { return productos.updateProduct(houseId, id, data, this.meta); }
  deleteProduct(houseId, id) { return productos.deleteProduct(houseId, id, this.meta); }

  // Avisos
  markNotificationsRead(houseId, lista) { return avisos.markNotificationsRead(houseId, lista, this.meta); }
  savePushSubscription(houseId, userId, sub) { return avisos.savePushSubscription(houseId, userId, sub); }
}

export const firebaseDb = new FirebaseDb();
