# AlacenaApp — guía para retomar

Actualizado: 31/12/2026. Especificación, plan y tareas: `specs/001-escaneo-tickets/`. Principios: `.specify/memory/constitution.md`.

## Comandos

```bash
npm run dev
npx vitest run         # cálculos, tickets, vencimientos, recetas, push, Worker
npm run test:reglas    # reglas de Firestore (Java 21: anteponer PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH)
npm run build && npx eslint .
```

## Producción

- Frontend: `https://almacena-38e31.web.app` · Worker: `https://littlecheft.almacena-gemini.workers.dev`
- **Reglas, Worker y frontend se publican juntos**: el Worker exige sesión y el frontend viejo no la envía.

```bash
npm run build
firebase deploy --only firestore:rules --project almacena-38e31
(cd functions && npx wrangler deploy)
firebase deploy --only hosting --project almacena-38e31
```

Secretos del Worker: `VAPID_PRIVATE_KEY` ya está cargada; es la pareja de `VAPID_PUBLIC_KEY`, si se cambia una hay que cambiar las dos (en `wrangler.toml` y `src/services/pushNotifications.js`). `GEMINI_API_KEY` es un respaldo opcional: `cd functions && npx wrangler secret put GEMINI_API_KEY`.

## Fallas

La app envía sus errores a `POST /error`, sin compras ni nombres. Se ven en Cloudflare → Workers → littlecheft → Logs, o con `cd functions && npx wrangler tail`.

GitHub Actions (`.github/workflows/pruebas.yml`) corre lint, pruebas, build y reglas en cada PR y en main. No publica nada.

## Pendiente

- Probar push en un dispositivo real y la lectura con IA con tickets reales variados.
- Avisar por push las compras nuevas; hoy solo se envía el aviso de prueba.
- `.npm_cache` ya no se versiona, pero sigue en el historial de git.
- Copias automáticas de la base y un proyecto de Firebase para pruebas.
