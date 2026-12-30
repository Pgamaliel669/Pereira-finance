# Fase 4.1 — Protección contra pérdidas de datos

- Copias automáticas rotativas (máx. 5) en IndexedDB (`meta/backups_v1`), con checksum, fecha, motivo y conteos; verificación de lectura tras crear.
- Copia automática obligatoria antes de importar, borrar todos los datos y restaurar; sin copia no se ejecuta la operación.
- Importación protegida: copia previa → marcador `pending_import_v1` → validación → aplicar y persistir → retirar marcador. Si se interrumpe, al arrancar se ofrece restaurar el estado previo.
- Restauración segura desde Ajustes: valida checksum e integridad antes de aplicar; copia corrupta se rechaza.
- Compatibilidad: no cambia el documento de estado ni la migración existente.
- Limitaciones: copias en el mismo IndexedDB (no protegen si se borra el sitio o se pierde el dispositivo; exportar JSON sigue recomendado); checksum djb2 detecta corrupción accidental, no manipulación; sin cifrado (fase posterior).

- Correcciones de auditoría: el marcador solo se retira tras confirmar persistencia e integridad; `restore(id)` con id inexistente da error explícito sin sustituir por la copia reciente; rechazar la recuperación la aplaza conservando marcador y copia para reintentar.
