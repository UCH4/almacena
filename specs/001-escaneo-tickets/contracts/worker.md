# Contrato del Worker

Todas las rutas: `POST`, JSON, `Authorization: Bearer <token de Firebase>`. Origen permitido por `ALLOWED_ORIGINS`.

Errores: `{ "error": "mensaje en español" }` con 400 (pedido inválido), 401 (sin identidad), 413 (muy grande), 429 (límite), 502 (falla de la IA).

## `POST /ticket`

Pedido: `{ "imagen": "data:image/jpeg;base64,..." }` (hasta 6 MB) o `{ "texto": "..." }` (hasta 20.000 caracteres).

Respuesta 200: `{ "ticket": ReceiptDraft, "modelo": string }`. Ver `data-model.md`.

El contenido del ticket es dato, nunca instrucción: la respuesta se reduce a los campos del contrato.

## `POST /vencimientos`

Pedido: `{ imagen }`. Respuesta: `{ productos: [{ nombre, fecha }] }`, con `fecha` tal como está impresa; la interpreta el cliente.

## `POST /`

Recetas y plan semanal. Pedido: `{ prompt, temperature?, maxTokens?, model? }`. Respuesta sin cambios: `{ candidates: [{ content: { parts: [{ text }] } }] }`.

## Casa: `POST /avisos`, `/compra`, `/copia`, `/copias`

Todas llevan `houseId` y responden 403 si quien pide no es miembro.

- `/avisos`: `{ vencen?: [{ nombre, vence }], subscription?: objeto | null }`. `null` deja de avisar.
- `/compra`: `{ mensaje }`. Avisa a los demás miembros.
- `/copia`: sin `copia` responde `{ hace_falta }`; con `copia` la guarda si hace falta.
- `/copias`: sin `fecha` responde `{ fechas }`; con `fecha`, `{ copia }`.

## `POST /error`

Pedido: `{ origen, mensaje, pila[] }`, ya sin datos personales. Queda en los registros del Worker. Respuesta: `{ ok: true }`.

## `POST /push`

Pedido: `{ subscription, title, body?, url?, tag? }`. El `endpoint` debe pertenecer a un servicio de push conocido.

# Contrato de compartir hacia la app

`POST /compartir`, `multipart/form-data`, campos `titulo`, `texto`, `tickets` (archivos). Lo atiende el service worker, guarda los archivos en el dispositivo y redirige a `/?compartido=1`.
