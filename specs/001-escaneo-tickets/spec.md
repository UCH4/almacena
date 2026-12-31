# Feature Specification: Escaneo de tickets y app lista para usar

**Feature Branch**: `001-escaneo-tickets`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "Terminar la app web para administrar los gastos en comida y supermercado. Faltaba que escanee tickets tanto virtuales como físicos y los suba de una. Definir con criterio de ingeniero qué falta para que sea útil; al ser web, puede tener una base cargada para usarla como app."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Escanear tickets y subirlos de una (Priority: P1)

Una persona vuelve del súper con tickets de papel, o recibe la factura por mail o WhatsApp. Elige
uno o varios archivos juntos (fotos, capturas, PDF, páginas o texto) y la app los lee y los
registra sin más pasos. Los que se leen con certeza quedan confirmados; los dudosos quedan
pendientes con el motivo a la vista.

**Why this priority**: Es la función pedida y la que decide si la app se usa: cargar 40 ítems a
mano no lo hace nadie.

**Independent Test**: Seleccionar juntos una foto de un ticket y un PDF de una compra online y
comprobar que aparecen dos compras con comercio, fecha, ítems y total correctos.

**Acceptance Scenarios**:

1. **Given** un PDF digital cuyos ítems suman el total, **When** lo elijo, **Then** se crea una compra confirmada con la fecha del ticket (no la de hoy) y el stock se actualiza.
2. **Given** tres archivos distintos, **When** los elijo juntos, **Then** se procesan todos y veo el estado de cada uno, aunque uno falle.
3. **Given** un ticket cuyos ítems no suman el total, **When** se procesa, **Then** queda pendiente con el motivo y no modifica saldos ni stock hasta que lo confirmo.
4. **Given** un ticket ya cargado, **When** lo vuelvo a subir, **Then** no se duplica y se me avisa.
5. **Given** una foto ilegible, **When** se procesa, **Then** se informa el error y se ofrece cargar a mano; no se guarda ningún dato inventado.
6. **Given** una compra subida automáticamente, **When** toco "Deshacer", **Then** se anula y se revierten saldos y stock.
7. **Given** el celular, **When** toco "Sacar foto", **Then** se abre la cámara directamente.

---

### User Story 2 - Saldos en los que se puede confiar (Priority: P1)

Quienes conviven miran quién le debe a quién y saldan la deuda. El número tiene que ser correcto
después de cargar, editar, anular o saldar, con dos o más miembros.

**Why this priority**: Con carga automática, un error de cálculo se multiplica en cada ticket. Hoy
saldar una deuda no la reduce y confirmar una compra pendiente no impacta en el saldo.

**Independent Test**: Cargar una compra compartida, saldar, y verificar que la deuda queda en cero;
anular y verificar que vuelve al valor anterior.

**Acceptance Scenarios**:

1. **Given** que A le debe $1.000 a B, **When** se registra el pago, **Then** ambos quedan en cero.
2. **Given** una compra confirmada, **When** la edito o anulo, **Then** saldos y stock reflejan solo el estado nuevo.
3. **Given** tres miembros, **When** hay deudas cruzadas, **Then** veo la lista de pagos que deja a todos en cero.
4. **Given** una casa con saldos calculados por la versión anterior, **When** se abre, **Then** se recalculan desde las compras.
5. **Given** un código de invitación válido, **When** una persona nueva lo ingresa, **Then** se une a la casa; sin el código no puede entrar.

---

### User Story 3 - Usarla como app, con base cargada y sin cuenta (Priority: P2)

Alguien entra a la web y la usa en el momento, sin registrarse. Encuentra un catálogo de productos
de supermercado ya cargado, la instala en el teléfono y los datos quedan en su dispositivo.

**Why this priority**: Baja la barrera de entrada y cubre el uso personal.

**Independent Test**: En un navegador limpio, elegir "Usar sin cuenta", agregar un producto con
autocompletado, cargar una compra, cerrar y volver a abrir: todo sigue ahí.

**Acceptance Scenarios**:

1. **Given** la pantalla de ingreso, **When** elijo usar sin cuenta, **Then** entro sin datos ficticios y con el catálogo disponible.
2. **Given** el modo local, **When** agrego convivientes por nombre, **Then** puedo dividir gastos con ellos.
3. **Given** la app instalada en Android, **When** comparto un PDF o foto desde otra app hacia AlacenaApp, **Then** se procesa como en la historia 1.
4. **Given** datos cargados, **When** exporto una copia y la importo en otro dispositivo o en una casa con cuenta, **Then** las compras y productos aparecen sin duplicarse.

---

### User Story 4 - Controlar en qué se va la plata (Priority: P2)

La persona fija un presupuesto mensual, total y por categoría, y ve cuánto lleva gastado.

**Why this priority**: Convierte el registro en decisiones.

**Independent Test**: Fijar un tope de $100.000, cargar $80.000 y ver el 80 % usado.

**Acceptance Scenarios**:

1. **Given** un presupuesto por categoría, **When** cargo un ticket, **Then** el avance se actualiza solo.
2. **Given** que superé un tope, **When** miro el inicio, **Then** se distingue claramente.
3. **Given** compras en el mes, **When** filtro por ese mes o exporto, **Then** aparecen todos sus ítems.

---

### User Story 5 - Lista de compras que se arma sola (Priority: P3)

Antes de ir al súper, la persona abre una lista con lo que está por debajo del mínimo, agrega lo
que falta y va tildando.

**Why this priority**: Cierra el ciclo entre stock y compra.

**Independent Test**: Dejar un producto bajo mínimo y ver que se sugiere; agregarlo, tildarlo y limpiar.

**Acceptance Scenarios**:

1. **Given** productos bajo el mínimo, **When** abro la lista, **Then** aparecen sugeridos.
2. **Given** una casa compartida, **When** dos personas agregan ítems a la vez, **Then** no se pisan.

### Edge Cases

- Descuentos y promociones: se reparten entre los ítems para que la suma dé lo pagado.
- Productos por peso: se conservan los decimales (0,745 kg).
- El mismo producto repetido en un ticket suma una sola vez por línea y no duplica el producto.
- Ticket con total pero sin ítems legibles: queda pendiente con una línea "Compra sin detalle".
- PDF escaneado (sin texto): se lee como imagen. PDF con contraseña: error claro.
- Fecha ausente, futura o de más de un año: pendiente de revisión.
- Archivos de más de 15 MB o de tipo no admitido: se rechazan con explicación.
- Sin conexión o sin cuenta: la foto se lee en el dispositivo, con menor precisión.
- Compra anulada dos veces: la segunda no tiene efecto.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST aceptar uno o varios archivos por vez: imágenes, PDF, HTML y texto, además de texto pegado, y ofrecer acceso directo a la cámara.
- **FR-002**: El sistema MUST extraer comercio, fecha, número, ítems (nombre, cantidad, unidad, precio), descuentos y total.
- **FR-003**: El sistema MUST guardar cada ticket sin pasos intermedios: confirmado si cumple todas las verificaciones; pendiente, con motivos, si no.
- **FR-004**: Las verificaciones MUST ser: total presente, al menos un ítem, suma de ítems menos descuentos igual al total con tolerancia de $1, fecha válida y comercio identificado.
- **FR-005**: El sistema MUST detectar tickets ya cargados y no duplicarlos.
- **FR-006**: El sistema MUST NOT sustituir una lectura fallida por datos de ejemplo.
- **FR-007**: El usuario MUST poder deshacer una carga automática y confirmar, corregir o anular una pendiente.
- **FR-008**: Si el comprobante trae QR fiscal, el sistema MUST usar su total y fecha como referencia.
- **FR-009**: Crear, confirmar, editar y anular una compra MUST actualizar saldos y stock de forma consistente, incluso con cambios simultáneos.
- **FR-010**: Registrar un pago MUST reducir la deuda del pagador y el crédito del receptor por el mismo monto.
- **FR-011**: El sistema MUST proponer los pagos necesarios para saldar una casa de N miembros.
- **FR-012**: El sistema MUST recalcular los saldos históricos una vez por casa y permitir hacerlo a pedido.
- **FR-013**: Solo quien conoce el código de invitación MUST poder unirse, y los códigos MUST NOT ser listables.
- **FR-014**: El sistema MUST permitir usar la app sin cuenta, guardando en el dispositivo y sin enviar tickets a servidores.
- **FR-015**: El sistema MUST incluir un catálogo precargado de al menos 120 productos con categoría y unidad, usado para autocompletar y categorizar.
- **FR-016**: La app MUST ser instalable y recibir archivos compartidos desde otras apps donde la plataforma lo permita.
- **FR-017**: El usuario MUST poder exportar e importar una copia completa sin generar duplicados.
- **FR-018**: El usuario MUST poder fijar presupuesto mensual total y por categoría y ver su avance.
- **FR-019**: El usuario MUST poder mantener una lista de compras con sugerencias por stock bajo.
- **FR-020**: El usuario MUST poder buscar en el stock por texto.
- **FR-021**: Los servicios de lectura con IA y de avisos MUST exigir una cuenta verificada y limitar el uso por persona.
- **FR-022**: Todas las funciones, incluidas invitación, avisos y cierre de sesión, MUST ser accesibles desde el celular.
- **FR-023**: La app MUST incluir una ayuda que explique cada función en lenguaje simple.
- **FR-024**: El stock MUST poder verse como heladera, freezer y alacena, y ajustarse a mano sumando o restando.
- **FR-025**: El usuario MUST poder cargar vencimientos desde una o varias fotos, o a mano. Una fecha leída MUST confirmarse antes de guardarse.
- **FR-026**: La app MUST avisar lo que vence en 3 días o menos y priorizarlo en las recetas; lo vencido MUST NOT usarse.
- **FR-027**: Las recetas MUST funcionar sin IA y adaptarse a stock, actividad física, dieta, personas y días a cubrir, sin hablar de calorías ni de bajar de peso.
- **FR-028**: Cada receta MUST indicar trabajo activo, porciones y días que dura (máximo 3), y MUST existir un modo para semanas de poco tiempo.
- **FR-030**: Al terminar una receta la app MUST preguntar qué se usó, permitir corregirlo y recién entonces descontarlo.
- **FR-031**: Toda sugerencia de la IA MUST pasar por un filtro propio de dietas antes de mostrarse o guardarse.
- **FR-032**: Con avisos activados, la app MUST avisar aunque esté cerrada lo que vence hoy o mañana y las compras y pagos que registran otros miembros. MUST dejar de hacerlo al desactivar, salir de la casa o cerrar sesión.
- **FR-033**: Con cuenta, MUST guardarse una copia semanal accesible solo para miembros, nunca armada con datos incompletos.
- **FR-034**: La app MUST mostrar cómo cambió el precio de cada producto y dónde salió menos, comparando comercios solo con precios de los últimos 45 días. Unir nombres distintos MUST ser decisión de la persona.
- **FR-029**: La app MUST ofrecer tema claro, oscuro y automático, con contraste de texto de al menos 4,5:1.

### Key Entities

- **Compra**: gasto con comercio, fecha, pagador, ítems, total y estado (pendiente, confirmada, anulada). Puede tener un ticket de origen.
- **Ticket**: datos de origen de una compra: medio, número, huella para detectar duplicados y motivos de revisión.
- **Pago**: transferencia entre dos miembros que reduce una deuda.
- **Producto**: existencia en la alacena con categoría, unidad, stock y mínimo.
- **Casa**: miembros, categorías, saldos, presupuesto y lista de compras.
- **Producto de catálogo**: referencia precargada, de solo lectura.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Cargar un ticket requiere como máximo 3 toques desde la pantalla de inicio.
- **SC-002**: Un ticket digital de 40 ítems queda registrado en menos de 5 segundos; una foto, en menos de 30.
- **SC-003**: El 100 % de los tickets que se confirman solos tiene ítems que cierran con el total impreso.
- **SC-004**: Ninguna lectura fallida genera una compra con datos ficticios.
- **SC-005**: Después de saldar todos los pagos propuestos, todos los saldos quedan en cero (±$1).
- **SC-006**: Una persona nueva sin cuenta registra su primera compra en menos de 2 minutos.
- **SC-007**: Una persona ajena a una casa no puede leer sus datos ni unirse sin el código.

## Assumptions

- "Subirlos de una" significa sin pantalla de confirmación previa y de a varios; se compensa con "Deshacer" y con el estado pendiente para los dudosos.
- "Virtuales" incluye PDF, captura de pantalla y mail o página guardados. Leer la casilla de mail automáticamente queda fuera.
- "Base cargada" es un catálogo de productos, no compras ficticias. Los precios quedan fuera porque envejecen.
- Los tickets son argentinos: pesos, fechas día/mes/año, coma decimal.
- Por defecto el gasto escaneado lo paga quien lo sube y se divide entre todos los miembros.
- Compartir desde otra app hacia la web instalada no está disponible en iPhone; ahí se usa el selector de archivos.
- Fuera de alcance: dictado por voz, comparación de precios entre comercios, modo claro, traducción.
