# AlacenaApp Constitution

## Core Principles

### I. La plata nunca se inventa (NO NEGOCIABLE)

- La app MUST NOT guardar ni mostrar como real un dato que no provenga del usuario o de su ticket.
  Si una lectura falla, MUST decirlo; MUST NOT reemplazarla por datos de ejemplo.
- Un ticket cuyos ítems no cierran con el total impreso MUST quedar pendiente de revisión y
  MUST NOT afectar saldos ni stock hasta que una persona lo confirme.
- Los datos de ejemplo MUST cargarse solo por pedido explícito y en modo local.

Razón: un gasto mal cargado termina en una deuda falsa entre personas que conviven.

### II. Cuentas verificables

- Todo cálculo de dinero, fechas y stock MUST vivir en funciones puras con pruebas automáticas.
- Editar o anular una compra MUST deshacer exactamente lo que la compra hizo en saldos y stock.
- La suma de los saldos de los miembros de una casa MUST ser cero, salvo redondeo.

### III. Privacidad por defecto

- El modo local MUST NOT enviar datos de compras fuera del dispositivo.
- Las claves privadas MUST NOT llegar al navegador ni al repositorio.
- Todo servicio propio que consuma cuota MUST exigir identidad verificada.
- Las imágenes de tickets MUST NOT almacenarse en servidores propios.

### IV. Útil sin conexión

- Consultar datos y cargar compras a mano MUST funcionar sin conexión.
- Lo que necesite red MUST fallar con un mensaje que diga qué hacer.

### V. Costo cero de operación

- Toda función MUST poder operar en los planes gratuitos de Firebase y Cloudflare.
- Las bibliotecas pesadas MUST cargarse solo cuando se usan.

### VI. Simple y en castellano

- Los textos de la interfaz MUST estar en español rioplatense y explicar el próximo paso.
- Una dependencia nueva MUST justificarse en `research.md` de la funcionalidad.

## Restricciones técnicas

React + Vite en el navegador, Firestore y Firebase Auth para datos e identidad, y un único
Cloudflare Worker como servidor. No se usan Cloud Functions. Las reglas de Firestore son la
frontera de seguridad y MUST probarse contra el emulador.

## Flujo de trabajo y calidad

- Cada funcionalidad pasa por especificación, plan, tareas, implementación y convergencia.
- Antes de publicar MUST pasar: pruebas unitarias, pruebas de reglas y build de producción.
- Publicar en producción MUST ser una decisión explícita del dueño del proyecto.

## Governance

Esta constitución prevalece sobre otras prácticas del repositorio. Una enmienda MUST documentar
motivo e impacto y actualizar la versión: MAJOR si quita o redefine un principio, MINOR si agrega
uno, PATCH si solo aclara. Todo plan MUST incluir la verificación contra estos principios.

**Version**: 1.0.0 | **Ratified**: 2026-12-31 | **Last Amended**: 2026-12-31
