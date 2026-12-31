import { describe, it, expect } from 'vitest';
import { parseReceiptText, detectarFecha } from '../parser';
import { evaluarBorrador } from '../verificar';

const HOY = new Date(2026, 11, 31);

const COTO = `       COTO C.I.C.S.A.
   CUIT 30-54808315-6
   PAYSANDU 1842 - CABA
 A CONSUMIDOR FINAL
Fecha 28/12/2026   Hora 19:42
TIQUE FACTURA B  Nro 0214-00093817
--------------------------------------
LECHE ENT LS SACHET 1L
 3 x 1.850,00               5.550,00
PAN LACTAL BIMBO 550G       3.890,00
BANANA ECUADOR
 0,745 kg x 2.400,00        1.788,00
QUESO CREMOSO PAZ 1/2       4.125,50
ACEITE GIRASOL NATURA 1.5L  3.990,00
 DESC 2DA AL 50%             -995,00
DETERG MAGISTRAL 500ML      2.750,00
--------------------------------------
SUBTOTAL                   21.098,50
DTO JUBILADOS              -1.098,50
TOTAL                    $ 20.000,00
VISA DEBITO                20.000,00
SU VUELTO                      0,00
 GRACIAS POR SU COMPRA`;

describe('parseReceiptText', () => {
  it('lee un ticket con cantidades, peso y descuentos', () => {
    const t = parseReceiptText(COTO);
    expect(t).toMatchObject({ comercio: 'Coto', fecha: '28/12/2026', numero: '0214-00093817', total: 20000 });
    expect(t.items).toEqual([
      { nombre: 'LECHE ENT LS SACHET 1L', qty: 3, unit: 'un', importe: 5550 },
      { nombre: 'PAN LACTAL BIMBO 550G', qty: 1, unit: 'un', importe: 3890 },
      { nombre: 'BANANA ECUADOR', qty: 0.745, unit: 'kg', importe: 1788 },
      { nombre: 'QUESO CREMOSO PAZ 1/2', qty: 1, unit: 'un', importe: 4125.5 },
      { nombre: 'ACEITE GIRASOL NATURA 1.5L', qty: 1, unit: 'un', importe: 3990 },
      { nombre: 'DETERG MAGISTRAL 500ML', qty: 1, unit: 'un', importe: 2750 },
    ]);
    expect(t.descuentos.map(d => d.importe)).toEqual([995, 1098.5]);
    expect(evaluarBorrador(t, HOY).ok).toBe(true);
  });

  it('lee la cantidad cuando va antes del producto y descarta códigos de barras', () => {
    const t = parseReceiptText(`SUPERMERCADOS DIA
Fecha: 05/12/26
2 x 1.200,00
7791234567890 HARINA 0000 1KG (21,00) 2.400,00
YERBA PLAYADITO 1KG 5.300,00
TOTAL 7.700,00`);
    expect(t.comercio).toBe('Día');
    expect(t.fecha).toBe('05/12/2026');
    expect(t.items).toEqual([
      { nombre: 'HARINA 0000 1KG', qty: 2, unit: 'un', importe: 2400 },
      { nombre: 'YERBA PLAYADITO 1KG', qty: 1, unit: 'un', importe: 5300 },
    ]);
  });

  it('no toma la dirección como nombre del primer producto', () => {
    const t = parseReceiptText('DIA\nAV RIVADAVIA 1234\n2 x 1.200,00\nHARINA 2.400,00\nTOTAL 2.400,00');
    expect(t.items).toEqual([{ nombre: 'HARINA', qty: 2, unit: 'un', importe: 2400 }]);
  });

  it('lee facturas en columnas con cantidad al final o al principio', () => {
    const t = parseReceiptText(`Carrefour Online
Pedido #8837261
Fecha de compra: 27 de diciembre de 2026
Producto Cantidad Precio Total
Leche entera La Serenísima 1L 3 un $1.850,00 $5.550,00
2 Fideos Matarazzo 500g $1.100,00 $2.200,00
Costo de envío $1.500,00
Total a pagar $9.250,00`);
    expect(t).toMatchObject({ comercio: 'Carrefour', fecha: '27/12/2026', numero: '8837261', total: 9250 });
    expect(t.items.map(i => [i.nombre, i.qty, i.importe])).toEqual([
      ['Leche entera La Serenísima 1L', 3, 5550],
      ['Fideos Matarazzo 500g', 2, 2200],
      ['Costo de envío', 1, 1500],
    ]);
  });

  it('lee pedidos con "2x" adelante', () => {
    const t = parseReceiptText('PedidosYa\n01/12/2026\n2x Gaseosa cola 2.25L $6.200\n1x Papas fritas $1.950\nTotal $8.150');
    expect(t.items.map(i => [i.nombre, i.qty, i.importe])).toEqual([['Gaseosa cola 2.25L', 2, 6200], ['Papas fritas', 1, 1950]]);
  });

  it('usa el último total y no confunde subtotales ni totales de descuento', () => {
    const t = parseReceiptText('Jumbo\n01/12/2026\nCAFE 5.000,00\nSUBTOTAL 5.000,00\nTOTAL DESCUENTOS 500,00\nTOTAL 4.500,00\nTOTAL A PAGAR 4.500,00');
    expect(t.total).toBe(4500);
    expect(t.items).toHaveLength(1);
  });

  it('reconoce descuentos con rayas en lugar de signo menos, como los lee el OCR', () => {
    const t = parseReceiptText('Coto\n01/12/2026\nDETERGENTE 2.750,00\nDESC 2DA AL 50% —995,00\nDTO JUBILADOS —-1.098,50\nTOTAL 656,50');
    expect(t.descuentos.map(d => d.importe)).toEqual([995, 1098.5]);
    expect(t.items).toHaveLength(1);
  });

  it('no toma un número suelto como precio', () => {
    expect(parseReceiptText('Rapiditas Bimbo 275').items).toEqual([]);
  });

  it('devuelve vacío ante texto ilegible', () => {
    const t = parseReceiptText('~~ %% \n ||');
    expect(t).toMatchObject({ items: [], total: null, fecha: '' });
  });
});

describe('detectarFecha', () => {
  it('prefiere la línea rotulada e ignora vencimientos', () => {
    expect(detectarFecha('Inicio de actividades 01/03/1990\nVto CAE 07/01/2027\nFecha 28/12/2026')).toBe('28/12/2026');
  });
  it('rechaza fechas imposibles', () => {
    expect(detectarFecha('31/02/2026')).toBe('');
  });
});
