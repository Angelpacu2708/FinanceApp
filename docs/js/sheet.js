// Hoja (diálogo) para añadir o editar un movimiento
import { fnCreateId, fnGetMonthKey, MOVEMENT_TYPE } from './store.js';
import { oApp, fnPersist, fnFindCategory, fnGetCategoryColor } from './appState.js';
import { fnRender } from './router.js';
import {
  fnFormatMoney, fnFormatNumberInput, fnParseNumber, fnEscapeHtml,
  fnGetTodayISO, fnGetCurrentMonthKey, fnGetDaysInMonth,
} from './utils/format.js';
import { fnShowToast } from './utils/toast.js';
import { ICON_CAMERA } from './utils/icons.js';
import { fnRecognizeText } from './ocr.js';
import { fnParseReceipt, fnFindLastExpenseByNote } from './receiptParser.js';

const elSheet = document.getElementById('sheet');
const FOCUS_DELAY_MS = 60; // espera a que se abra el diálogo antes de enfocar el importe
const SCAN_IDLE_TEXT = 'Escanear ticket';
const SCAN_PREPARING_TEXT = 'Preparando lector…';
const SCAN_ERROR_TEXT = 'No se ha podido leer el ticket. Revisa la conexión.';

// Copia de trabajo del movimiento mientras la hoja está abierta (amountText guarda el importe tal como se escribe)
let oDraft = null;
let bIsScanning = false; // hay un ticket leyéndose (puede tardar unos segundos)

export function fnOpenSheet(oMovement, sPresetCategoryId) {
  oDraft = oMovement
    ? { ...oMovement, amountText: fnFormatNumberInput(oMovement.amount) }
    : fnCreateEmptyDraft(sPresetCategoryId);
  fnRenderSheet();
  elSheet.showModal();
  if (!oMovement) setTimeout(() => elSheet.querySelector('#amount')?.focus(), FOCUS_DELAY_MS);
}

function fnCreateEmptyDraft(sPresetCategoryId) {
  return {
    id: null,
    type: MOVEMENT_TYPE.EXPENSE,
    amountText: '',
    note: '',
    categoryId: sPresetCategoryId || oApp.lastCategoryId || oApp.state.settings.categories[0]?.id,
    tag: '',
    date: fnGetDefaultDate(),
  };
}

// Hoy si se ve el mes actual. En otro mes: su último día si es pasado, el primero si es futuro.
function fnGetDefaultDate() {
  const sCurrentMonth = fnGetCurrentMonthKey();
  if (oApp.month === sCurrentMonth) return fnGetTodayISO();
  if (oApp.month < sCurrentMonth) return `${oApp.month}-${String(fnGetDaysInMonth(oApp.month)).padStart(2, '0')}`;
  return `${oApp.month}-01`;
}

function fnGetSheetTitle(bIsIncome) {
  if (oDraft.id) return 'Editar';
  return bIsIncome ? 'Nuevo ingreso' : 'Nuevo gasto';
}

function fnRenderSheet() {
  const bIsIncome = oDraft.type === MOVEMENT_TYPE.INCOME;
  elSheet.innerHTML = `
    <form method="dialog" class="sheet" novalidate>
      <div class="sheet-head">
        <button type="button" class="link" data-action="close">Cancelar</button>
        <h2 id="sheet-title">${fnGetSheetTitle(bIsIncome)}</h2>
        <button type="submit" class="link strong" data-action="save">Guardar</button>
      </div>

      <div class="seg" role="radiogroup" aria-label="Tipo">
        <button type="button" role="radio" aria-checked="${!bIsIncome}" class="${!bIsIncome ? 'is-on' : ''}" data-action="type" data-type="${MOVEMENT_TYPE.EXPENSE}">Gasto</button>
        <button type="button" role="radio" aria-checked="${bIsIncome}" class="${bIsIncome ? 'is-on' : ''}" data-action="type" data-type="${MOVEMENT_TYPE.INCOME}">Ingreso</button>
      </div>

      <label class="amount-big">
        <span class="sr">Importe</span>
        <span class="sign" aria-hidden="true">${bIsIncome ? '+' : '−'}</span>
        <input id="amount" name="amount" inputmode="decimal" placeholder="0,00" value="${fnEscapeHtml(oDraft.amountText)}" autocomplete="off" required>
        <span class="unit">€</span>
      </label>
      <p class="err" id="amount-err" hidden>Escribe un importe mayor que 0.</p>

      ${oDraft.id || bIsIncome ? '' : fnRenderScanButton()}

      <label class="fld">
        <span>Concepto</span>
        <input id="note" name="note" placeholder="${bIsIncome ? 'Venta en Wallapop' : 'Me voy a cenar'}" value="${fnEscapeHtml(oDraft.note)}" autocomplete="off" maxlength="80">
      </label>

      ${bIsIncome ? '' : fnRenderExpenseFields()}

      <label class="fld">
        <span>Fecha</span>
        <input id="date" name="date" type="date" value="${fnEscapeHtml(oDraft.date)}" required>
      </label>

      ${oDraft.id ? '<button type="button" class="btn danger wide" data-action="delete">Eliminar movimiento</button>' : ''}
    </form>`;
}

// Elegir sobre y etiqueta (solo para gastos)
function fnRenderExpenseFields() {
  const aTags = fnFindCategory(oDraft.categoryId)?.tags || [];
  // Etiqueta del movimiento que ya no está en la lista del sobre: se muestra igualmente
  const bHasExtraTag = oDraft.tag && !aTags.includes(oDraft.tag);
  return `
      <fieldset class="fld">
        <legend>Sobre</legend>
        <div class="chips-wrap">
          ${oApp.state.settings.categories.map((oCategory) => `
            <button type="button" class="chip ${oCategory.id === oDraft.categoryId ? 'is-on' : ''}" style="--cat:${fnGetCategoryColor(oCategory)}"
              data-action="pick-cat" data-cat="${fnEscapeHtml(oCategory.id)}" aria-pressed="${oCategory.id === oDraft.categoryId}">
              <span aria-hidden="true">${fnEscapeHtml(oCategory.emoji)}</span> ${fnEscapeHtml(oCategory.name)}</button>`).join('')}
        </div>
      </fieldset>

      <fieldset class="fld">
        <legend>Etiqueta <span class="muted">(opcional)</span></legend>
        <div class="chips-wrap">
          ${aTags.map((sTag) => `<button type="button" class="chip small ${sTag === oDraft.tag ? 'is-on' : ''}" data-action="pick-tag" data-tag="${fnEscapeHtml(sTag)}" aria-pressed="${sTag === oDraft.tag}">${fnEscapeHtml(sTag)}</button>`).join('')}
          ${bHasExtraTag ? `<button type="button" class="chip small is-on" data-action="pick-tag" data-tag="${fnEscapeHtml(oDraft.tag)}" aria-pressed="true">${fnEscapeHtml(oDraft.tag)}</button>` : ''}
        </div>
        <div class="newtag">
          <input id="newtag" placeholder="Nueva etiqueta, p. ej. Cena nocturna" autocomplete="off" maxlength="30">
          <button type="button" class="btn small ghost" data-action="add-tag">Añadir</button>
        </div>
      </fieldset>`;
}

// Botón para hacer o elegir la foto de un ticket (solo al añadir un gasto)
function fnRenderScanButton() {
  return `
      <label class="btn small ghost scan-btn">
        ${ICON_CAMERA}<span id="scan-status">${bIsScanning ? SCAN_PREPARING_TEXT : SCAN_IDLE_TEXT}</span>
        <input id="receipt-file" type="file" accept="image/*" class="sr" ${bIsScanning ? 'disabled' : ''}>
      </label>`;
}

function fnSetScanning(bScanning, sStatusText) {
  bIsScanning = bScanning;
  const elStatus = elSheet.querySelector('#scan-status'); if (elStatus) elStatus.textContent = sStatusText;
  const elFile = elSheet.querySelector('#receipt-file'); if (elFile) elFile.disabled = bScanning;
}

async function fnScanReceipt(oFile) {
  if (!oFile || bIsScanning) return;
  const oScannedDraft = oDraft;
  fnSetScanning(true, SCAN_PREPARING_TEXT);
  let oReceipt = null;
  try {
    const sText = await fnRecognizeText(oFile, (nProgress) => fnSetScanning(true, `Leyendo ticket… ${Math.round(nProgress * 100)} %`));
    oReceipt = fnParseReceipt(sText, fnGetTodayISO());
  } catch (oError) {
    console.error(oError);
    fnShowToast(SCAN_ERROR_TEXT);
  }
  fnSetScanning(false, SCAN_IDLE_TEXT);
  // Si mientras tanto se cerró la hoja o se abrió otra, el resultado ya no sirve
  if (oReceipt && oDraft === oScannedDraft && elSheet.open) fnApplyReceipt(oReceipt);
}

// Rellena la hoja con lo leído; el sobre se propone según el último gasto con el mismo concepto
function fnApplyReceipt(oReceipt) {
  fnSyncDraft();
  if (oReceipt.amount) oDraft.amountText = fnFormatNumberInput(oReceipt.amount);
  if (oReceipt.date) oDraft.date = oReceipt.date;
  if (oReceipt.merchant && !oDraft.note.trim()) oDraft.note = oReceipt.merchant;
  const oPreviousExpense = fnFindLastExpenseByNote(oApp.state.movements, oDraft.note);
  if (oPreviousExpense && fnFindCategory(oPreviousExpense.categoryId)) {
    oDraft.categoryId = oPreviousExpense.categoryId;
    oDraft.tag = oPreviousExpense.tag || '';
  }
  fnRenderSheet();
  fnShowToast(oReceipt.amount ? `Leído ${fnFormatMoney(oReceipt.amount)}: revísalo y elige el sobre` : 'No he encontrado el total: escríbelo a mano');
}

// Guarda lo escrito antes de volver a pintar la hoja
function fnSyncDraft() {
  const elAmount = elSheet.querySelector('#amount'); if (elAmount) oDraft.amountText = elAmount.value;
  const elNote = elSheet.querySelector('#note'); if (elNote) oDraft.note = elNote.value;
  const elDate = elSheet.querySelector('#date'); if (elDate) oDraft.date = elDate.value;
}

function fnSaveDraft() {
  fnSyncDraft();
  const nAmount = fnParseNumber(oDraft.amountText);
  if (!(nAmount > 0)) {
    elSheet.querySelector('#amount-err').hidden = false;
    elSheet.querySelector('#amount').focus();
    return;
  }
  const bIsIncome = oDraft.type === MOVEMENT_TYPE.INCOME;
  const oMovement = {
    id: oDraft.id || fnCreateId(),
    type: oDraft.type,
    amount: Math.round(nAmount * 100) / 100,
    note: oDraft.note.trim(),
    categoryId: bIsIncome ? null : oDraft.categoryId,
    tag: bIsIncome ? '' : (oDraft.tag || ''),
    date: oDraft.date || fnGetTodayISO(),
    created: oDraft.created || new Date().toISOString(),
  };
  const iExistingIndex = oApp.state.movements.findIndex((oSaved) => oSaved.id === oMovement.id);
  const bIsEdit = iExistingIndex >= 0;
  if (bIsEdit) oApp.state.movements[iExistingIndex] = oMovement;
  else oApp.state.movements.push(oMovement);
  if (!bIsIncome) oApp.lastCategoryId = oMovement.categoryId;
  fnPersist();
  elSheet.close();
  oApp.month = fnGetMonthKey(oMovement.date);
  fnRender();
  fnShowToast(fnGetSavedMessage(bIsEdit, oMovement));
}

function fnGetSavedMessage(bIsEdit, oMovement) {
  if (bIsEdit) return 'Cambios guardados';
  const sKind = oMovement.type === MOVEMENT_TYPE.INCOME ? 'Ingreso' : 'Gasto';
  return `${sKind} guardado: ${fnFormatMoney(oMovement.amount)}`;
}

function fnAddTagToDraft() {
  fnSyncDraft();
  const sNewTag = elSheet.querySelector('#newtag').value.trim();
  if (!sNewTag) return;
  const oCategory = fnFindCategory(oDraft.categoryId);
  const fnIsSameTag = (sTag) => sTag.toLowerCase() === sNewTag.toLowerCase();
  if (oCategory && !oCategory.tags.some(fnIsSameTag)) { oCategory.tags.push(sNewTag); fnPersist(); }
  // Si ya existía con otras mayúsculas, se usa la existente
  oDraft.tag = oCategory?.tags.find(fnIsSameTag) || sNewTag;
  fnRenderSheet();
}

export const oSheetActions = {
  add: (elTarget) => fnOpenSheet(null, elTarget.dataset.cat),
  edit: (elTarget) => fnOpenSheet(oApp.state.movements.find((oMovement) => oMovement.id === elTarget.dataset.id)),
  close: () => elSheet.close(),
  save: (elTarget, oEvent) => { oEvent.preventDefault(); fnSaveDraft(); },
  type: (elTarget) => { fnSyncDraft(); oDraft.type = elTarget.dataset.type; fnRenderSheet(); },
  'pick-cat': (elTarget) => {
    fnSyncDraft();
    // Al cambiar de sobre, la etiqueta anterior deja de tener sentido
    if (oDraft.categoryId !== elTarget.dataset.cat) { oDraft.categoryId = elTarget.dataset.cat; oDraft.tag = ''; }
    fnRenderSheet();
  },
  'pick-tag': (elTarget) => {
    fnSyncDraft();
    // Pulsar la etiqueta ya elegida la quita
    oDraft.tag = oDraft.tag === elTarget.dataset.tag ? '' : elTarget.dataset.tag;
    fnRenderSheet();
  },
  'add-tag': fnAddTagToDraft,
  delete: () => {
    if (confirm('¿Eliminar este movimiento?')) {
      oApp.state.movements = oApp.state.movements.filter((oMovement) => oMovement.id !== oDraft.id);
      fnPersist(); elSheet.close(); fnRender(); fnShowToast('Movimiento eliminado');
    }
  },
};

// Eventos propios del diálogo (los clics con data-action los reparte app.js)
export function fnBindSheetEvents() {
  elSheet.addEventListener('submit', (oEvent) => { oEvent.preventDefault(); fnSaveDraft(); });
  elSheet.addEventListener('keydown', (oEvent) => {
    if (oEvent.key === 'Enter' && oEvent.target.id === 'newtag') {
      oEvent.preventDefault();
      elSheet.querySelector('[data-action="add-tag"]').click();
    }
  });
  elSheet.addEventListener('input', (oEvent) => {
    if (oEvent.target.id === 'amount') elSheet.querySelector('#amount-err').hidden = true;
  });
  elSheet.addEventListener('change', (oEvent) => {
    if (oEvent.target.id !== 'receipt-file') return;
    fnScanReceipt(oEvent.target.files[0]);
    oEvent.target.value = ''; // permite volver a elegir la misma foto
  });
  // Cerrar al tocar fuera de la hoja
  elSheet.addEventListener('click', (oEvent) => { if (oEvent.target === elSheet) elSheet.close(); });
}
