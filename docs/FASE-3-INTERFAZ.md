# Fase 3 — Integración de interfaz y motor financiero

Rama: `feature/pereira-finance-independiente`. Sin main, sin fusión,
sin despliegue, sin Supabase.

## Integración
- Dashboard, cuentas, movimientos, ingresos, gastos, transferencias,
  presupuestos, deudas, objetivos y gráfico leen el estado cargado
  desde IndexedDB en el arranque (`PF_BOOT`) y cada operación se
  persiste solo en IndexedDB mediante la cola de la Fase 2.
- `src/ui.js`: validación previa a guardar (estado inconsistente no
  se escribe y se avisa), saldo tras operación y filtro de historial
  sin acentos. Historial, filtros, búsqueda, edición y deshacer se
  conservan; claro/oscuro y responsive existentes se mantienen.
- Indicador de estado de persistencia en Ajustes → Tus datos.

## Pruebas ejecutadas (aquí)
- `node tests/fase1.test.js`, `fase2.test.js`, `fase3.test.js`:
  ingreso/gasto/transferencia contra IndexedDB simulada, saldos tras
  operación, validación que bloquea duplicados, filtro sin acentos y
  cerrar/abrir simulado sin pérdida.

## Pruebas físicas pendientes (no ejecutadas aquí)
1. Servir esta rama (no la URL pública v2.0.0) en PC, Android e iPhone.
2. Crear cuenta, ingreso, gasto y transferencia de prueba; comprobar
   saldos y gráfico; cerrar y reabrir: los datos siguen.
3. Editar y eliminar un movimiento y deshacerlo.
4. Modo avión: la app abre y guarda; al volver la conexión no se
   pierde nada (aún no hay sincronización).
5. Instalar en pantalla de inicio (Android/iPhone) y comprobar
   claro/oscuro y navegación inferior.
