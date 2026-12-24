# PLAN FASE 2.0 — Gestión financiera ampliada

Rama: `feature/fase-2` (desde `main`, commit a10e42b).
Versión estable intacta: v1.2.0 en `main`. Nada de esta fase se publica como
estable hasta verificarlo y fusionarlo con autorización de Gamaliel.

## 1. Arquitectura actual (inspeccionada)

- `index.html` (302 líneas): 9 pantallas, barra inferior + menú, formularios.
- `styles.css` (170 líneas): identidad esmeralda/grafito/dorado, claro/oscuro,
  mobile first.
- `app.js` (556 líneas): estado único en localStorage (`pereira-finance-v1`),
  colecciones accounts, movements, budgets, payments, debts, goals; importes
  en céntimos enteros; `sanitizeState()` valida al cargar e importar;
  `adjustAccount()` mantiene saldos al crear/editar/borrar movimientos;
  render por pantalla; gráfico canvas propio; export/import JSON validado.
- `manifest.json` + `sw.js` (caché v3): PWA instalable, rutas relativas.
- Sin frameworks, sin backend, sin red: todo local.

## 2. Módulos de la Fase 2

### 2.1 Transferencias entre cuentas
- Nuevo tipo de movimiento `transfer` con `fromAccountId` y `toAccountId`.
- No cuenta como ingreso ni gasto en dashboard, presupuestos ni revisión.
- Saldo origen −importe, destino +importe, en la misma operación.
- Validación: origen ≠ destino, importe > 0, cuentas existentes.
- Editar/borrar una transferencia revierte ambos saldos.
- Historial la muestra como «Transferencia A → B».

### 2.2 Categorías personalizadas
- Nueva colección `categories`: {id, name, kind: income|expense, color}.
- Categorías base actuales se siembran una sola vez como editables.
- Crear, renombrar y eliminar; al eliminar, movimientos y presupuestos de esa
  categoría pasan a «Sin categoría» (nunca se borran movimientos).
- Selectores de formularios y filtros leen de la colección.

### 2.3 Buscador y filtros de movimientos
- Buscador por concepto (texto, sin distinguir mayúsculas ni acentos).
- Filtros combinables: rango de fechas, importe mínimo/máximo, categoría,
  cuenta y tipo (ingreso/gasto/transferencia).
- Resumen del filtro: nº de movimientos, total ingresos, total gastos.
- Botón «Limpiar filtros»; estado vacío elegante si no hay resultados.

### 2.4 Edición y eliminación segura
- Confirmación antes de eliminar cualquier movimiento o transferencia,
  mostrando concepto e importe.
- Deshacer (undo) durante unos segundos tras eliminar.
- Editar revalida saldos y categoría antes de guardar.

### 2.5 Historial financiero detallado
- Historial agrupado por mes con subtotales de ingresos, gastos y neto.
- Saldo de la cuenta tras cada movimiento cuando se filtra por una cuenta.
- Exportar el historial filtrado a CSV.

### 2.6 Validación de saldos
- Tras cada operación se recalcula y verifica: suma de saldos = saldo inicial
  + ingresos − gastos (las transferencias se cancelan entre sí).
- Si una cuenta quedara en negativo, aviso visible (no bloqueo: puede ser real).
- Botón «Comprobar saldos» en Configuración con informe.

## 3. Archivos que cambian

- `app.js`: módulos 2.1–2.6, migración de estado, sanitize ampliado.
- `index.html`: formulario de transferencia, gestión de categorías, buscador
  y filtros, confirmaciones.
- `styles.css`: estilos de filtros, historial agrupado, avisos.
- `sw.js`: caché v4 al publicar.
- `CHANGELOG.md`: entrada v2.0.0 al fusionar.
- Sin cambios: manifest, iconos, README (solo mención de versión).

## 4. Compatibilidad de datos

- Misma clave `pereira-finance-v1`; migración aditiva: si falta `categories`
  se siembran las base; movimientos antiguos sin `kind` se tratan como
  ingreso/gasto según su tipo actual. Ningún dato existente se transforma
  de forma destructiva.
- Export incluye las nuevas colecciones; import acepta copias v1 y v2.

## 5. Pruebas necesarias antes de fusionar a main

1. Sintaxis: `node --check app.js sw.js`; manifest válido; ids HTML↔JS.
2. Lógica en Node: transferencia ajusta ambos saldos y no altera ingresos/
   gastos del mes; editar/borrar transferencia revierte; categoría eliminada
   reasigna a «Sin categoría»; filtros por fecha/importe/categoría; migración
   desde estado v1 sin pérdida; import de copia v1 y v2; validación de saldos
   detecta descuadre provocado.
3. Manual en móvil: 9 pantallas, buscador, filtros, undo, claro/oscuro,
   sin desbordamiento a 360/390 px.
4. Pages en la rama no se publica: la estable sigue siendo v1.2.0 en main
   hasta la fusión autorizada.

## 6. Orden de implementación (cada paso, un commit en feature/fase-2)

1. Migración + categorías personalizadas.
2. Transferencias entre cuentas.
3. Buscador y filtros.
4. Edición/eliminación segura con undo.
5. Historial detallado + CSV.
6. Validación de saldos + informe.
7. Auditoría final, CHANGELOG v2.0.0 y propuesta de fusión a main.
