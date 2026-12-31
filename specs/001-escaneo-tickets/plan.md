# Implementation Plan: Escaneo de tickets y app lista para usar

**Branch**: `001-escaneo-tickets` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

## Summary

Un importador lee fotos, PDF y texto, verifica que las cuentas cierren y guarda sin pasos
intermedios. Se apoya en un motor de saldos y stock corregido, un modo local completo y un Worker
con identidad. Decisiones en [research.md](./research.md).

## Technical Context

**Language/Version**: JavaScript (ES2022), React 19

**Primary Dependencies**: Vite 8, Firebase 12, Zod 4, Tesseract.js 7; nuevas: pdfjs-dist, jsqr

**Storage**: Firestore con caché sin conexión; localStorage en modo local

**Testing**: Vitest; emulador de Firestore para reglas

**Target Platform**: Navegadores actuales, instalable en Android, iOS y escritorio; Cloudflare Workers

**Project Type**: Aplicación web con un servicio auxiliar

**Performance Goals**: PDF de 40 ítems < 5 s; foto < 30 s

**Constraints**: planes gratuitos; funciona sin conexión salvo IA; bibliotecas pesadas bajo demanda

**Scale/Scope**: casas de 1 a 10 miembros, hasta unos cientos de compras por año

## Constitution Check

| Principio | Cumplimiento |
|---|---|
| I. La plata nunca se inventa | Se elimina el reemplazo por tickets de ejemplo. Lo que no cierra queda pendiente. |
| II. Cuentas verificables | `balance.js`, `stock.js`, `fechas.js` y `receipts/` son puros y probados. |
| III. Privacidad | Modo local sin red para tickets. Worker con identidad. Imágenes no se guardan. |
| IV. Sin conexión | Incrementos atómicos encolables; lectura local como respaldo. |
| V. Costo cero | Texto sin IA primero; Workers AI gratuito; carga diferida. |
| VI. Simple y en castellano | Dos dependencias, justificadas en R2 y R3. |

Resultado: sin violaciones, antes y después del diseño.

## Project Structure

### Documentation (this feature)

```text
specs/001-escaneo-tickets/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md  tasks.md
├── contracts/worker.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
src/
├── data/catalogo.js              # base precargada
├── services/
│   ├── fechas.js  dinero.js      # formatos argentinos
│   ├── balance.js  stock.js      # efectos de una compra
│   ├── gastos.js                 # gasto por categoría y presupuesto
│   ├── backup.js                 # exportar e importar
│   ├── workerClient.js           # llamadas con identidad
│   └── receipts/
│       ├── parser.js             # texto → borrador
│       ├── verificar.js          # cierre, descuentos, huella, compra
│       ├── qrFiscal.js           # QR de ARCA/AFIP
│       └── leerArchivo.js        # archivo → borrador (navegador)
├── hooks/useImportador.js        # cola de tickets
├── components/ImportadorTickets.jsx
├── pages/                        # Compras, Gastos, Dashboard, Stock + Lista, Mas, Ayuda
└── db/                           # repos de Firestore y mockDb (modo local)
functions/
├── gemini-worker.js              # rutas
└── lib/                          # auth.js, ticket.js, push.js
tests/reglas/                     # reglas de Firestore
```

**Structure Decision**: se mantiene la estructura actual. El Worker reutiliza `verificar.js`, para
que servidor y navegador apliquen el mismo criterio de cierre.
