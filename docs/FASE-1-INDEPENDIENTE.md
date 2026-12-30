# Pereira Finance independiente — Fase 1

Rama: `feature/pereira-finance-independiente` (main y v2.0.0 publicados intactos).

## Arquitectura
- `src/validation.js` validación pura y checksum.
- `src/engine.js` motor financiero único testeable (transferencias ≠ ingreso/gasto).
- `src/db.js` IndexedDB (`state`, `meta`, `migration_log`).
- `src/migrations.js` migración versionada localStorage → IndexedDB con copia
  previa (`pereira-finance-v1-backup-pre-idb`), validación, deduplicación por
  id, verificación de lectura, registro de errores y rollback dejando el
  origen intacto. El origen nunca se borra automáticamente en esta fase.
- `src/domains.js` mapa de dominios sobre el mismo estado/motor.
- `src/sync.js` preparación Supabase: desactivado, sin credenciales;
  conflictos de movimientos/importes/saldos = resolución manual, nunca
  último-cambio automático.
- `src/init.js` arranque: migra, restaura desde IndexedDB si localStorage
  está vacío y espeja cada guardado (debounce 150 ms).
- `app.js` conserva UI y funcionalidades; solo se añadió el espejo a
  IndexedDB en `saveState()`.

## Pruebas
`node tests/fase1.test.js` (datos ficticios de prueba).
Persistencia real en navegador, offline y móvil requieren prueba en
dispositivo/navegador; el service worker cachea los módulos nuevos.
