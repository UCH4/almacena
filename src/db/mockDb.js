import { CATEGORIAS } from '../data/catalogo';
import { planificarStock } from '../services/stock';
import { normalizarNombre } from '../services/categories';
import { formatFecha, fechaNumero, partesFecha, normalizarFecha } from '../services/fechas';
import { pesos } from '../services/dinero';
import { armarPago } from './pago';

// Modo local: misma interfaz que firebaseDb, con los datos en este dispositivo.

const memoria = new Map();
const storage = typeof localStorage !== 'undefined' ? localStorage : {
  getItem: k => memoria.get(k) ?? null,
  setItem: (k, v) => memoria.set(k, v)
};

const CLAVE = {
  purchases: 'alacena_purchases',
  products: 'alacena_products',
  notifications: 'alacena_notifications',
  audit: 'alacena_auditoria',
  house: 'alacena_casa',
  profile: 'alacena_perfil'
};

export const UID_LOCAL = 'T';
const nuevoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

class MockDb {
  listeners = {};

  leer(que, porDefecto) {
    try {
      return JSON.parse(storage.getItem(CLAVE[que])) ?? porDefecto;
    } catch {
      return porDefecto;
    }
  }

  guardar(que, valor) {
    try {
      storage.setItem(CLAVE[que], JSON.stringify(valor));
    } catch {
      throw new Error('No hay más espacio en este dispositivo. Exportá una copia y liberá lugar.');
    }
    (this.listeners[que] || []).forEach(cb => cb(this.vista(que)));
  }

  vista(que) {
    if (que === 'house') return this.casa();
    const lista = this.leer(que, []);
    if (que === 'products') {
      return lista.filter(p => !p._deleted).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    }
    return lista;
  }

  suscribir(que, cb) {
    (this.listeners[que] ||= []).push(cb);
    cb(this.vista(que));
    return () => { this.listeners[que] = this.listeners[que].filter(x => x !== cb); };
  }

  auditar(action, entityType, summary) {
    const entrada = {
      id: nuevoId(), action, entityType, summary,
      userId: UID_LOCAL, userName: this.casa().membersInfo[UID_LOCAL]?.name || 'Yo', timestamp: Date.now()
    };
    this.guardar('audit', [entrada, ...this.leer('audit', [])].slice(0, 100));
  }

  // Perfil y casa
  setCurrentUser() {}
  async getUserProfile() { return this.leer('profile', null); }
  async saveUserProfile(_uid, data) { this.guardar('profile', { ...this.leer('profile', {}), ...data }); }

  casa() {
    const guardada = this.leer('house', null);
    if (guardada) return guardada;
    // Quien ya usaba el modo local anterior tenía dos miembros fijos, "T" y "S".
    const previa = this.leer('purchases', []).some(p => p.quien === 'S' || p.items?.some(i => i.consumidores?.includes('S')));
    return {
      id: 'local_house',
      name: 'Mi casa',
      owner: UID_LOCAL,
      members: previa ? ['T', 'S'] : ['T'],
      membersInfo: { T: { name: 'Yo' }, ...(previa && { S: { name: 'Hermana' } }) },
      categories: CATEGORIAS
    };
  }

  async getHouse() { return this.casa(); }
  async getUserHouses() { return [this.casa()]; }
  async switchHouse() { return this.casa(); }
  async updateHouseCategories(_h, categories) { this.guardar('house', { ...this.casa(), categories }); }

  async updateMemberInfo(_h, uid, data) {
    const casa = this.casa();
    const info = { ...casa.membersInfo[uid], ...data };
    if (data.nickname) info.name = data.nickname;
    this.guardar('house', { ...casa, membersInfo: { ...casa.membersInfo, [uid]: info } });
  }

  async updateHouseFields(_h, cambios) {
    const casa = structuredClone(this.casa());
    cambios.forEach(([ruta, valor]) => {
      let nodo = casa;
      ruta.slice(0, -1).forEach(k => { nodo = nodo[k] ||= {}; });
      const campo = ruta[ruta.length - 1];
      if (valor === undefined) delete nodo[campo];
      else nodo[campo] = valor;
    });
    this.guardar('house', casa);
  }

  /** Convivientes sin cuenta, para dividir gastos. */
  async agregarMiembro(nombre) {
    const casa = this.casa();
    if (casa.members.length >= 10) throw new Error('El máximo es de 10 personas.');
    const uid = `m_${nuevoId()}`;
    this.guardar('house', { ...casa, members: [...casa.members, uid], membersInfo: { ...casa.membersInfo, [uid]: { name: nombre } } });
    return uid;
  }

  async quitarMiembro(uid) {
    const usado = this.leer('purchases', []).some(p =>
      p.estado !== 'anulada' && (p.quien === uid || p.destinatario === uid || p.items?.some(i => i.consumidores?.includes(uid))));
    if (usado) throw new Error('No se puede quitar: tiene gastos cargados.');
    const casa = this.casa();
    const membersInfo = { ...casa.membersInfo };
    delete membersInfo[uid];
    this.guardar('house', { ...casa, members: casa.members.filter(m => m !== uid), membersInfo });
  }

  // Suscripciones
  subscribeToHouse(_h, cb) { return this.suscribir('house', cb); }
  subscribeToPurchases(_h, cb) { return this.suscribir('purchases', cb); }
  subscribeToProducts(_h, cb) { return this.suscribir('products', cb); }
  subscribeToNotifications(_h, cb) { return this.suscribir('notifications', cb); }
  subscribeToAuditLog(_h, cb) { return this.suscribir('audit', cb); }

  // Compras y pagos
  aplicarStock(antes, despues) {
    const todos = this.leer('products', []);
    const cambios = planificarStock(todos, antes, despues);
    if (!cambios.length) return;
    cambios.forEach(({ producto, delta, nuevo }) => {
      if (producto) producto.stock = Math.round((producto.stock + delta) * 1000) / 1000;
      else todos.push({ id: nuevoId(), ...nuevo });
    });
    this.guardar('products', todos);
  }

  async addPurchase(_h, purchase) {
    const nueva = { id: nuevoId(), ...purchase };
    this.guardar('purchases', [nueva, ...this.leer('purchases', [])]);
    this.aplicarStock(null, nueva);
    this.auditar('create', 'purchases', `Cargó compra de ${pesos(nueva.total)} en ${nueva.comercio}`);
    return nueva.id;
  }

  cambiarCompra(id, cambios) {
    const lista = this.leer('purchases', []);
    const antes = lista.find(p => p.id === id);
    if (!antes) throw new Error('Compra no encontrada');
    if (antes.estado === 'anulada') throw new Error('La compra ya estaba anulada');
    const despues = { ...antes, ...cambios };
    this.guardar('purchases', lista.map(p => (p.id === id ? despues : p)));
    this.aplicarStock(antes, despues);
    return despues;
  }

  async updatePurchase(_h, id, data) {
    const p = this.cambiarCompra(id, data);
    this.auditar('update', 'purchases', `Editó compra en ${p.comercio}`);
  }

  async deletePurchase(_h, id) {
    const p = this.cambiarCompra(id, { estado: 'anulada' });
    this.auditar('delete', 'purchases', `Anuló compra de ${pesos(p.total)} en ${p.comercio}`);
  }

  async saldarDeudas(_h, pago, nombres) {
    this.guardar('purchases', [{ id: nuevoId(), ...armarPago(pago, nombres) }, ...this.leer('purchases', [])]);
    this.auditar('create', 'settlement', `${nombres.de} le pagó ${pesos(pago.amount)} a ${nombres.a}`);
  }

  // En modo local los saldos siempre se calculan desde las compras.
  async recalcularSaldos() {}

  async leerTodo() { return { purchases: this.leer('purchases', []), products: this.vista('products') }; }

  async importar(_h, { purchases, products }) {
    const actuales = this.leer('purchases', []);
    const ids = new Set(actuales.map(p => String(p.id)));
    const nuevas = purchases.filter(p => !ids.has(String(p.id)) && !ids.has(`imp_${p.id}`));
    this.guardar('purchases', [...actuales, ...nuevas].sort((a, b) => fechaNumero(b.fecha) - fechaNumero(a.fecha)));

    const todos = this.leer('products', []);
    const nombres = new Set(todos.filter(p => !p._deleted).map(p => normalizarNombre(p.nombre)));
    const nuevos = products.filter(p => !nombres.has(normalizarNombre(p.nombre))).map(p => ({ ...p, id: nuevoId() }));
    this.guardar('products', [...todos, ...nuevos]);
    return { compras: nuevas.length, productos: nuevos.length };
  }

  /** Demostración a pedido: reemplaza a los miembros ficticios y corre las fechas al presente. */
  async cargarEjemplo() {
    const { COMPRAS_EJEMPLO, PRODUCTOS_EJEMPLO } = await import('../data/ejemplo');
    const casa = this.casa();
    const otro = casa.members.find(m => m !== UID_LOCAL) || await this.agregarMiembro('Conviviente (ejemplo)');
    const uid = (u) => (u === 'S' ? otro : UID_LOCAL);
    const hoy = new Date();
    const masNueva = Math.max(...COMPRAS_EJEMPLO.map(c => fechaNumero(c.fecha)));
    const fechaDe = (c) => {
      const f = partesFecha(c.fecha);
      const ref = new Date(Math.floor(masNueva / 10000), Math.floor(masNueva / 100) % 100 - 1, masNueva % 100);
      return formatFecha(new Date(hoy - (ref - new Date(f.a, f.m - 1, f.d))));
    };
    return this.importar(null, {
      purchases: COMPRAS_EJEMPLO.map(c => ({
        ...c, id: `ejemplo_${c.id}`, fecha: normalizarFecha(fechaDe(c)), quien: uid(c.quien),
        items: c.items.map(i => ({ ...i, consumidores: i.consumidores.map(uid) }))
      })),
      products: PRODUCTOS_EJEMPLO.map(p => ({ ...p, consumidores: p.consumidores.map(uid) }))
    });
  }

  // Productos
  async addProduct(_h, product) {
    this.guardar('products', [...this.leer('products', []), { stock: 0, minStock: 1, ...product, id: nuevoId() }]);
    this.auditar('create', 'products', `Agregó "${product.nombre}" al stock`);
  }

  cambiarProducto(id, cambio) {
    const lista = this.leer('products', []);
    const p = lista.find(x => x.id === id);
    if (!p) throw new Error('Producto no encontrado');
    Object.assign(p, cambio(p));
    this.guardar('products', lista);
    return p;
  }

  async updateProduct(_h, id, data) {
    const p = this.cambiarProducto(id, () => data);
    this.auditar('update', 'products', `Editó producto "${p.nombre}"`);
  }

  async deleteProduct(_h, id) {
    const p = this.cambiarProducto(id, () => ({ _deleted: true }));
    this.auditar('delete', 'products', `Eliminó producto "${p.nombre}" del stock`);
  }

  async consumeProduct(_h, id, amount) {
    const p = this.cambiarProducto(id, x => {
      const stock = Math.max(0, Math.round((x.stock - amount) * 1000) / 1000);
      return stock ? { stock } : { stock, vence: '' }; // la próxima compra trae otro vencimiento
    });
    this.auditar('update', 'products', `Consumió ${amount} de "${p.nombre}"`);
    this.avisarStockBajo(p);
  }

  async reponerProducto(_h, id, amount) {
    this.cambiarProducto(id, x => ({ stock: Math.round((x.stock + amount) * 1000) / 1000 }));
  }

  async consumeMultipleProducts(h, consumos) {
    for (const c of consumos) await this.consumeProduct(h, c.id, c.amount);
  }

  avisarStockBajo(p) {
    if (p.stock > p.minStock) return;
    const avisos = this.leer('notifications', []);
    const titulo = `Stock bajo: ${p.nombre}`;
    if (avisos.some(n => n.titulo === titulo && !n.leida)) return;
    this.guardar('notifications', [{
      id: nuevoId(), tipo: 'stock', icon: '⚠️', titulo,
      msg: `${p.stock === 0 ? 'Agotado' : `Quedan ${p.stock} ${p.unit}`}. El mínimo configurado es ${p.minStock}.`,
      time: formatFecha(), leida: false
    }, ...avisos].slice(0, 30));
  }

  // Avisos
  async markNotificationsRead() {
    this.guardar('notifications', this.leer('notifications', []).map(n => ({ ...n, leida: true })));
  }
  async savePushSubscription() {}
}

export const mockDb = new MockDb();
