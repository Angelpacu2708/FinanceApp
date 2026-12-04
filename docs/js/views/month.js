// Vista Mes: resumen del mes, sobres, gráfica de los últimos meses y últimos movimientos
import { fnCalculateMonthSummary, fnCalculatePlan } from '../store.js';
import { oApp, fnGetCategoryColor } from '../appState.js';
import { fnRender } from '../router.js';
import {
  fnFormatMoney, fnFormatMoneyRounded, fnEscapeHtml, fnGetTodayISO, fnGetDaysInMonth,
  fnFormatMonthLabel, fnFormatShortMonth, fnAddMonths,
} from '../utils/format.js';
import { ICON_WARN } from '../utils/icons.js';
import { fnRenderMonthNav, fnRenderMovementRow, fnCompareNewestFirst } from './shared.js';

const HISTORY_MONTHS = 6;          // meses que muestra la gráfica
const CHART_HEADROOM = 1.1;        // margen sobre la barra más alta
const RECENT_MOVEMENTS = 5;        // movimientos en "Últimos movimientos"
const SAVINGS_TOLERANCE = 0.005;   // evita marcar el ahorro como bajo por redondeo

export function fnRenderMonthView() {
  const oSummary = fnCalculateMonthSummary(oApp.state, oApp.month);
  const sToday = fnGetTodayISO();
  const bIsCurrentMonth = oApp.month === sToday.slice(0, 7);
  const iDaysInMonth = fnGetDaysInMonth(oApp.month);
  const iElapsedDays = fnGetElapsedDays(sToday, iDaysInMonth);
  const iDaysLeft = iDaysInMonth - iElapsedDays + 1;
  const nMonthPace = iElapsedDays / iDaysInMonth; // parte del mes ya transcurrida (0 a 1)

  const sWarning = oSummary.overspent > 0
    ? `<p class="alert">${ICON_WARN}<span>Te has pasado ${fnFormatMoney(oSummary.overspent)} en algún sobre. Sale de tu ahorro del mes.</span></p>`
    : '';

  const sEnvelopes = oSummary.categories
    .map((oCategory) => fnRenderEnvelope(oCategory, bIsCurrentMonth, nMonthPace))
    .join('');

  const aRecentMovements = [...oSummary.movements].sort(fnCompareNewestFirst).slice(0, RECENT_MOVEMENTS);

  const sSetup = oSummary.plan.income === 0 && oApp.state.movements.length === 0
    ? `<div class="empty setup"><p>Aún no tienes tu presupuesto. Importa tu copia de seguridad o escribe tus ingresos, gastos fijos y límites en Ajustes.</p><button class="btn" data-view-go="ajustes">Ir a Ajustes</button></div>`
    : '';

  const bIsSavingsLow = oSummary.projectedSavings < oSummary.plan.remaining - SAVINGS_TOLERANCE;

  return `
    ${fnRenderMonthNav()}
    ${sSetup}
    <section class="hero">${fnRenderHero(oSummary, bIsCurrentMonth, iDaysInMonth, iDaysLeft)}${sWarning}</section>

    <section class="figures" aria-label="Resumen del mes">
      <div><span class="fig-label">Ingresos</span><span class="fig-num">${fnFormatMoneyRounded(oSummary.income)}</span></div>
      <div><span class="fig-label">Gastos fijos</span><span class="fig-num">${fnFormatMoneyRounded(oSummary.plan.fixed)}</span></div>
      <div><span class="fig-label">Variables</span><span class="fig-num">${fnFormatMoneyRounded(oSummary.spent)}</span></div>
    </section>

    <section class="savings">
      <p>Ahorro previsto este mes</p>
      <p class="savings-num ${bIsSavingsLow ? 'is-low' : ''}">${fnFormatMoney(oSummary.projectedSavings)}</p>
      <p class="muted small">Tu plan era ${fnFormatMoney(oSummary.plan.remaining)}.</p>
    </section>

    <section>
      <div class="section-head">
        <h2>Sobres del mes</h2>
        ${bIsCurrentMonth ? '<span class="legend-pace"><span class="pace-mark" aria-hidden="true"></span>Hoy</span>' : ''}
      </div>
      <ul class="panel sobres">${sEnvelopes}</ul>
    </section>

    ${fnRenderHistory()}

    <section>
      <div class="section-head">
        <h2>Últimos movimientos</h2>
        ${oSummary.movements.length ? '<button class="link" data-view-go="movimientos">Ver todos</button>' : ''}
      </div>
      ${aRecentMovements.length
        ? `<ul class="panel movs">${aRecentMovements.map(fnRenderMovementRow).join('')}</ul>`
        : `<div class="empty"><p>Aún no hay gastos en ${fnFormatMonthLabel(oApp.month).toLowerCase()}.</p><button class="btn" data-action="add">Añadir el primero</button></div>`}
    </section>`;
}

// Días transcurridos del mes visto: hoy si es el actual, todos si es pasado, ninguno si es futuro
function fnGetElapsedDays(sToday, iDaysInMonth) {
  const sCurrentMonth = sToday.slice(0, 7);
  if (oApp.month === sCurrentMonth) return Number(sToday.slice(8, 10));
  if (oApp.month > sCurrentMonth) return 0;
  return iDaysInMonth;
}

// Mes actual: lo que queda por gastar. Otros meses: lo que se gastó.
function fnRenderHero(oSummary, bIsCurrentMonth, iDaysInMonth, iDaysLeft) {
  if (bIsCurrentMonth) {
    const nPerDay = oSummary.available / iDaysLeft;
    return `
      <p class="hero-lead">Te quedan</p>
      <p class="hero-num">${fnFormatMoney(oSummary.available)}</p>
      <p class="hero-sub">para gastar hasta el día ${iDaysInMonth}: unos <strong>${fnFormatMoney(nPerDay)} al día</strong>.</p>`;
  }
  return `
      <p class="hero-lead">Gastaste</p>
      <p class="hero-num">${fnFormatMoney(oSummary.spent)}</p>
      <p class="hero-sub">de ${fnFormatMoney(oSummary.plan.variable)} presupuestados en gastos variables.</p>`;
}

// Un sobre desplegable con su barra de progreso y el desglose por etiqueta
function fnRenderEnvelope(oCategory, bIsCurrentMonth, nMonthPace) {
  const bIsOverLimit = oCategory.left < 0;
  const nFillRatio = fnGetFillRatio(oCategory);
  const aTagTotals = Object.entries(oCategory.byTag).sort(([, nAmountA], [, nAmountB]) => nAmountB - nAmountA);
  const bShowPace = bIsCurrentMonth && oCategory.limit > 0;
  return `
      <li>
        <details class="sobre" style="--cat:${fnGetCategoryColor(oCategory)}">
          <summary>
            <span class="sobre-name"><span class="emoji" aria-hidden="true">${fnEscapeHtml(oCategory.emoji)}</span>${fnEscapeHtml(oCategory.name)}</span>
            <span class="sobre-status">${fnRenderEnvelopeStatus(oCategory)}</span>
            <span class="meter" role="img" aria-label="${fnEscapeHtml(oCategory.name)}: ${fnFormatMoney(oCategory.spent)} gastados de ${fnFormatMoney(oCategory.limit)}">
              <span class="meter-fill ${bIsOverLimit ? 'is-over' : ''}" style="width:${(nFillRatio * 100).toFixed(1)}%"></span>
              ${bShowPace ? `<span class="meter-pace" style="left:${(nMonthPace * 100).toFixed(1)}%"></span>` : ''}
            </span>
            <span class="sobre-meta">${fnFormatMoney(oCategory.spent)}${oCategory.limit > 0 ? ` de ${fnFormatMoney(oCategory.limit)}` : ' sin límite'}</span>
          </summary>
          <div class="sobre-detail">
            ${aTagTotals.length
              ? `<ul class="taglist">${aTagTotals.map(([sTag, nAmount]) => `<li><span>${fnEscapeHtml(sTag)}</span><span class="num">${fnFormatMoney(nAmount)}</span></li>`).join('')}</ul>`
              : '<p class="muted">Sin gastos en este sobre.</p>'}
            <button class="link" data-action="add" data-cat="${fnEscapeHtml(oCategory.id)}">Añadir gasto aquí</button>
          </div>
        </details>
      </li>`;
}

// Parte de la barra que se llena (0 a 1). Sin límite: llena si hay algún gasto.
function fnGetFillRatio(oCategory) {
  if (oCategory.limit > 0) return Math.min(oCategory.spent / oCategory.limit, 1);
  return oCategory.spent > 0 ? 1 : 0;
}

function fnRenderEnvelopeStatus(oCategory) {
  if (oCategory.limit === 0) return `${fnFormatMoney(oCategory.spent)}`;
  if (oCategory.left < 0) return `<span class="over">${ICON_WARN}Te pasas ${fnFormatMoney(-oCategory.left)}</span>`;
  return `Quedan ${fnFormatMoney(oCategory.left)}`;
}

// Gráfica de barras del gasto variable de los últimos meses frente al presupuesto
function fnRenderHistory() {
  const aMonthKeys = [];
  for (let i = HISTORY_MONTHS - 1; i >= 0; i--) aMonthKeys.push(fnAddMonths(oApp.month, -i));
  const aMonths = aMonthKeys.map((sMonthKey) => ({ key: sMonthKey, spent: fnCalculateMonthSummary(oApp.state, sMonthKey).spent }));
  const nBudget = fnCalculatePlan(oApp.state.settings).variable;
  const nChartMax = Math.max(nBudget, ...aMonths.map((oMonth) => oMonth.spent), 1) * CHART_HEADROOM;
  const oSelectedMonth = aMonths.find((oMonth) => oMonth.key === oApp.chartSelectedMonth) || aMonths[aMonths.length - 1];
  const fnToPercent = (nAmount) => (nAmount / nChartMax * 100).toFixed(2);
  return `
    <section>
      <div class="section-head"><h2>Gasto variable, últimos ${HISTORY_MONTHS} meses</h2></div>
      <div class="panel chart">
        <p class="chart-readout"><strong>${fnFormatMonthLabel(oSelectedMonth.key)}</strong>: ${fnFormatMoney(oSelectedMonth.spent)} de ${fnFormatMoney(nBudget)}</p>
        <div class="bars" role="list">
          <span class="budget-line" style="bottom:${fnToPercent(nBudget)}%"><span>Presupuesto</span></span>
          ${aMonths.map((oMonth) => `
            <button class="bar ${oMonth.key === oSelectedMonth.key ? 'is-sel' : ''} ${oMonth.spent > nBudget ? 'is-over' : ''}" role="listitem"
              data-action="chart-sel" data-k="${oMonth.key}" aria-label="${fnFormatMonthLabel(oMonth.key)}: ${fnFormatMoney(oMonth.spent)}">
              <span class="bar-fill" style="height:${fnToPercent(oMonth.spent)}%"></span>
            </button>`).join('')}
        </div>
        <div class="bar-labels">${aMonths.map((oMonth) => `<span>${fnFormatShortMonth(oMonth.key)}</span>`).join('')}</div>
      </div>
    </section>`;
}

export const oMonthViewActions = {
  'chart-sel': (elTarget) => { oApp.chartSelectedMonth = elTarget.dataset.k; fnRender(); },
};
