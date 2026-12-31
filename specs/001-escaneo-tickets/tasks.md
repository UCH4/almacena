# Tasks: Escaneo de tickets y app lista para usar

**Input**: Design documents from `/specs/001-escaneo-tickets/`

**Tests**: incluidas; las exige el principio II de la constitución.

## Phase 1: Setup

- [X] T001 Agregar `pdfjs-dist`, `jsqr` y `@firebase/rules-unit-testing`, y los scripts `test:reglas` en package.json
- [X] T002 [P] Generar íconos con su tamaño real en public/pwa-192x192.png y public/pwa-512x512.png

## Phase 2: Foundational

- [X] T003 [P] Fechas y clave de mes en src/services/fechas.js, según data-model.md `Purchase.fecha`
- [X] T004 [P] Importes argentinos en src/services/dinero.js, según data-model.md `Purchase.total`
- [X] T005 [P] Catálogo de 120 o más productos en src/data/catalogo.js y categorización en src/services/categories.js (FR-015)
- [X] T006 Esquemas en src/services/validation.js, según data-model.md `Purchase.comercio`, `Purchase.quien`, `Purchase.items`, `Purchase.estado`, `Purchase.ticket`, `House.presupuesto`

## Phase 3: User Story 1 - Escanear tickets (P1) 🎯 MVP

**Goal**: varios tickets físicos y virtuales, cargados sin pasos intermedios.

**Independent Test**: foto + PDF juntos producen dos compras correctas.

- [X] T007 [P] [US1] Pruebas de lectura de texto en src/services/receipts/__tests__/parser.test.js
- [X] T008 [P] [US1] Pruebas de cierre, descuentos y huella en src/services/receipts/__tests__/verificar.test.js
- [X] T009 [US1] Analizador en src/services/receipts/parser.js (FR-002)
- [X] T010 [US1] Verificación, prorrateo y huella en src/services/receipts/verificar.js (FR-003, FR-004, FR-005)
- [X] T011 [P] [US1] QR fiscal en src/services/receipts/qrFiscal.js (FR-008)
- [X] T012 [US1] Lectura de PDF, imagen, HTML y texto en src/services/receipts/leerArchivo.js (FR-001, FR-006)
- [X] T013 [P] [US1] Identidad y límite de uso en functions/lib/auth.js (FR-021)
- [X] T014 [US1] Ruta `/ticket` en functions/lib/ticket.js y functions/gemini-worker.js
- [X] T015 [US1] Cliente con identidad en src/services/workerClient.js y src/services/gemini.js
- [X] T016 [US1] Cola con deshacer en src/hooks/useImportador.js (FR-003, FR-007)
- [X] T017 [US1] Interfaz en src/components/ImportadorTickets.jsx y src/pages/Compras.jsx, sin tickets de ejemplo (FR-006, FR-007)

## Phase 4: User Story 2 - Saldos confiables (P1)

**Goal**: el número es correcto tras cargar, editar, anular y saldar.

**Independent Test**: cargar, saldar y anular dejan los saldos esperados.

- [X] T018 [P] [US2] Pruebas de saldos en src/services/__tests__/balance.test.js
- [X] T019 [P] [US2] Pruebas de stock en src/services/__tests__/stock.test.js
- [X] T020 [US2] Motor de saldos y pagos propuestos en src/services/balance.js, según data-model.md `Purchase.isSettlement`, `Purchase.destinatario`, `House.monthlyBalances` (FR-010, FR-011)
- [X] T021 [US2] Cambios de stock en src/services/stock.js, según data-model.md `Product.stock`
- [X] T022 [US2] Lote atómico en src/db/repos/purchase.js, y recálculo según data-model.md `House.saldosVersion` (FR-009, FR-012)
- [X] T023 [US2] Saldos en vivo en src/hooks/useBalances.js y src/hooks/useDataSync.js
- [X] T024 [US2] Unirse y salir en src/db/repos/house.js y firestore.rules, según data-model.md `House.codigoUsado` (FR-013)
- [X] T025 [US2] Pruebas de reglas en tests/reglas/reglas.test.js (SC-007)

## Phase 5: User Story 3 - App con base cargada y sin cuenta (P2)

**Independent Test**: navegador limpio, sin cuenta, los datos persisten.

- [X] T026 [US3] Modo local completo en src/db/mockDb.js y src/db/dbProvider.js (FR-014)
- [X] T027 [US3] Ingreso sin cuenta en src/components/Login.jsx y src/hooks/useAuth.js
- [X] T028 [P] [US3] Copia de seguridad en src/services/backup.js con pruebas (FR-017)
- [X] T029 [US3] Compartir hacia la app en public/sw.js y vite.config.js (FR-016)
- [X] T030 [US3] Página Más en src/pages/Mas.jsx y navegación móvil (FR-022)

## Phase 6: User Story 4 - Presupuesto (P2)

**Independent Test**: tope de $100.000 y gasto de $80.000 muestran 80 %.

- [X] T031 [P] [US4] Gasto por categoría y avance en src/services/gastos.js con pruebas (FR-018)
- [X] T032 [US4] Presupuesto y filtro mensual corregido en src/pages/Gastos.jsx y src/pages/Dashboard.jsx

## Phase 7: User Story 5 - Lista de compras (P3)

**Independent Test**: un producto bajo mínimo se sugiere, se agrega y se tilda.

- [X] T033 [US5] Lista en src/pages/Lista.jsx, según data-model.md `House.listaCompras` (FR-019)
- [X] T034 [US5] Buscador y autocompletado en src/pages/Stock.jsx (FR-015, FR-020)

## Phase 8: Polish

- [X] T035 [P] Push según RFC 8291 en functions/lib/push.js con pruebas (R8)
- [X] T036 [P] Ayuda en src/pages/Ayuda.jsx (FR-023)
- [X] T037 [P] Actualizar README.md, AGENTS.md, TASKS.md y .env.example
- [X] T038 Ejecutar quickstart.md en el navegador, incluida la lectura de una foto con IA (SC-002)

## Phase 9: Heladera, vencimientos y recetas (pedido del 31/12/2026)

- [X] T039 Heladera visual y ajuste manual en src/components/Heladera.jsx y src/pages/Stock.jsx (FR-024)
- [X] T040 Vencimientos por foto en src/services/vencimientos.js, src/components/Vencimientos.jsx y functions/lib/vencimiento.js (FR-025, FR-026)
- [X] T041 Recetario, plato según actividad, momentos y rendimiento en src/data/recetas.js, src/services/recetas.js y src/pages/Recetas.jsx (FR-027, FR-028)
- [X] T042 Modo oscuro en src/services/tema.js y src/index.css (FR-029)
- [X] T043 Cuántos comen, qué falta y descuento confirmado en src/components/CierreReceta.jsx (FR-030)
- [X] T044 Filtro de dietas en src/services/recetas.js y src/services/gemini.js (FR-031)
- [X] T045 Pruebas automáticas, registro de fallas y recorte de consumo (README, ADR-8)
- [X] T046 Avisos de vencimientos y compras en functions/lib/casa.js, src/services/avisos.js y src/hooks/useAvisos.js (FR-032)
- [X] T047 Copia semanal y restauración en src/pages/Mas.jsx (FR-033)
- [X] T048 Entorno de prueba con emuladores: `npm run dev:prueba`
- [X] T049 Comparación de precios en src/services/precios.js, src/pages/Precios.jsx y src/pages/Lista.jsx (FR-034)
- [X] T050 Aviso de deudas saldadas y envío al cerrar la app en src/services/avisos.js y functions/lib/casa.js (FR-032)

## Dependencies & Execution Order

Setup → Foundational → US1 y US2 → US3, US4 y US5 → Polish. T017 depende de T016; T022 de T020 y T021.
US1 confirma compras a través de T022, así que ambas P1 se entregan juntas.

## Parallel Example

T003, T004 y T005 no comparten archivos. T007 y T008 pueden escribirse antes que T009 y T010.

## Implementation Strategy

MVP: fases 1 a 4. Después, cada historia agrega valor por separado.
