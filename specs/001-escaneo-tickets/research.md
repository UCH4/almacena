# Research: Escaneo de tickets y app lista para usar

## R1. Lectura de fotos

- **Decision**: Worker propio con Workers AI. Primero `@cf/meta/llama-4-scout-17b-16e-instruct`; si la lectura no cierra con el total, el teléfono la contrasta con su propio OCR y gana la que cierre. `@cf/google/gemma-4-26b-a4b-it` queda como respaldo si el primero no responde; Gemini, solo si hay clave configurada.
- **Por qué no un segundo modelo**: con una foto torcida y oscura, scout + gemma tardó 54 s y no resolvió. El OCR local la leyó exacta en 2 s. Pedirle a scout que releyera sabiendo el total lo llevó a inventar importes que casi cerraban; por eso también la tolerancia es de $1 y no porcentual.
- **Rationale**: prueba del 31/12/2026 con un mismo ticket (peso, promoción por línea y descuento global):

  | Modelo | Tiempo | Resultado |
  |---|---|---|
  | llama-4-scout | 7,7 s | Exacto |
  | gemma-4-26b | 23,6 s | Exacto |
  | mistral-small-3.1 | 8,1 s | Mal: leyó 5.550,00 como 5,55 |
  | gemma-4-26b en modo JSON | 59,6 s | Respuesta degenerada |

  Es una sola imagen sintética: orienta la elección, no mide precisión en tickets reales. Por eso la decisión de confirmar no depende del modelo sino de que las cuentas cierren.
- **Alternatives considered**: solo Tesseract (precisión baja en papel térmico); `gemini-2.0-flash`, que usaba el proyecto, fue discontinuado.

## R2. Tickets digitales

- **Decision**: extraer el texto del PDF en el navegador con `pdfjs-dist` e interpretarlo con un analizador propio. Si no cierra, se envía el texto (con cuenta) o se lee la página como imagen.
- **Rationale**: exacto, gratis, inmediato y privado.
- **Dependencia nueva**: `pdfjs-dist`; se carga solo al abrir un PDF.

## R3. QR fiscal

- **Decision**: leerlo con `jsqr` y usar fecha, CUIT, número y total como referencia.
- **Rationale**: es un dato oficial y sin error de lectura. `BarcodeDetector` no existe en Safari.
- **Dependencia nueva**: `jsqr`; se carga solo al procesar una imagen.

## R4. Subir de una sin ensuciar las cuentas

- **Decision**: todo ticket se guarda; `confirmada` si pasa las verificaciones, `pendiente` si no.
- **Rationale**: reutiliza un estado que ya existía y que saldos y stock ya ignoran. La revisión se comparte entre convivientes y sobrevive a cerrar la app.

## R5. Saldos consistentes

- **Decision**: incrementos atómicos (`increment`) en el mismo lote que la compra, y recálculo completo una vez por casa (`saldosVersion: 2`).
- **Rationale**: el esquema previo leía y reescribía el mapa entero: perdía cambios simultáneos y no funcionaba bien sin conexión. Una transacción tampoco sirve sin conexión.

## R6. Unirse con código

- **Decision**: la persona escribe `codigoUsado` al agregarse y la regla lo compara con el código de la casa; solo puede tocar su propia pertenencia.
- **Rationale**: la regla previa no verificaba el código, y el cliente leía la casa antes de ser miembro, lo que las reglas prohíben: unirse no podía funcionar.

## R7. Identidad en el Worker

- **Decision**: verificar el token de Firebase (RS256, claves públicas de Google) con Web Crypto y limitar por usuario con el binding de rate limit.
- **Rationale**: hoy cualquiera puede gastar la cuota.

## R8. Avisos push

- **Decision**: reescribir el cifrado según RFC 8291 y 8292 y probarlo con el vector oficial.
- **Rationale**: la implementación previa no podía funcionar: importaba mal la clave privada, armaba mal el encabezado y mezclaba dos esquemas.
