import { oApp } from './appState.js';
import { fnRenderHomeLink } from './homeLink.js';

// Navegación entre vistas. Las vistas se registran desde app.js para que
// este módulo no dependa de ellas (las vistas sí importan fnRender()).
const VIEW_NAMES = ['mes', 'movimientos', 'ahorro', 'ajustes'];
const DEFAULT_VIEW = 'mes';
const elView = document.getElementById('view');
let oViewRenderers = {};

export function fnRegisterViews(oRenderers) {
  oViewRenderers = oRenderers;
}

export function fnGoToView(sView) {
  oApp.view = VIEW_NAMES.includes(sView) ? sView : DEFAULT_VIEW;
  const sActiveView = oApp.view;
  history.replaceState(null, '', sActiveView === DEFAULT_VIEW ? location.pathname : `#${sActiveView}`);
  document.querySelectorAll('.tab[data-view]').forEach((elTab) => {
    const bIsActive = elTab.dataset.view === sActiveView;
    elTab.classList.toggle('active', bIsActive);
    if (bIsActive) elTab.setAttribute('aria-current', 'page');
    else elTab.removeAttribute('aria-current');
  });
  fnRender();
  window.scrollTo(0, 0);
}

export function fnRender() {
  elView.innerHTML = fnRenderHomeLink() + oViewRenderers[oApp.view]();
}
