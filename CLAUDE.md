# FinanceApp ("Mis gastos")

PWA para controlar gastos mensuales, basada en `Finanzas_personales.xlsx`. JavaScript puro con módulos ES, sin compilación. Única dependencia: Tesseract.js desde CDN para escanear tickets (`ocr.js`). Se publica con GitHub Pages desde `docs/`.

## Ejecutar
```powershell
python -m http.server 8000 --directory docs
```
Abrir http://localhost:8000 (no funciona con doble clic en `index.html`).

## Mapa de archivos
| Archivo | Responsabilidad |
|---|---|
| `docs/index.html` | Esqueleto: `<main id="view">`, barra de pestañas, `<dialog id="sheet">`, toast |
| `docs/css/styles.css` | Todos los estilos. Colores de categoría como `--c1`…`--c8` |
| `docs/js/app.js` | Punto de entrada: registra las vistas, une los manejadores de acciones, reparte clics y `change`, arranca |
| `docs/js/appState.js` | `oApp`: estado compartido (`state`, `view`, `month`, `movementFilter`, `chartSelectedMonth`, `lastCategoryId`); `fnPersist`, `fnEnsureCategoryColors`, `fnGetCategoryColor`, `fnFindCategory` |
| `docs/js/router.js` | `fnGoToView(sView)` y `fnRender()`; las vistas se registran con `fnRegisterViews` |
| `docs/js/store.js` | Estado en `localStorage` (clave `finanzas.v1`), `fnNormalizeState`, `MOVEMENT_TYPE` y cálculos puros: `fnCalculatePlan`, `fnCalculateMonthSummary`, `fnFutureValue` |
| `docs/js/defaults.js` | Estado inicial con importes a 0 (es público: nunca poner datos reales) |
| `docs/js/homeLink.js` | Enlace "Inicio" a la página principal; solo si la app está instalada o se llegó desde allí. `router.js` lo pinta encima de cada vista |
| `docs/js/sheet.js` | Diálogo de añadir/editar movimiento y sus acciones, incluido el botón "Escanear ticket" |
| `docs/js/ocr.js` | OCR en el dispositivo con Tesseract.js (se carga del CDN jsDelivr, versión fija, solo al escanear): `fnRecognizeText` |
| `docs/js/receiptParser.js` | Lógica pura del ticket: `fnParseReceipt` (total, fecha, comercio) y `fnFindLastExpenseByNote` (propone sobre) |
| `docs/js/backup.js` | Exportar JSON/CSV e importar copia |
| `docs/js/views/month.js` | Vista `mes`: resumen, sobres, gráfica de 6 meses |
| `docs/js/views/movements.js` | Vista `movimientos`: lista por día y filtro |
| `docs/js/views/savings.js` | Vista `ahorro`: saldos, fondo de emergencia, reparto, proyección |
| `docs/js/views/settings.js` | Vista `ajustes`: casillas, guardado al salir de cada una, añadir/borrar elementos, reset |
| `docs/js/views/shared.js` | `fnRenderMonthNav`, `fnRenderMovementRow`, `fnCompareNewestFirst` y acciones de cambiar de mes |
| `docs/js/utils/format.js` | Importes, porcentajes, números, fechas/meses y `fnEscapeHtml` |
| `docs/js/utils/icons.js` | Iconos SVG |
| `docs/js/utils/toast.js` | `fnShowToast` |
| `docs/sw.js` | Service worker: caché sin conexión, red primero |

Cada vista exporta su `fnRender…View()` (devuelve un string HTML que se vuelca en `#view`) y, si tiene botones, un objeto `o…Actions` con un manejador `(elTarget, oEvent)` por cada `data-action`. `app.js` los une en `oActions`.
Estado mutable compartido: siempre a través de `oApp` (un módulo no puede reasignar variables importadas).
Los nombres de vista (`mes`, `movimientos`, `ahorro`, `ajustes`) están en español porque salen en la URL (`#ahorro`) y en `data-view`.

## Reglas del proyecto
- Al cambiar, añadir o quitar archivos de `docs/`: actualizar `CACHED_FILES` y subir el número de `CACHE_NAME` en `docs/sw.js`.
- Movimientos: `type` es `MOVEMENT_TYPE.EXPENSE` (`'gasto'`) o `MOVEMENT_TYPE.INCOME` (`'ingreso'`); los ingresos tienen `categoryId: null`.
- Las propiedades de los datos guardados (`settings.reparto`, `pagas`, `saldos`, `fondoMeses`, `rentabilidad`, `date`, `amount`...) no se renombran: romperían las copias de seguridad.
- Fechas en formato `YYYY-MM-DD`; meses como `YYYY-MM`.
- Todo texto del usuario que se pinte en HTML pasa por `fnEscapeHtml()`.
- No leer `Finanzas_personales.xlsx` ni `mis-datos-excel.json` (datos personales, excluidos de git).
