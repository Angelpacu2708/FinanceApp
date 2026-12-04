// Punto de entrada: registra las vistas, reparte los eventos y arranca la app.
import { fnRequestPersistence } from './store.js';
import { fnGoToView, fnRegisterViews } from './router.js';
import { fnRenderMonthView, oMonthViewActions } from './views/month.js';
import { fnRenderMovementsView, oMovementsViewActions } from './views/movements.js';
import { fnRenderSavingsView } from './views/savings.js';
import { fnRenderSettingsView, oSettingsViewActions, fnSaveSettingsField } from './views/settings.js';
import { oMonthNavActions } from './views/shared.js';
import { fnOpenSheet, oSheetActions, fnBindSheetEvents } from './sheet.js';
import { oBackupActions, fnImportJSON } from './backup.js';

const NEW_MOVEMENT_HASH = 'nuevo'; // abrir con #nuevo muestra directamente la hoja de añadir

// Las claves son los nombres de vista que se ven en la URL (#ahorro…) y en data-view
fnRegisterViews({
  mes: fnRenderMonthView,
  movimientos: fnRenderMovementsView,
  ahorro: fnRenderSavingsView,
  ajustes: fnRenderSettingsView,
});

// Cada data-action del HTML se resuelve con uno de estos manejadores: (elemento, evento) => void
const oActions = {
  ...oMonthNavActions,
  ...oMonthViewActions,
  ...oMovementsViewActions,
  ...oSheetActions,
  ...oSettingsViewActions,
  ...oBackupActions,
};

// ---------- Eventos ----------
document.addEventListener('click', (oEvent) => {
  const elGoButton = oEvent.target.closest('[data-view-go]');
  if (elGoButton) {
    fnGoToView(elGoButton.dataset.viewGo);
    if (elGoButton.dataset.anchor) document.getElementById(elGoButton.dataset.anchor)?.scrollIntoView();
    return;
  }
  const elTarget = oEvent.target.closest('[data-view], [data-action]');
  if (!elTarget) return;
  if (elTarget.dataset.view && elTarget.classList.contains('tab')) return fnGoToView(elTarget.dataset.view);

  const sAction = elTarget.dataset.action;
  const fnAction = Object.prototype.hasOwnProperty.call(oActions, sAction) ? oActions[sAction] : null;
  if (fnAction) fnAction(elTarget, oEvent);
});

fnBindSheetEvents();

document.getElementById('view').addEventListener('change', (oEvent) => {
  const elField = oEvent.target;
  if (elField.dataset.action === 'import-json') return fnImportJSON(elField);
  fnSaveSettingsField(elField);
});

// ---------- Arranque ----------
const sStartHash = location.hash.slice(1);
fnGoToView(sStartHash);
if (sStartHash === NEW_MOVEMENT_HASH) fnOpenSheet(null);
fnRequestPersistence();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
