// Datos de demostración. Solo se cargan a pedido y en modo local.
// "T" y "S" se reemplazan por miembros reales al cargarlos; las fechas se corren al mes actual.
export const COMPRAS_EJEMPLO = [
  {
    id: 1,
    fecha: '05/06/2026',
    comercio: 'Carrefour',
    quien: 'T',
    items: [
      { nombre: 'Leche entera 1L', qty: 3, unit: 'un', precio: 1850, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Milanesas de ternera', qty: 1, unit: 'kg', precio: 8400, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Yogur natural', qty: 4, unit: 'un', precio: 920, consumidores: ['T'], shared: false },
      { nombre: 'Aceite girasol 1.5L', qty: 1, unit: 'un', precio: 2200, consumidores: ['T', 'S'], shared: true },
    ],
    total: 18470,
    estado: 'confirmada'
  },
  {
    id: 2,
    fecha: '02/06/2026',
    comercio: 'Coto',
    quien: 'S',
    items: [
      { nombre: 'Arroz largo fino 1kg', qty: 2, unit: 'un', precio: 1400, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Fideos spaghetti 500g', qty: 3, unit: 'un', precio: 950, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Champú (S)', qty: 1, unit: 'un', precio: 3200, consumidores: ['S'], shared: false },
      { nombre: 'Tomate perita lata', qty: 4, unit: 'un', precio: 780, consumidores: ['T', 'S'], shared: true },
    ],
    total: 14480,
    estado: 'confirmada'
  },
  {
    id: 3,
    fecha: '28/05/2026',
    comercio: 'Día',
    quien: 'T',
    items: [
      { nombre: 'Banana 1kg', qty: 2, unit: 'kg', precio: 1200, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Manzana 1kg', qty: 1, unit: 'kg', precio: 1800, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Proteína whey (T)', qty: 1, unit: 'un', precio: 12000, consumidores: ['T'], shared: false },
    ],
    total: 16200,
    estado: 'confirmada'
  },
  {
    id: 4,
    fecha: '20/05/2026',
    comercio: 'Jumbo',
    quien: 'S',
    items: [
      { nombre: 'Queso cremoso 250g', qty: 2, unit: 'un', precio: 2100, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Manteca 200g', qty: 1, unit: 'un', precio: 1450, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Mermelada frutilla', qty: 1, unit: 'un', precio: 1200, consumidores: ['S'], shared: false },
    ],
    total: 7850,
    estado: 'confirmada'
  },
  {
    id: 5,
    fecha: '10/05/2026',
    comercio: 'Carrefour',
    quien: 'T',
    items: [
      { nombre: 'Detergente 750ml', qty: 2, unit: 'un', precio: 980, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Esponjas x3', qty: 1, unit: 'un', precio: 650, consumidores: ['T', 'S'], shared: true },
    ],
    total: 2610,
    estado: 'pendiente'
  },
  {
    id: 6,
    fecha: '15/06/2026',
    comercio: 'Jumbo',
    quien: 'S',
    items: [
      { nombre: 'Cerveza Rubia 1L', qty: 6, unit: 'un', precio: 2100, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Gaseosa Cola 2.25L', qty: 2, unit: 'un', precio: 3100, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Vino Malbec 750ml', qty: 1, unit: 'un', precio: 4800, consumidores: ['S'], shared: false },
      { nombre: 'Papas Fritas 250g', qty: 3, unit: 'un', precio: 1950, consumidores: ['T', 'S'], shared: true },
    ],
    total: 30150,
    estado: 'confirmada'
  },
  {
    id: 7,
    fecha: '20/06/2026',
    comercio: 'ChangoMás',
    quien: 'T',
    items: [
      { nombre: 'Leche Descremada 1L', qty: 4, unit: 'un', precio: 1550, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Detergente 500ml', qty: 1, unit: 'un', precio: 1250, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Lavandina 2L', qty: 1, unit: 'un', precio: 1100, consumidores: ['T', 'S'], shared: true },
      { nombre: 'Queso Rallado 120g', qty: 2, unit: 'un', precio: 980, consumidores: ['T'], shared: false },
    ],
    total: 11470,
    estado: 'confirmada'
  }
];

export const PRODUCTOS_EJEMPLO = [
  { id: 1, nombre: 'Leche entera 1L', cat: 'lácteos', unit: 'unidades', stock: 2, minStock: 3, consumidores: ['T', 'S'] },
  { id: 2, nombre: 'Milanesas de ternera', cat: 'carnes', unit: 'kg', stock: 0.5, minStock: 1, consumidores: ['T', 'S'] },
  { id: 3, nombre: 'Arroz largo fino 1kg', cat: 'despensa', unit: 'unidades', stock: 2, minStock: 0.5, consumidores: ['T', 'S'] },
  { id: 4, nombre: 'Fideos spaghetti 500g', cat: 'despensa', unit: 'unidades', stock: 3, minStock: 1, consumidores: ['T', 'S'] },
  { id: 5, nombre: 'Aceite girasol 1.5L', cat: 'despensa', unit: 'unidades', stock: 1, minStock: 1, consumidores: ['T', 'S'] },
  { id: 6, nombre: 'Yogur natural', cat: 'lácteos', unit: 'unidades', stock: 4, minStock: 2, consumidores: ['T'] },
  { id: 7, nombre: 'Banana 1kg', cat: 'verduras', unit: 'kg', stock: 1.5, minStock: 1, consumidores: ['T', 'S'] },
  { id: 8, nombre: 'Manzana 1kg', cat: 'verduras', unit: 'kg', stock: 0.3, minStock: 1, consumidores: ['T', 'S'] },
  { id: 9, nombre: 'Queso cremoso 250g', cat: 'lácteos', unit: 'unidades', stock: 1, minStock: 1, consumidores: ['T', 'S'] },
  { id: 10, nombre: 'Manteca 200g', cat: 'lácteos', unit: 'unidades', stock: 1, minStock: 1, consumidores: ['T', 'S'] },
  { id: 11, nombre: 'Tomate perita lata', cat: 'despensa', unit: 'unidades', stock: 4, minStock: 2, consumidores: ['T', 'S'] },
  { id: 12, nombre: 'Proteína whey (T)', cat: 'despensa', unit: 'unidades', stock: 1, minStock: 1, consumidores: ['T'] },
  { id: 13, nombre: 'Cerveza Rubia 1L', cat: 'bebidas', unit: 'unidades', stock: 4, minStock: 3, consumidores: ['T', 'S'] },
  { id: 14, nombre: 'Gaseosa Cola 2.25L', cat: 'bebidas', unit: 'unidades', stock: 1, minStock: 2, consumidores: ['T', 'S'] },
  { id: 15, nombre: 'Vino Malbec 750ml', cat: 'bebidas', unit: 'unidades', stock: 2, minStock: 1, consumidores: ['S'] },
  { id: 16, nombre: 'Agua Mineral 2L', cat: 'bebidas', unit: 'unidades', stock: 3, minStock: 2, consumidores: ['T', 'S'] },
  { id: 17, nombre: 'Detergente 500ml', cat: 'limpieza', unit: 'unidades', stock: 1, minStock: 1, consumidores: ['T', 'S'] },
  { id: 18, nombre: 'Lavandina 2L', cat: 'limpieza', unit: 'unidades', stock: 2, minStock: 1, consumidores: ['T', 'S'] }
];
