// Vista Movimientos: lista del mes agrupada por día, con filtro por sobre
import { fnCalculateMonthSummary, MOVEMENT_TYPE } from '../store.js';
import { oApp, fnGetCategoryColor } from '../appState.js';
import { fnRender } from '../router.js';
import { fnFormatMoney, fnEscapeHtml, fnFormatDayLabel, fnFormatMonthLabel } from '../utils/format.js';
import { fnRenderMonthNav, fnRenderMovementRow, fnCompareNewestFirst } from './shared.js';

// Valores especiales del filtro; cualquier otro valor es el id de un sobre
const FILTER_ALL = 'all';
const FILTER_INCOME = 'ingreso';

export function fnRenderMovementsView() {
  const oSummary = fnCalculateMonthSummary(oApp.state, oApp.month);
  const sFilter = oApp.movementFilter;
  const aMovements = fnFilterMovements(oSummary.movements, sFilter).sort(fnCompareNewestFirst);
  const oMovementsByDate = fnGroupByDate(aMovements);

  const sTotalLine = aMovements.length
    ? `<p class="muted small list-total">${aMovements.length} movimiento${aMovements.length === 1 ? '' : 's'}, ${fnFormatMoney(fnSumExpenses(aMovements))} en gastos</p>`
    : '';

  const sEmptyMessage = `<div class="empty"><p>No hay movimientos${sFilter !== FILTER_ALL ? ' con este filtro' : ''} en ${fnFormatMonthLabel(oApp.month).toLowerCase()}.</p><button class="btn" data-action="add">Añadir gasto</button></div>`;

  const aDayGroups = Object.entries(oMovementsByDate);
  const sDays = aDayGroups.length
    ? aDayGroups.map(([sDate, aDayMovements]) => fnRenderDay(sDate, aDayMovements)).join('')
    : sEmptyMessage;

  return `
    ${fnRenderMonthNav()}
    <div class="chips-row" role="group" aria-label="Filtrar por categoría">${fnRenderFilterChips(sFilter)}</div>
    ${sTotalLine}
    ${sDays}`;
}

// Devuelve una copia filtrada (no modifica la lista original)
function fnFilterMovements(aMovements, sFilter) {
  if (sFilter === FILTER_ALL) return [...aMovements];
  if (sFilter === FILTER_INCOME) return aMovements.filter((oMovement) => oMovement.type === MOVEMENT_TYPE.INCOME);
  return aMovements.filter((oMovement) => oMovement.categoryId === sFilter && oMovement.type !== MOVEMENT_TYPE.INCOME);
}

// { 'YYYY-MM-DD': [movimientos de ese día] }, respetando el orden de entrada
function fnGroupByDate(aMovements) {
  const oMovementsByDate = {};
  aMovements.forEach((oMovement) => {
    (oMovementsByDate[oMovement.date] = oMovementsByDate[oMovement.date] || []).push(oMovement);
  });
  return oMovementsByDate;
}

function fnSumExpenses(aMovements) {
  return aMovements
    .filter((oMovement) => oMovement.type !== MOVEMENT_TYPE.INCOME)
    .reduce((nTotal, oMovement) => nTotal + oMovement.amount, 0);
}

function fnRenderFilterChips(sFilter) {
  const fnChipClass = (sValue) => `chip ${sFilter === sValue ? 'is-on' : ''}`;
  return [
    `<button class="${fnChipClass(FILTER_ALL)}" data-action="filter" data-cat="${FILTER_ALL}">Todos</button>`,
    ...oApp.state.settings.categories.map((oCategory) => `<button class="${fnChipClass(oCategory.id)}" data-action="filter" data-cat="${fnEscapeHtml(oCategory.id)}" style="--cat:${fnGetCategoryColor(oCategory)}"><span aria-hidden="true">${fnEscapeHtml(oCategory.emoji)}</span> ${fnEscapeHtml(oCategory.name)}</button>`),
    `<button class="${fnChipClass(FILTER_INCOME)}" data-action="filter" data-cat="${FILTER_INCOME}">Ingresos</button>`,
  ].join('');
}

function fnRenderDay(sDate, aDayMovements) {
  const nDayTotal = fnSumExpenses(aDayMovements);
  return `
            <section class="day">
              <div class="section-head"><h2>${fnFormatDayLabel(sDate)}</h2><span class="muted num">${nDayTotal ? '−' + fnFormatMoney(nDayTotal) : ''}</span></div>
              <ul class="panel movs">${aDayMovements.map(fnRenderMovementRow).join('')}</ul>
            </section>`;
}

export const oMovementsViewActions = {
  filter: (elTarget) => { oApp.movementFilter = elTarget.dataset.cat; fnRender(); },
};
