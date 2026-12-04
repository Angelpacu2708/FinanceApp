// Vista Ahorro: saldos, fondo de emergencia, reparto, pagas extra y proyección
import { fnCalculatePlan, fnFutureValue } from '../store.js';
import { oApp } from '../appState.js';
import {
  fnFormatMoney, fnFormatMoneyRounded, fnFormatPercent, fnEscapeHtml,
  fnFormatMonthLabel, fnAddMonths, fnGetCurrentMonthKey,
} from '../utils/format.js';
import { ICON_WARN, ICON_OK } from '../utils/icons.js';

// Ids de saldos y repartos que usa esta vista (vienen de los datos guardados: no cambiarlos)
const SAVINGS_ID = { EMERGENCY: 'emergencia', INVESTMENT: 'inversion', HOLIDAYS: 'vacaciones' };
const MONTHS_PER_YEAR = 12;
const PROJECTION_YEARS = [1, 3, 5, 10, 15, 20, 30];

export function fnRenderSavingsView() {
  const oSettings = oApp.state.settings;
  const oPlan = fnCalculatePlan(oSettings);
  const fnGetBalance = (sId) => oSettings.saldos.find((oBalance) => oBalance.id === sId)?.amount || 0;
  const fnGetMonthlyAllocation = (sId) => oPlan.allocations.find((oAllocation) => oAllocation.id === sId)?.amount || 0;
  const fnGetBonusAllocation = (sId) => oPlan.bonusAllocations.find((oAllocation) => oAllocation.id === sId)?.amount || 0;

  const nTotalSaved = oSettings.saldos.reduce((nTotal, oBalance) => nTotal + (oBalance.amount || 0), 0);
  const nMonthlySavings = oPlan.allocations.reduce((nTotal, oAllocation) => nTotal + oAllocation.amount, 0);

  // Dentro de 12 meses (hoja Resumen)
  const nYearlySavings = nMonthlySavings * MONTHS_PER_YEAR
    + fnGetBonusAllocation(SAVINGS_ID.EMERGENCY) + fnGetBonusAllocation(SAVINGS_ID.HOLIDAYS);

  const oEmergencyFund = fnGetEmergencyFund(
    oSettings.fondoMeses * oPlan.expenses,
    fnGetBalance(SAVINGS_ID.EMERGENCY),
    fnGetMonthlyAllocation(SAVINGS_ID.EMERGENCY) + fnGetBonusAllocation(SAVINGS_ID.EMERGENCY) / MONTHS_PER_YEAR,
  );

  return `
    <header class="pagehead"><h1>Ahorro</h1></header>

    <section class="hero">
      <p class="hero-lead">Tienes ahorrado</p>
      <p class="hero-num">${fnFormatMoney(nTotalSaved)}</p>
      <p class="hero-sub">En 12 meses podrías tener unos <strong>${fnFormatMoneyRounded(nTotalSaved + nYearlySavings)}</strong>, sin contar rentabilidad.</p>
    </section>

    <section>
      <div class="section-head"><h2>Dónde está</h2><button class="link" data-view-go="ajustes" data-anchor="saldos">Actualizar saldos</button></div>
      <ul class="panel rows">
        ${oSettings.saldos.map((oBalance) => `<li><span>${fnEscapeHtml(oBalance.name)}</span><span class="num">${fnFormatMoney(oBalance.amount)}</span></li>`).join('')}
      </ul>
    </section>

    ${fnRenderEmergencyFund(oEmergencyFund, oSettings.fondoMeses)}

    <section>
      <div class="section-head"><h2>Lo que apartas cada mes</h2><span class="num muted">${fnFormatMoney(nMonthlySavings)}</span></div>
      <ul class="panel rows">
        ${fnRenderAllocationRows(oPlan.allocations)}
      </ul>
      ${oPlan.remaining < 0 ? `<p class="alert">${ICON_WARN}<span>Tu presupuesto gasta más de lo que ingresas: no queda nada para repartir.</span></p>` : ''}
    </section>

    <section>
      <div class="section-head"><h2>Pagas extra</h2><span class="num muted">${fnFormatMoney(oPlan.bonusTotal)} al año</span></div>
      <ul class="panel rows">
        ${fnRenderAllocationRows(oPlan.bonusAllocations)}
      </ul>
    </section>

    ${fnRenderProjection(fnGetBalance(SAVINGS_ID.INVESTMENT), fnGetMonthlyAllocation(SAVINGS_ID.INVESTMENT), oSettings.rentabilidad)}`;
}

// Estado del fondo de emergencia (hoja Reparto). monthsToGoal es null si no hay aportación.
function fnGetEmergencyFund(nGoal, nBalance, nMonthlyContribution) {
  const nMissing = Math.max(nGoal - nBalance, 0);
  let iMonthsToGoal = 0;
  if (nMissing > 0) iMonthsToGoal = nMonthlyContribution > 0 ? Math.ceil(nMissing / nMonthlyContribution) : null;
  return {
    goal: nGoal,
    balance: nBalance,
    missing: nMissing,
    monthlyContribution: nMonthlyContribution,
    monthsToGoal: iMonthsToGoal,
    ratio: nGoal > 0 ? Math.min(nBalance / nGoal, 1) : 1,
  };
}

function fnRenderEmergencyFund(oFund, iTargetMonths) {
  return `<section>
      <div class="section-head"><h2>Fondo de emergencia</h2></div>
      <div class="panel pad">
        <p class="goal"><span class="num">${fnFormatMoneyRounded(oFund.balance)}</span> de <span class="num">${fnFormatMoneyRounded(oFund.goal)}</span></p>
        <span class="meter big" role="img" aria-label="Fondo de emergencia al ${fnFormatPercent(oFund.ratio)}">
          <span class="meter-fill" style="width:${(oFund.ratio * 100).toFixed(1)}%; --cat: var(--brand)"></span>
        </span>
        <p class="muted small">
          ${fnGetEmergencyFundMessage(oFund)}
          Objetivo: ${iTargetMonths} meses de gastos.
        </p>
      </div>
    </section>`;
}

function fnGetEmergencyFundMessage(oFund) {
  if (oFund.missing === 0) return `${ICON_OK} Completado. Pasa su aportación a inversión.`;
  if (oFund.monthsToGoal === null) return 'No tienes aportación al fondo: revisa el reparto en Ajustes.';
  const sGoalMonth = fnFormatMonthLabel(fnAddMonths(fnGetCurrentMonthKey(), oFund.monthsToGoal)).toLowerCase();
  return `Te faltan ${fnFormatMoneyRounded(oFund.missing)}. Con ${fnFormatMoneyRounded(oFund.monthlyContribution)} al mes lo completas en ${oFund.monthsToGoal} meses (${sGoalMonth}).`;
}

// Filas "nombre · % · euros" del reparto mensual y de las pagas extra
function fnRenderAllocationRows(aAllocations) {
  return aAllocations.map((oAllocation) => `<li><span>${fnEscapeHtml(oAllocation.name)} <span class="muted">${fnFormatPercent(oAllocation.pct)}</span></span><span class="num">${fnFormatMoney(oAllocation.amount)}</span></li>`).join('');
}

// Proyección de la inversión (hoja Proyeccion)
function fnRenderProjection(nInitialInvestment, nMonthlyInvestment, oReturnRates) {
  const sRows = PROJECTION_YEARS.map((iYears) => {
    const nContributed = nInitialInvestment + nMonthlyInvestment * MONTHS_PER_YEAR * iYears;
    const nConservative = fnFutureValue(oReturnRates.conservadora, iYears, nMonthlyInvestment, nInitialInvestment);
    const nLongTerm = fnFutureValue(oReturnRates.largoPlazo, iYears, nMonthlyInvestment, nInitialInvestment);
    return `<tr><th scope="row">${iYears} ${iYears === 1 ? 'año' : 'años'}</th><td>${fnFormatMoneyRounded(nContributed)}</td><td>${fnFormatMoneyRounded(nConservative)}</td><td>${fnFormatMoneyRounded(nLongTerm)}</td></tr>`;
  }).join('');

  return `<section>
      <div class="section-head"><h2>Proyección de la inversión</h2></div>
      <div class="panel pad">
        <p class="muted small">Empiezas con ${fnFormatMoneyRounded(nInitialInvestment)} y aportas ${fnFormatMoneyRounded(nMonthlyInvestment)} al mes. Es una estimación, no una garantía: sin inflación ni impuestos.</p>
        <table class="table">
          <thead><tr><th scope="col">Plazo</th><th scope="col">Aportado</th><th scope="col">Al ${fnFormatPercent(oReturnRates.conservadora)}</th><th scope="col">Al ${fnFormatPercent(oReturnRates.largoPlazo)}</th></tr></thead>
          <tbody>${sRows}</tbody>
        </table>
      </div>
    </section>`;
}
