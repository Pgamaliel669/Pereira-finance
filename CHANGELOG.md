# CHANGELOG — PEREIRA FINANCE

Registro oficial de versiones. Cada fase terminada y verificada genera un commit
identificable y una etiqueta (tag) de versión estable. Nunca se sobrescribe el
historial anterior y nunca se incluyen datos financieros personales en GitHub:
los datos viven solo en el navegador del usuario (localStorage).

## v1.2.0 — Fase 1.2: Auditoría y correcciones (24-12-2026)

Commit: `3f5bcbd`

- Persistencia: editar o borrar un movimiento ahora ajusta el saldo de la
  cuenta (antes descuadraba).
- Carga robusta: datos guardados corruptos o incompletos ya no rompen la app;
  se validan y sanean al cargar.
- Fecha local correcta (antes UTC, de madrugada ponía el día anterior).
- Importación validada: comprueba que el archivo sea una copia de Pereira
  Finance, muestra cuántos registros trae y pide confirmación antes de
  reemplazar; si falla, los datos actuales quedan intactos.
- Service Worker v3: iconos en caché, red primero, solo respuestas correctas
  del propio origen.
- Iconos oficiales subidos a `assets/icons/icon-192.png` e `icon-512.png`;
  manifest y PWA verificados en GitHub Pages.

## v1.1.0 — Fase 1.1: Correcciones visuales y móviles (24-12-2026)

Commit: `b1e624e`

- Logotipo vectorial en cabecera: ya no puede verse roto.
- Gráfico «Ingresos frente a gastos» con estado vacío elegante sin datos.
- Diseño móvil Android/iPhone: sin desbordamientos ni solapes, navegación
  inferior cómoda para el pulgar y respeto a la zona segura.
- Service Worker v2.

## v1.0.0 — Fase 1.0: Primera interfaz completa (24-12-2026)

Commit: `aacaf1e`

- 9 pantallas: Dashboard, Movimientos, Cuentas, Presupuestos, Pagos, Deudas,
  Ahorro, Revisión financiera y Configuración.
- Dashboard con patrimonio neto, disponible, ingresos/gastos del mes, gráfico
  de 6 meses, gastos por categoría, últimos movimientos y próximos pagos.
- Datos manuales en localStorage, arranque vacío sin datos inventados, demo
  solo explícita y etiquetada.
- Identidad esmeralda/grafito/blanco cálido/dorado, modo claro y oscuro,
  mobile first, PWA instalable y publicación en GitHub Pages.
- Sin conexión bancaria y sin campos de IBAN, tarjeta o claves.

## v2.0.0 — Fase 2.0: gestión financiera ampliada (EN PREPARACIÓN, no estable)

Rama `feature/fase-2`, pendiente de fusión a `main` y publicación con
autorización de Gamaliel. La versión estable sigue siendo **v1.2.0**.

- Módulo 1: categorías personalizadas de ingresos y gastos, con migración
  compatible desde v1 y reasignación a «Sin categoría» al eliminar.
- Módulo 2: transferencias entre cuentas, sin contar como ingreso ni gasto,
  con reversión exacta de saldos al editar o eliminar.
- Módulo 3: buscador y filtros combinables del historial, solo vista.
- Módulo 4: edición y eliminación segura con confirmación detallada y
  botón DESHACER; anti doble pulsación.
- Módulo 5: historial financiero detallado por día/semana/mes/año, con
  saldo resultante reconstruido y detalle por operación.
- Módulo 6: validación integral de saldos de solo lectura en Revisión.
- Módulo 7: auditoría final, exportación CSV del historial detallado,
  protección al borrar cuentas con operaciones y caché PWA v4.
- Compatibilidad: misma clave de datos, copias v1 y v2 importables, sin
  conexión bancaria y sin datos personales en el repositorio.

## Cómo volver a una versión estable

Si una actualización rompe algo, se restaura el código de la última etiqueta
estable (por ejemplo `v1.2.0`) en un commit nuevo, sin borrar el historial.
Los datos del usuario no se tocan: viven en su navegador, no en GitHub.
