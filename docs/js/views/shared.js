// Piezas comunes a las vistas Mes y Movimientos
import { MOVEMENT_TYPE } from '../store.js';
import { oApp, fnFindCategory, fnGetCategoryColor } from '../appState.js';
import { fnRender } from '../router.js';
import { fnGetCurrentMonthKey, fnFormatMonthLabel, fnAddMonths, fnEscapeHtml, fnFormatMoney } from '../utils/format.js';

export function fnRenderMonthNav() {
  const bIsCurrentMonth = oApp.month === fnGetCurrentMonthKey();
  return `
    <header class="monthnav">
      <button class="iconbtn" data-action="prev-month" aria-label="Mes anterior">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>
      </button>
      <h1>${fnFormatMonthLabel(oApp.month)}</h1>
      <button class="iconbtn" data-action="next-month" aria-label="Mes siguiente" ${bIsCurrentMonth ? 'disabled' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </header>`;
}

// Una fila de la lista de movimientos (se pulsa para editarlo)
export function fnRenderMovementRow(oMovement) {
  const oCategory = fnFindCategory(oMovement.categoryId);
  const bIsIncome = oMovement.type === MOVEMENT_TYPE.INCOME;
  const sTitle = oMovement.note || oMovement.tag || fnGetDefaultTitle(bIsIncome, oCategory);
  const sSubtitle = fnGetSubtitle(oMovement, bIsIncome, oCategory);
  const sDotColor = bIsIncome ? 'var(--good)' : fnGetCategoryColor(oCategory);
  const sDotIcon = bIsIncome ? '＋' : fnEscapeHtml(oCategory?.emoji || '•');
  return `
    <li>
      <button class="mov" data-action="edit" data-id="${fnEscapeHtml(oMovement.id)}">
        <span class="mov-dot" style="--cat:${sDotColor}" aria-hidden="true">${sDotIcon}</span>
        <span class="mov-text"><span class="mov-title">${fnEscapeHtml(sTitle)}</span><span class="mov-sub">${fnEscapeHtml(sSubtitle)}</span></span>
        <span class="mov-amt ${bIsIncome ? 'is-income' : ''}">${bIsIncome ? '+' : '−'}${fnFormatMoney(oMovement.amount)}</span>
      </button>
    </li>`;
}

// Título cuando el movimiento no tiene concepto ni etiqueta
function fnGetDefaultTitle(bIsIncome, oCategory) {
  if (bIsIncome) return 'Ingreso';
  return oCategory?.name || 'Gasto';
}

// Ingreso: "Ingreso". Gasto: "Sobre" o "Sobre, Etiqueta" (si la etiqueta no se usó ya como título)
function fnGetSubtitle(oMovement, bIsIncome, oCategory) {
  if (bIsIncome) return 'Ingreso';
  const sCategoryName = oCategory ? oCategory.name : 'Sin categoría';
  const sTag = oMovement.note && oMovement.tag ? oMovement.tag : '';
  return [sCategoryName, sTag].filter(Boolean).join(', ');
}

// Para .sort(): movimientos más recientes primero (por fecha y, dentro del día, por hora de creación)
export function fnCompareNewestFirst(oMovementA, oMovementB) {
  return (oMovementB.date + oMovementB.created).localeCompare(oMovementA.date + oMovementA.created);
}

function fnChangeMonth(iDelta) {
  oApp.month = fnAddMonths(oApp.month, iDelta);
  oApp.chartSelectedMonth = null;
  fnRender();
}

export const oMonthNavActions = {
  'prev-month': () => fnChangeMonth(-1),
  'next-month': () => fnChangeMonth(1),
};
