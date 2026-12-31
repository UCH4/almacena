# Data Model

Los campos marcados (nuevo) no existían. Nada de lo previo se elimina.

## Purchase — `houses/{id}/purchases/{id}`

| Campo | Regla |
|---|---|
| `fecha` | Obligatorio, `DD/MM/AAAA` con ceros. Se toleran fechas viejas sin ceros al leer. |
| `comercio` | Obligatorio, 1 a 80 caracteres. |
| `quien` | Obligatorio, uid de un miembro. |
| `items` | 1 a 300. Cada uno: `nombre`, `qty` > 0 con decimales, `unit`, `precio` unitario ≥ 0, `consumidores` ≥ 1, `shared`, `cat` (nuevo, opcional). |
| `total` | Obligatorio, ≥ 0. En tickets es el importe pagado. |
| `estado` | `pendiente`, `confirmada` o `anulada`. |
| `isSettlement` | Opcional. Marca un pago. |
| `destinatario` | (nuevo) uid que recibe el pago. Obligatorio en pagos nuevos. |
| `ticket` | (nuevo, opcional) `{ origen, numero, huella, motivos[] }`. `origen`: `foto`, `pdf`, `texto`. |

Transiciones: `pendiente → confirmada`, `pendiente → anulada`, `confirmada → anulada`. `anulada` es final.

Efecto sobre saldos y stock = efecto(estado nuevo) − efecto(estado anterior). Solo `confirmada` tiene efecto.

## Product — `houses/{id}/products/{id}`

Se identifica por nombre normalizado: sin tildes, mayúsculas, puntuación ni espacios dobles. `stock` ≥ 0. `vence` (nuevo, opcional, `DD/MM/AAAA`): el más próximo; se borra al terminarse. `lugar` (nuevo, opcional): `heladera`, `freezer` o `alacena`.

## House — `houses/{id}`

| Campo | Regla |
|---|---|
| `monthlyBalances` | `AAAA-MM` → `{ totalSpent, byMember: { uid: { paid, shouldPay, settlementsOut, settlementsIn } } }` |
| `saldosVersion` | (nuevo) `2` cuando ya se recalculó. |
| `presupuesto` | (nuevo) `{ total, porCategoria: { cat: monto } }`, montos ≥ 0; 0 = sin tope. |
| `listaCompras` | (nuevo) mapa `id → { nombre, listo, creado }`. Mapa y no lista, para no pisar cambios simultáneos. |
| `codigoUsado` | (nuevo) código presentado por el último miembro que se unió. |

Saldo de un miembro = `paid − shouldPay + settlementsOut − settlementsIn`.

## ReceiptDraft (en memoria)

`{ comercio, fecha, numero, items: [{ nombre, qty, unit, importe }], descuentos: [{ nombre, importe }], total }`

Huella: número de comprobante + total + fecha si hay número; si no, comercio + fecha + total + cantidad de ítems.

## Backup

`{ app: "alacena", version: 1, creado, house, purchases[], products[] }`. Importar es idempotente: cada compra conserva un id derivado del original.
