# PEREIRA FINANCE — Personal Finance Manager

Aplicación web funcional de finanzas personales de **Gamaliel Pereira**, construida desde cero con HTML, CSS y JavaScript, sin frameworks.

> «No trabajamos para parecer mejores. Trabajamos para convertirnos en mejores personas».

## Qué es

Un gestor financiero **100% manual**: tú registras tus números reales y la app calcula. Arranca vacío (0 €), sin datos inventados. Incluye un botón explícito de **datos de ejemplo** claramente etiquetados como ficticios y borrables, solo para probar la interfaz.

### Pantallas (Fase 1)

1. **Dashboard** — patrimonio neto, dinero disponible, saldo total de cuentas, ingresos y gastos del mes, dinero restante, gráfico de ingresos frente a gastos (últimos 6 meses, canvas propio), distribución de gastos por categorías, últimos movimientos y próximos pagos.
2. **Movimientos** — crear, editar y borrar ingresos/gastos (concepto, categoría, cuenta, importe, fecha). Si eliges cuenta, su saldo se ajusta.
3. **Cuentas** — cuentas manuales con nombre y saldo.
4. **Presupuestos** — límite mensual por categoría con barra de progreso y alerta al superarlo.
5. **Pagos** — pagos recurrentes mensuales con próxima fecha calculada.
6. **Deudas** — registro y abonos parciales hasta saldar.
7. **Ahorro** — metas con objetivo, aportaciones y progreso.
8. **Revisión financiera** — resumen del mes (balance, tasa de ahorro) e historial de 6 meses, calculado desde tus datos reales.
9. **Configuración** — tema claro/oscuro persistente, exportar/importar copia JSON, datos de ejemplo y borrado total con doble confirmación.

Diseño fintech premium (verde esmeralda oscuro, grafito, blanco cálido, dorado discreto), mobile first para Android y iPhone, barra inferior de navegación y menú secundario con todas las secciones.

## Reglas de la casa

- **Sin conexión bancaria.** Nunca se piden IBAN, tarjetas, claves ni credenciales.
- **Datos solo en tu navegador** (`localStorage`). Nada sale del dispositivo. Exporta copia JSON de vez en cuando.
- **Importes en céntimos enteros** internamente, para que las sumas sean exactas.
- Todo texto que escribes se escapa antes de mostrarse (sin inyección HTML).

## Estructura del proyecto

```
pereira-finance/
├── index.html          # Estructura: 9 pantallas + navegación
├── styles.css          # Identidad visual, temas claro/oscuro, responsive
├── app.js              # Lógica completa: estado, CRUD, gráficos, PWA
├── manifest.json       # Manifest PWA (instalable)
├── sw.js               # Service Worker: caché offline de archivos propios
├── README.md
└── assets/
    └── icons/
        ├── icon-192.png
        └── icon-512.png
```

## Cómo publicarlo en GitHub Pages

1. Sube estos archivos a la rama `main` del repositorio `pereira-finance`.
2. En GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
3. Rama `main`, carpeta `/ (root)`. Guarda.
4. En 1–2 minutos la app estará en `https://<tu-usuario>.github.io/pereira-finance/`.
5. Ábrela en el móvil y elige **«Añadir a pantalla de inicio»** para instalarla como PWA.

Todas las rutas son relativas, así que funciona igual en local, en Pages y en cualquier servidor estático.

> Nota de privacidad: el repositorio puede ser público porque **no contiene ningún dato financiero** — tus números viven solo en el navegador de cada dispositivo. Aun así, nunca subas tu copia JSON exportada al repo.

## Desarrollo local

```bash
# Cualquier servidor estático sirve, por ejemplo:
python3 -m http.server 8000
# y abre http://localhost:8000
```

Verificación de sintaxis: `node --check app.js && node --check sw.js`.

## Fase 2 (v2.0.0, en preparación en `feature/fase-2`)

La estable publicada sigue siendo la v1.2.0. La Fase 2 añade, módulo a módulo
y con pruebas: categorías personalizadas, transferencias entre cuentas,
buscador y filtros, edición/eliminación segura con deshacer, historial
detallado por periodos con exportación CSV y validación integral de saldos.
Ver `CHANGELOG.md` y `PLAN-FASE-2.md`.

Mejoras futuras: movimientos recurrentes automáticos, recordatorios de pagos
(notificaciones PWA), evolución del patrimonio, cierre de mes guiado,
sincronización opcional entre dispositivos (backend con login; nunca claves
bancarias) e importación CSV de extractos descargados por ti.
