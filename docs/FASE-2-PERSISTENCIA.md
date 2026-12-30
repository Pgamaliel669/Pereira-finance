# Pereira Finance independiente — Fase 2: persistencia local definitiva

Rama: `feature/pereira-finance-independiente` (main/v2.0.0 intactos, sin despliegue, sin Supabase).

## Arquitectura de persistencia
- **IndexedDB (`pereira-finance`, stores `state`/`meta`/`migration_log`) es la fuente principal de lectura y escritura.**
- Arranque (`src/init.js`): migración versionada si procede → lectura de IndexedDB → `PF_BOOT` entrega el estado a `app.js`, que renderiza con él.
- Escritura (`src/persistence.js`): cola serializada (sin escrituras dobles inconsistentes), revisión monótona, checksum, verificación de lectura tras cada guardado, reintento único y registro de errores. `PF_FLUSH()` en `beforeunload`.
- `saveState()` ya **no escribe datos financieros en localStorage**. localStorage conserva solo el tema y la copia previa de migración (`pereira-finance-v1-backup-pre-idb`), intacta como rollback.
- Recuperación: si IndexedDB no existe/falla, lectura legada de localStorage con aviso visible (`PF_IDB_FALLBACK`); nunca se inventan datos ni se borra el origen.

## Pruebas automáticas ejecutadas
- `node tests/fase1.test.js` y `node tests/fase2.test.js` (cola, revisión, checksum, reintento, persistencia simulada cerrar/abrir con DB en memoria).
- Sintaxis de todos los JS.

## Guía de prueba en navegador real (pendiente de ejecutar en dispositivo)
Servir la rama localmente (p. ej. `npx serve .`) o abrir la vista previa de la rama; **no** usar la URL pública v2.0.0.
1. **PC (Chrome/Edge):** abrir, crear cuenta y movimiento de prueba, cerrar pestaña, reabrir: deben persistir. DevTools → Application → IndexedDB → `pereira-finance` → `state`: documento con `revision` creciente. Activar «Offline» en Network y recargar: la app carga y guarda.
2. **Android (Chrome):** abrir la vista previa, «Añadir a pantalla de inicio», crear datos de prueba, cerrar la app, reabrir desde el icono: persistencia. Modo avión y reabrir: offline.
3. **iPhone (Safari):** abrir, Compartir → «Añadir a pantalla de inicio», repetir persistencia y modo avión. Nota: iOS puede purgar almacenamiento de sitios no usados; la copia JSON exportada sigue siendo el respaldo.
4. **Migración:** con datos v2.0.0 en localStorage, abrir la rama una vez: deben aparecer sin duplicados y la clave de respaldo debe existir.

## Riesgos pendientes
- Persistencia/offline/móvil reales no ejecutados en esta sesión: requieren dispositivo.
- Un solo documento de estado (sin stores por colección): suficiente ahora; trocear si crece.
- Sin sincronización (Fase posterior con aprobación); conflictos futuros con resolución manual, nunca último-cambio automático.
