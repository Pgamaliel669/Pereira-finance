# Fase 3.5 — Validación real en dispositivos

Rama: `feature/pereira-finance-independiente` (base Fase 3, commit `7f3fc58`).
Sin main, sin fusión, sin despliegue, sin Supabase, sin datos reales.
Ninguna prueba física de esta guía está aprobada hasta que Gamaliel la
ejecute en su dispositivo y devuelva el resultado.

## Revisión de compilación/ejecución (hecha aquí, 2026-12-30)

- Sintaxis de `src/*.js`, `app.js` y `sw.js`: OK (`node --check`).
- `node tests/fase1.test.js`, `fase2.test.js`, `fase3.test.js`: en verde
  (motor, transferencias, validación, dedupe, cola de persistencia,
  saldos tras operación, cerrar/abrir simulado).
- Esto NO sustituye la prueba en navegador real: IndexedDB, service
  worker, instalación PWA y pantallas pequeñas solo se validan en
  dispositivo.

## Cómo abrir la versión de pruebas (no la pública v2.0.0)

La URL pública de GitHub Pages sigue sirviendo `main` (v2.0.0): no sirve
para validar esta rama. Opciones, en orden de recomendación:

### PC (Windows)
1. En GitHub, abre el repositorio `Pgamaliel669/Pereira-finance`,
   cambia la rama a `feature/pereira-finance-independiente` y descarga
   el ZIP (Code → Download ZIP). Descomprímelo en una carpeta nueva,
   p. ej. `C:\PereiraFinance-pruebas`.
2. Abre PowerShell en esa carpeta y sirve la app por HTTP local
   (IndexedDB y el service worker no funcionan bien con `file://`):
   - Con Node: `npx serve .` y abre la URL que muestre.
   - O con Python: `py -m http.server 8080` y abre
     `http://localhost:8080`.
3. Comprueba en Ajustes → Tus datos el indicador de guardado en
   IndexedDB tras crear el primer dato de prueba.

### Android
1. En el PC, sirve la carpeta con `npx serve . --listen 8080` (o el
   servidor de Python) y anota la IP local del PC (p. ej. 192.168.1.50).
2. Con el móvil en la misma Wi-Fi, abre en Chrome
   `http://IP-DEL-PC:8080`.
3. Aviso honesto: por HTTP sin HTTPS, Chrome puede limitar el service
   worker y la instalación PWA. IndexedDB sí funciona. Para validar
   offline/instalación de verdad hará falta HTTPS (p. ej. un túnel o
   una vista previa temporal), decisión pendiente de Gamaliel; no se
   despliega nada sin su autorización.
4. Alternativa sin PC: descargar el ZIP de la rama en el móvil no es
   suficiente por sí solo (`file://` rompe IndexedDB/SW en Chrome).

### iPhone físico (requiere dispositivo real, no emulable aquí)
- Apertura por IP local en Safari, «Añadir a pantalla de inicio»,
  reapertura desde el icono, modo avión y conservación del tema.
- Ojo iOS: Safari puede purgar el almacenamiento de sitios no usados;
  mantener copia JSON exportada. Sin HTTPS también hay límites de SW.

## Procedimiento seguro de datos de prueba

1. Antes de empezar: en Ajustes → Tus datos, Exportar y guarda el JSON
   con fecha. Es tu red de seguridad; no lo subas a GitHub.
2. Todo dato de prueba lleva el prefijo `PRUEBA35` en el concepto
   (p. ej. `PRUEBA35 ingreso`). Nunca importes reales.
3. Crea una cuenta `PRUEBA35 Banco` con saldo inicial 0 y otra
   `PRUEBA35 Efectivo` con 0, para no mezclar con cuentas existentes.
4. Registra: ingreso `PRUEBA35` de 100 €, gasto de 30 € y
   transferencia de 20 € entre las dos cuentas de prueba.
   Esperado: Banco 50 €, Efectivo 20 €, total 70 €; la transferencia
   no aparece como ingreso ni gasto.
5. Edita el gasto a 35 € (Banco pasa a 45 €), elimínalo y pulsa
   Deshacer: debe volver y el saldo regresar a 45 €.
6. Anota saldos y número de movimientos antes de cerrar.

## Persistencia, offline y tema

1. Cierra la pestaña/app del todo (en Android, quítala de recientes)
   y vuelve a abrir: cuentas, movimientos, saldos y gráfico iguales.
2. Repite tras reiniciar el navegador. En PC puedes verificar en
   DevTools → Application → IndexedDB que existe la base de la app.
3. Tema: cambia a oscuro (o claro), cierra y reabre: se conserva.
4. Offline: con la app ya cargada una vez, activa modo avión, recarga
   y registra un gasto `PRUEBA35 offline` de 5 €. Cierra y reabre sin
   conexión: debe seguir. Desactiva modo avión después.
   Si por HTTP el service worker no se registró, anótalo como
   «offline no validable por HTTP», no como fallo de datos.

## Pantallas pequeñas: qué mirar

- Navegación inferior visible y tocable sin solapes.
- Botones y formularios sin cortes horizontales ni zoom forzado.
- Importes completos (sin «1.2…») y gráfico legible.
- Teclado numérico al introducir importes; nada tapado por el teclado.
- Anota modelo, navegador y captura de cualquier error.

## Limpieza solo de datos de prueba (sin borrar IndexedDB)

1. Exporta de nuevo el JSON antes de limpiar.
2. Elimina uno a uno los movimientos con prefijo `PRUEBA35`
   (incluida la transferencia) y comprueba que los saldos de las
   cuentas de prueba vuelven a 0.
3. Elimina/archiva las cuentas `PRUEBA35` si la app lo permite; si
   no, déjalas a 0 y anótalo como pendiente de interfaz.
4. PROHIBIDO en esta fase: borrar IndexedDB, «borrar datos del sitio»
   o desinstalar la PWA para limpiar: eso destruiría también datos
   no de prueba y la copia de migración/rollback.
5. Verifica al final: movimientos y saldos previos intactos.

## Registro de resultados (rellenar y devolver)

| Prueba | PC | Android | iPhone |
|---|---|---|---|
| Abre la rama (no v2.0.0) | ☐ | ☐ | ☐ |
| Ingreso/gasto/transferencia y saldos | ☐ | ☐ | ☐ |
| Editar, eliminar y Deshacer | ☐ | ☐ | ☐ |
| Cerrar/reabrir sin pérdida | ☐ | ☐ | ☐ |
| Tema conservado | ☐ | ☐ | ☐ |
| Offline (modo avión) | ☐ | ☐ | ☐ |
| Instalación pantalla de inicio | — | ☐ | ☐ |
| Pantalla pequeña sin cortes | — | ☐ | ☐ |
| Limpieza PRUEBA35 sin borrar IndexedDB | ☐ | ☐ | ☐ |

La Fase 4 no comienza hasta recibir estos resultados.
