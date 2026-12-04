// Aviso breve en la parte inferior de la pantalla
const elToast = document.getElementById('toast');
const TOAST_DURATION_MS = 2200;
let iToastTimer = null;

export function fnShowToast(sMessage) {
  elToast.textContent = sMessage;
  elToast.classList.add('show');
  clearTimeout(iToastTimer);
  iToastTimer = setTimeout(() => elToast.classList.remove('show'), TOAST_DURATION_MS);
}
