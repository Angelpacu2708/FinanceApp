// Vista Ajustes: presupuesto, sobres, saldos, repartos, supuestos y copias de seguridad
import { fnCalculatePlan, fnCreateId, fnResetState } from '../store.js';
import { oApp, fnPersist, fnEnsureCategoryColors, fnGetCategoryColor } from '../appState.js';
import { fnRender } from '../router.js';
import { fnFormatMoney, fnFormatPercent, fnFormatNumberInput, fnParseNumber, fnEscapeHtml } from '../utils/format.js';
import { ICON_WARN, ICON_OK, ICON_X } from '../utils/icons.js';
import { fnShowToast } from '../utils/toast.js';

// Tipo de cada casilla (atributo data-kind y clase CSS in-<tipo>)
const FIELD_KIND = { NUMBER: 'num', PERCENT: 'pct', TAGS: 'tags', TEXT: 'text' };
const PERCENT_TOLERANCE = 0.0001; // margen para dar por buena una suma del 100 %

// ---------- Casillas ----------

// Valor tal como se muestra en la casilla (los porcentajes se guardan de 0 a 1 y se muestran de 0 a 100)
function fnFormatFieldValue(xValue, sKind) {
  if (sKind === FIELD_KIND.PERCENT) return fnFormatNumberInput((xValue || 0) * 100);
  if (sKind === FIELD_KIND.NUMBER) return fnFormatNumberInput(xValue);
  if (sKind === FIELD_KIND.TAGS) return (xValue || []).join(', ');
  return xValue ?? '';
}

// Convierte lo escrito al valor que se guarda. Devuelve NaN si un número no es válido.
function fnParseFieldValue(sText, sKind) {
  if (sKind === FIELD_KIND.NUMBER || sKind === FIELD_KIND.PERCENT) {
    const nNumber = fnParseNumber(sText);
    return sKind === FIELD_KIND.PERCENT ? nNumber / 100 : nNumber;
  }
  if (sKind === FIELD_KIND.TAGS) return sText.split(',').map((sTag) => sTag.trim()).filter(Boolean);
  return sText.trim();
}

// sPath indica dónde se guarda el valor, p. ej. 'settings.income.0.amount'
function fnRenderField(sPath, xValue, sKind = FIELD_KIND.NUMBER, sLabel = '') {
  const bIsNumeric = sKind === FIELD_KIND.NUMBER || sKind === FIELD_KIND.PERCENT;
  const sInputMode = bIsNumeric ? 'inputmode="decimal"' : '';
  const sPlaceholder = sKind === FIELD_KIND.TAGS ? 'placeholder="Etiquetas: Cena, Fiesta…"' : '';
  return `<input class="in in-${sKind}" data-path="${sPath}" data-kind="${sKind}" value="${fnEscapeHtml(fnFormatFieldValue(xValue, sKind))}" ${sInputMode} ${sPlaceholder} aria-label="${fnEscapeHtml(sLabel)}" autocomplete="off">`;
}

// Lista de nombre + importe (ingresos, gastos fijos, saldos)
function fnRenderEditableList(sKey, aItems, { withDelete: bWithDelete = true, addLabel: sAddLabel } = {}) {
  return `
    <ul class="panel edit">
      ${aItems.map((oItem, i) => `
        <li>
          ${fnRenderField(`settings.${sKey}.${i}.name`, oItem.name, FIELD_KIND.TEXT, 'Nombre')}
          <span class="amount">${fnRenderField(`settings.${sKey}.${i}.amount`, oItem.amount, FIELD_KIND.NUMBER, `Importe de ${oItem.name}`)}<span class="unit">€</span></span>
          ${bWithDelete ? `<button class="iconbtn del" data-action="del-item" data-key="${sKey}" data-i="${i}" aria-label="Eliminar ${fnEscapeHtml(oItem.name)}">${ICON_X}</button>` : ''}
        </li>`).join('')}
    </ul>
    ${sAddLabel ? `<button class="link add-row" data-action="add-item" data-key="${sKey}">${sAddLabel}</button>` : ''}`;
}

// Lista de nombre + porcentaje (reparto mensual y de pagas extra)
function fnRenderPercentList(sPath, aItems) {
  return `
    <ul class="panel edit">
      ${aItems.map((oItem, i) => `
        <li>
          <span class="lbl">${fnEscapeHtml(oItem.name)}</span>
          <span class="amount">${fnRenderField(`${sPath}.${i}.pct`, oItem.pct, FIELD_KIND.PERCENT, `Porcentaje para ${oItem.name}`)}<span class="unit">%</span></span>
        </li>`).join('')}
    </ul>`;
}

// ---------- Totales que se actualizan al escribir (elementos con data-live) ----------

const fnSumPercents = (aShares) => aShares.reduce((nTotal, oShare) => nTotal + oShare.pct, 0);
const fnIsHundredPercent = (nSum) => Math.abs(nSum - 1) < PERCENT_TOLERANCE;
const fnRenderPercentCheck = (nSum) => (fnIsHundredPercent(nSum)
  ? `${ICON_OK} Suma 100 %`
  : `${ICON_WARN} Suma ${fnFormatPercent(nSum)}: debe sumar 100 %`);

// Las claves coinciden con los valores de data-live del HTML
function fnGetLiveTotals() {
  const oSettings = oApp.state.settings;
  const oPlan = fnCalculatePlan(oSettings);
  const nAllocationSum = fnSumPercents(oSettings.reparto);
  const nBonusSum = fnSumPercents(oSettings.pagas.reparto);
  return {
    plan: `Ingresos ${fnFormatMoney(oPlan.income)}, gastos ${fnFormatMoney(oPlan.expenses)}. Te quedan ${fnFormatMoney(oPlan.remaining)} al mes para repartir.`,
    reparto: fnRenderPercentCheck(nAllocationSum),
    pagas: fnRenderPercentCheck(nBonusSum),
    repartoOk: fnIsHundredPercent(nAllocationSum),
    pagasOk: fnIsHundredPercent(nBonusSum),
  };
}

function fnUpdateLiveTotals() {
  const oTotals = fnGetLiveTotals();
  document.querySelectorAll('[data-live]').forEach((elLive) => {
    const sKey = elLive.dataset.live;
    elLive.innerHTML = oTotals[sKey];
    if (sKey === 'reparto' || sKey === 'pagas') elLive.classList.toggle('is-bad', !oTotals[sKey + 'Ok']);
  });
}

// ---------- Vista ----------

export function fnRenderSettingsView() {
  const oSettings = oApp.state.settings;
  const oTotals = fnGetLiveTotals();
  return `
    <header class="pagehead"><h1>Ajustes</h1></header>
    <p class="muted small intro">Los cambios se guardan al salir de cada casilla.</p>
    <p class="plan-line" data-live="plan">${oTotals.plan}</p>

    <section>
      <div class="section-head"><h2>Ingresos mensuales</h2></div>
      ${fnRenderEditableList('income', oSettings.income, { addLabel: 'Añadir ingreso' })}
    </section>

    <section>
      <div class="section-head"><h2>Gastos fijos</h2></div>
      <p class="muted small">Se descuentan solos cada mes; no hace falta apuntarlos.</p>
      ${fnRenderEditableList('fixed', oSettings.fixed, { addLabel: 'Añadir gasto fijo' })}
    </section>

    <section>
      <div class="section-head"><h2>Sobres de gasto variable</h2></div>
      <p class="muted small">El límite es lo que te permites gastar al mes. Las etiquetas, separadas por comas, sirven para clasificar dentro del sobre (por ejemplo Cena, Fiesta).</p>
      <ul class="panel edit cats">
        ${oSettings.categories.map(fnRenderCategoryRow).join('')}
      </ul>
      <button class="link add-row" data-action="add-cat">Añadir sobre</button>
    </section>

    <section id="saldos">
      <div class="section-head"><h2>Saldos actuales</h2></div>
      <p class="muted small">Actualízalos cuando cambien, por ejemplo una vez al mes.</p>
      ${fnRenderEditableList('saldos', oSettings.saldos, { withDelete: false })}
    </section>

    <section>
      <div class="section-head"><h2>Reparto de lo que sobra</h2><span class="sum" data-live="reparto">${oTotals.reparto}</span></div>
      ${fnRenderPercentList('settings.reparto', oSettings.reparto)}
    </section>

    <section>
      <div class="section-head"><h2>Pagas extra</h2><span class="sum" data-live="pagas">${oTotals.pagas}</span></div>
      <ul class="panel edit">
        <li><span class="lbl">Importe neto de cada paga</span><span class="amount">${fnRenderField('settings.pagas.importe', oSettings.pagas.importe, FIELD_KIND.NUMBER, 'Importe de cada paga')}<span class="unit">€</span></span></li>
        <li><span class="lbl">Pagas al año</span><span class="amount">${fnRenderField('settings.pagas.numero', oSettings.pagas.numero, FIELD_KIND.NUMBER, 'Número de pagas')}<span class="unit"></span></span></li>
      </ul>
      ${fnRenderPercentList('settings.pagas.reparto', oSettings.pagas.reparto)}
    </section>

    <section>
      <div class="section-head"><h2>Objetivos y supuestos</h2></div>
      <ul class="panel edit">
        <li><span class="lbl">Meses de gastos en el fondo de emergencia</span><span class="amount">${fnRenderField('settings.fondoMeses', oSettings.fondoMeses, FIELD_KIND.NUMBER, 'Meses')}<span class="unit"></span></span></li>
        <li><span class="lbl">Rentabilidad conservadora</span><span class="amount">${fnRenderField('settings.rentabilidad.conservadora', oSettings.rentabilidad.conservadora, FIELD_KIND.PERCENT, 'Rentabilidad conservadora')}<span class="unit">%</span></span></li>
        <li><span class="lbl">Rentabilidad a largo plazo</span><span class="amount">${fnRenderField('settings.rentabilidad.largoPlazo', oSettings.rentabilidad.largoPlazo, FIELD_KIND.PERCENT, 'Rentabilidad a largo plazo')}<span class="unit">%</span></span></li>
      </ul>
    </section>

    <section>
      <div class="section-head"><h2>Tus datos</h2></div>
      <p class="muted small">Todo se guarda solo en este dispositivo. Haz una copia de vez en cuando y guárdala en Archivos o iCloud.</p>
      <div class="btn-stack">
        <button class="btn" data-action="export-json">Exportar copia de seguridad</button>
        <label class="btn ghost">Importar copia de seguridad<input type="file" accept="application/json,.json" data-action="import-json" hidden></label>
        <button class="btn ghost" data-action="export-csv">Exportar movimientos a CSV (Excel)</button>
        <button class="btn danger" data-action="reset">Borrar todos mis datos</button>
      </div>
    </section>`;
}

// Un sobre: emoji, nombre, límite, botón de borrar y etiquetas
function fnRenderCategoryRow(oCategory, i) {
  return `
          <li style="--cat:${fnGetCategoryColor(oCategory)}">
            <div class="cat-line">
              <span class="swatch" aria-hidden="true"></span>
              ${fnRenderField(`settings.categories.${i}.emoji`, oCategory.emoji, FIELD_KIND.TEXT, 'Emoji')}
              ${fnRenderField(`settings.categories.${i}.name`, oCategory.name, FIELD_KIND.TEXT, 'Nombre del sobre')}
              <span class="amount">${fnRenderField(`settings.categories.${i}.limit`, oCategory.limit, FIELD_KIND.NUMBER, `Límite de ${oCategory.name}`)}<span class="unit">€</span></span>
              <button class="iconbtn del" data-action="del-cat" data-i="${i}" aria-label="Eliminar ${fnEscapeHtml(oCategory.name)}">${ICON_X}</button>
            </div>
            ${fnRenderField(`settings.categories.${i}.tags`, oCategory.tags, FIELD_KIND.TAGS, `Etiquetas de ${oCategory.name}`)}
          </li>`;
}

// ---------- Guardado ----------

// Escribe xValue en el estado siguiendo una ruta como 'settings.income.0.amount'
function fnSetValueAtPath(sPath, xValue) {
  const aKeys = sPath.split('.');
  let oTarget = oApp.state;
  for (let i = 0; i < aKeys.length - 1; i++) oTarget = oTarget[aKeys[i]];
  oTarget[aKeys[aKeys.length - 1]] = xValue;
}

// Guarda una casilla de Ajustes al salir de ella (evento change)
export function fnSaveSettingsField(elField) {
  if (!elField.dataset.path) return;
  const xValue = fnParseFieldValue(elField.value, elField.dataset.kind);
  if (Number.isNaN(xValue)) {
    fnShowToast('Escribe solo el número, por ejemplo 250');
    elField.focus();
    return;
  }
  fnSetValueAtPath(elField.dataset.path, xValue);
  fnPersist();
  fnUpdateLiveTotals();
}

export const oSettingsViewActions = {
  'add-item': (elTarget) => {
    const sKey = elTarget.dataset.key;
    const sNewName = sKey === 'income' ? 'Nuevo ingreso' : 'Nuevo gasto fijo';
    oApp.state.settings[sKey].push({ id: fnCreateId(), name: sNewName, amount: 0 });
    fnPersist(); fnRender();
  },
  'del-item': (elTarget) => {
    const aItems = oApp.state.settings[elTarget.dataset.key];
    const iIndex = Number(elTarget.dataset.i);
    if (confirm(`¿Eliminar «${aItems[iIndex].name}»?`)) { aItems.splice(iIndex, 1); fnPersist(); fnRender(); }
  },
  'add-cat': () => {
    oApp.state.settings.categories.push({ id: fnCreateId(), name: 'Nuevo sobre', emoji: '🏷️', limit: 0, tags: [] });
    fnEnsureCategoryColors(); fnPersist(); fnRender();
  },
  'del-cat': (elTarget) => {
    const iIndex = Number(elTarget.dataset.i);
    const oCategory = oApp.state.settings.categories[iIndex];
    const iMovementCount = oApp.state.movements.filter((oMovement) => oMovement.categoryId === oCategory.id).length;
    const sQuestion = iMovementCount
      ? `«${oCategory.name}» tiene ${iMovementCount} gastos. Se quedarán sin sobre. ¿Eliminarlo?`
      : `¿Eliminar «${oCategory.name}»?`;
    if (confirm(sQuestion)) { oApp.state.settings.categories.splice(iIndex, 1); fnPersist(); fnRender(); }
  },
  reset: () => {
    if (confirm('Se borrarán todos tus movimientos y ajustes. ¿Seguro? Exporta antes una copia si la quieres conservar.')) {
      oApp.state = fnResetState(); fnEnsureCategoryColors(); fnPersist(); fnRender(); fnShowToast('Datos restablecidos');
    }
  },
};
