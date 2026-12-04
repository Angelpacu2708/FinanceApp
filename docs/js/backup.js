// Copias de seguridad: exportar e importar JSON, exportar movimientos a CSV
import { fnNormalizeState, MOVEMENT_TYPE } from './store.js';
import { oApp, fnPersist, fnEnsureCategoryColors, fnFindCategory } from './appState.js';
import { fnRender } from './router.js';
import { fnGetTodayISO } from './utils/format.js';
import { fnShowToast } from './utils/toast.js';

const CSV_HEADER = ['Fecha', 'Tipo', 'Importe', 'Sobre', 'Etiqueta', 'Concepto'];
const CSV_SEPARATOR = ';';          // Excel en español usa punto y coma
const UTF8_BOM = '﻿';          // para que Excel lea bien las tildes
const URL_REVOKE_DELAY_MS = 1000;

// En móvil abre el menú Compartir; si no está disponible, descarga el archivo
function fnDownloadFile(sFileName, sContent, sMimeType) {
  const oBlob = new Blob([sContent], { type: sMimeType });
  const oFile = new File([oBlob], sFileName, { type: sMimeType });
  if (navigator.canShare && navigator.canShare({ files: [oFile] })) {
    navigator.share({ files: [oFile], title: sFileName }).catch(() => {});
    return;
  }
  const elLink = document.createElement('a');
  elLink.href = URL.createObjectURL(oBlob);
  elLink.download = sFileName;
  document.body.appendChild(elLink); elLink.click(); elLink.remove();
  setTimeout(() => URL.revokeObjectURL(elLink.href), URL_REVOKE_DELAY_MS);
}

function fnExportCSV() {
  const aRows = [CSV_HEADER];
  [...oApp.state.movements]
    .sort((oMovementA, oMovementB) => oMovementA.date.localeCompare(oMovementB.date))
    .forEach((oMovement) => {
      const bIsIncome = oMovement.type === MOVEMENT_TYPE.INCOME;
      const nSignedAmount = bIsIncome ? oMovement.amount : -oMovement.amount;
      aRows.push([
        oMovement.date,
        bIsIncome ? 'Ingreso' : 'Gasto',
        String(nSignedAmount).replace('.', ','),
        fnFindCategory(oMovement.categoryId)?.name || '',
        oMovement.tag || '',
        oMovement.note || '',
      ]);
    });
  const fnQuoteCell = (xCell) => `"${String(xCell).replace(/"/g, '""')}"`;
  const sCsv = UTF8_BOM + aRows.map((aRow) => aRow.map(fnQuoteCell).join(CSV_SEPARATOR)).join('\r\n');
  fnDownloadFile(`movimientos-${fnGetTodayISO()}.csv`, sCsv, 'text/csv');
}

function fnExportJSON() {
  fnDownloadFile(`mis-gastos-copia-${fnGetTodayISO()}.json`, JSON.stringify(oApp.state, null, 2), 'application/json');
}

// Lee el archivo elegido en <input type="file" data-action="import-json">
export function fnImportJSON(elFileInput) {
  const oFile = elFileInput.files[0];
  if (!oFile) return;
  oFile.text().then((sText) => {
    try {
      const oImportedState = fnNormalizeState(JSON.parse(sText));
      if (!confirm(`La copia tiene ${oImportedState.movements.length} movimientos. Sustituirá tus datos actuales. ¿Continuar?`)) return;
      oApp.state = oImportedState;
      fnEnsureCategoryColors(); fnPersist(); fnRender(); fnShowToast('Copia importada');
    } catch {
      fnShowToast('Ese archivo no es una copia válida');
    }
  });
}

export const oBackupActions = {
  'export-json': fnExportJSON,
  'export-csv': fnExportCSV,
};
