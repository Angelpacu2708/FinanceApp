import { fnLoadState, fnSaveState } from './store.js';
import { fnGetCurrentMonthKey } from './utils/format.js';

const CATEGORY_COLOR_COUNT = 8; // colores --c1 … --c8 de styles.css

// Estado compartido por todos los módulos. Es un objeto porque un módulo
// no puede reasignar una variable importada de otro: se cambian sus propiedades.
export const oApp = {
  state: fnLoadState(),
  view: 'mes',
  month: fnGetCurrentMonthKey(), // mes que se está viendo, 'YYYY-MM'
  movementFilter: 'all',         // filtro de la vista Movimientos: 'all', 'ingreso' o id de sobre
  chartSelectedMonth: null,      // mes seleccionado en la gráfica
  lastCategoryId: null,          // último sobre usado al añadir un gasto
};
fnEnsureCategoryColors();
oApp.lastCategoryId = oApp.state.settings.categories[0]?.id;

export function fnPersist() {
  fnSaveState(oApp.state);
}

// Cada categoría conserva su color aunque se borren o reordenen otras
export function fnEnsureCategoryColors() {
  const aCategories = oApp.state.settings.categories;
  const oUsedColors = new Set(aCategories.filter((oCategory) => oCategory.color).map((oCategory) => oCategory.color));
  aCategories.forEach((oCategory) => {
    if (oCategory.color) return;
    let iColor = 1;
    while (oUsedColors.has(iColor) && iColor <= CATEGORY_COLOR_COUNT) iColor++;
    oCategory.color = iColor <= CATEGORY_COLOR_COUNT ? iColor : 0;
    oUsedColors.add(oCategory.color);
  });
}

// Variable CSS con el color de la categoría (gris si no tiene)
export const fnGetCategoryColor = (oCategory) => (oCategory && oCategory.color ? `var(--c${oCategory.color})` : 'var(--ink-3)');
export const fnFindCategory = (sCategoryId) => oApp.state.settings.categories.find((oCategory) => oCategory.id === sCategoryId);
