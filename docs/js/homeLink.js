// Enlace "Inicio" para volver a la página principal (angelpacu2708.github.io).
// Solo se muestra cuando hace falta: app instalada (sin botón atrás del navegador)
// o cuando se ha llegado desde la página principal.
import { ICON_BACK } from './utils/icons.js';

const HOME_URL = '/';
const CAME_FROM_HOME_KEY = 'finanzas.cameFromHome'; // sessionStorage: se recuerda al recargar
const APP_BASE_PATH = new URL('./', location.href).pathname; // p. ej. "/FinanceApp/"

const bShowHomeLink = fnIsStandalone() || fnCameFromHome();

function fnIsStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

// Llegada desde otra página del mismo sitio que no sea la propia app
function fnCameFromHome() {
  if (fnReadSessionFlag()) return true;
  if (!document.referrer) return false;
  const oReferrerUrl = new URL(document.referrer);
  const bIsFromHome = oReferrerUrl.origin === location.origin && !oReferrerUrl.pathname.startsWith(APP_BASE_PATH);
  if (bIsFromHome) fnSaveSessionFlag();
  return bIsFromHome;
}

function fnReadSessionFlag() {
  try { return sessionStorage.getItem(CAME_FROM_HOME_KEY) === '1'; } catch { return false; }
}

function fnSaveSessionFlag() {
  try { sessionStorage.setItem(CAME_FROM_HOME_KEY, '1'); } catch { /* sin sessionStorage: no se recuerda */ }
}

export function fnRenderHomeLink() {
  if (!bShowHomeLink) return '';
  return `<a class="homelink" href="${HOME_URL}">${ICON_BACK}Inicio</a>`;
}
