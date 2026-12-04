import {
  loadState, saveState, resetState, normalize, requestPersistence,
  uid, monthSummary, monthKey, plan, fv,
} from './store.js';

// ---------- Estado ----------
let state = loadState();
ensureColors();
let view = 'mes';
let ym = todayISO().slice(0, 7);
let filterCat = 'all';
let chartSel = null;
let lastCategory = state.settings.categories[0]?.id;

const $view = document.getElementById('view');
const $sheet = document.getElementById('sheet');
const $toast = document.getElementById('toast');

// ---------- Utilidades ----------
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const eur0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const pctFmt = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
const money = (n) => eur.format(n || 0);
const money0 = (n) => eur0.format(Math.round(n || 0));

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parseNum(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(/\s|€/g, '');
  if (!s) return 0;
  // Acepta 1.234,56 y 1234.56
  const norm = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(norm);
  return Number.isFinite(n) ? n : NaN;
}
const numInput = (n) => (Math.round((n || 0) * 100) / 100).toString().replace('.', ',');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return cap(new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
}
function shortMonth(key) {
  const [y, m] = key.split('-').map(Number);
  return cap(new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short' }).replace('.', ''));
}
function addMonths(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function daysInMonth(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
function dayLabel(iso) {
  const t = todayISO();
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yIso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  if (iso === t) return 'Hoy';
  if (iso === yIso) return 'Ayer';
  const [yy, mm, dd] = iso.split('-').map(Number);
  return cap(new Date(yy, mm - 1, dd).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
}

function persist() { saveState(state); }

function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $toast.classList.remove('show'), 2200);
}

// Cada categoría conserva su color aunque se borren o reordenen otras
function ensureColors() {
  const used = new Set();
  state.settings.categories.forEach((c) => { if (c.color) used.add(c.color); });
  state.settings.categories.forEach((c) => {
    if (!c.color) {
      let slot = 1;
      while (used.has(slot) && slot <= 8) slot++;
      c.color = slot <= 8 ? slot : 0;
      used.add(c.color);
    }
  });
}
const catVar = (c) => (c && c.color ? `var(--c${c.color})` : 'var(--ink-3)');
const catById = (id) => state.settings.categories.find((c) => c.id === id);

const ICON_WARN = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 21h20L12 3Z"/><path d="M12 10v5M12 18v.01"/></svg>';
const ICON_OK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>';

// ---------- Navegación ----------
const VIEWS = ['mes', 'movimientos', 'ahorro', 'ajustes'];
function go(v) {
  view = VIEWS.includes(v) ? v : 'mes';
  v = view;
  history.replaceState(null, '', v === 'mes' ? location.pathname : `#${v}`);
  document.querySelectorAll('.tab[data-view]').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === v);
    if (b.dataset.view === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  render();
  window.scrollTo(0, 0);
}

function render() {
  const fn = { mes: renderMes, movimientos: renderMovs, ahorro: renderAhorro, ajustes: renderAjustes }[view];
  $view.innerHTML = fn();
}

function monthNav() {
  const isCurrent = ym === todayISO().slice(0, 7);
  return `
    <header class="monthnav">
      <button class="iconbtn" data-action="prev-month" aria-label="Mes anterior">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>
      </button>
      <h1>${monthLabel(ym)}</h1>
      <button class="iconbtn" data-action="next-month" aria-label="Mes siguiente" ${isCurrent ? 'disabled' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </header>`;
}

// ---------- Vista: Mes ----------
function renderMes() {
  const s = monthSummary(state, ym);
  const today = todayISO();
  const isCurrent = ym === today.slice(0, 7);
  const isFuture = ym > today.slice(0, 7);
  const dim = daysInMonth(ym);
  const day = isCurrent ? Number(today.slice(8, 10)) : (isFuture ? 0 : dim);
  const daysLeft = dim - day + 1;
  const pace = day / dim;

  let hero;
  if (isCurrent) {
    const perDay = s.disponible / daysLeft;
    hero = `
      <p class="hero-lead">Te quedan</p>
      <p class="hero-num">${money(s.disponible)}</p>
      <p class="hero-sub">para gastar hasta el día ${dim}: unos <strong>${money(perDay)} al día</strong>.</p>`;
  } else {
    const presupuesto = s.plan.variables;
    hero = `
      <p class="hero-lead">Gastaste</p>
      <p class="hero-num">${money(s.gastado)}</p>
      <p class="hero-sub">de ${money(presupuesto)} presupuestados en gastos variables.</p>`;
  }
  const warn = s.exceso > 0
    ? `<p class="alert">${ICON_WARN}<span>Te has pasado ${money(s.exceso)} en algún sobre. Sale de tu ahorro del mes.</span></p>`
    : '';

  const sobres = s.cats.map((c) => {
    const over = c.left < 0;
    const ratio = c.limit > 0 ? Math.min(c.spent / c.limit, 1) : (c.spent > 0 ? 1 : 0);
    const tags = Object.entries(c.byTag).sort((a, b) => b[1] - a[1]);
    const status = c.limit === 0
      ? `${money(c.spent)}`
      : over
        ? `<span class="over">${ICON_WARN}Te pasas ${money(-c.left)}</span>`
        : `Quedan ${money(c.left)}`;
    return `
      <li>
        <details class="sobre" style="--cat:${catVar(c)}">
          <summary>
            <span class="sobre-name"><span class="emoji" aria-hidden="true">${esc(c.emoji)}</span>${esc(c.name)}</span>
            <span class="sobre-status">${status}</span>
            <span class="meter" role="img" aria-label="${esc(c.name)}: ${money(c.spent)} gastados de ${money(c.limit)}">
              <span class="meter-fill ${over ? 'is-over' : ''}" style="width:${(ratio * 100).toFixed(1)}%"></span>
              ${isCurrent && c.limit > 0 ? `<span class="meter-pace" style="left:${(pace * 100).toFixed(1)}%"></span>` : ''}
            </span>
            <span class="sobre-meta">${money(c.spent)}${c.limit > 0 ? ` de ${money(c.limit)}` : ' sin límite'}</span>
          </summary>
          <div class="sobre-detail">
            ${tags.length
              ? `<ul class="taglist">${tags.map(([t, v]) => `<li><span>${esc(t)}</span><span class="num">${money(v)}</span></li>`).join('')}</ul>`
              : '<p class="muted">Sin gastos en este sobre.</p>'}
            <button class="link" data-action="add" data-cat="${esc(c.id)}">Añadir gasto aquí</button>
          </div>
        </details>
      </li>`;
  }).join('');

  const recent = [...s.movs].sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created)).slice(0, 5);

  const setup = s.plan.ingresos === 0 && state.movements.length === 0
    ? `<div class="empty setup"><p>Aún no tienes tu presupuesto. Importa tu copia de seguridad o escribe tus ingresos, gastos fijos y límites en Ajustes.</p><button class="btn" data-view-go="ajustes">Ir a Ajustes</button></div>`
    : '';

  return `
    ${monthNav()}
    ${setup}
    <section class="hero">${hero}${warn}</section>

    <section class="figures" aria-label="Resumen del mes">
      <div><span class="fig-label">Ingresos</span><span class="fig-num">${money0(s.ingresos)}</span></div>
      <div><span class="fig-label">Gastos fijos</span><span class="fig-num">${money0(s.plan.fijos)}</span></div>
      <div><span class="fig-label">Variables</span><span class="fig-num">${money0(s.gastado)}</span></div>
    </section>

    <section class="savings">
      <p>Ahorro previsto este mes</p>
      <p class="savings-num ${s.ahorroPrevisto < s.plan.restante - 0.005 ? 'is-low' : ''}">${money(s.ahorroPrevisto)}</p>
      <p class="muted small">Tu plan era ${money(s.plan.restante)}.</p>
    </section>

    <section>
      <div class="section-head">
        <h2>Sobres del mes</h2>
        ${isCurrent ? '<span class="legend-pace"><span class="pace-mark" aria-hidden="true"></span>Hoy</span>' : ''}
      </div>
      <ul class="panel sobres">${sobres}</ul>
    </section>

    ${renderHistory()}

    <section>
      <div class="section-head">
        <h2>Últimos movimientos</h2>
        ${s.movs.length ? '<button class="link" data-view-go="movimientos">Ver todos</button>' : ''}
      </div>
      ${recent.length
        ? `<ul class="panel movs">${recent.map(movRow).join('')}</ul>`
        : `<div class="empty"><p>Aún no hay gastos en ${monthLabel(ym).toLowerCase()}.</p><button class="btn" data-action="add">Añadir el primero</button></div>`}
    </section>`;
}

function renderHistory() {
  const months = [];
  for (let i = 5; i >= 0; i--) months.push(addMonths(ym, -i));
  const data = months.map((k) => ({ k, v: monthSummary(state, k).gastado }));
  const budget = plan(state.settings).variables;
  const max = Math.max(budget, ...data.map((d) => d.v), 1) * 1.1;
  const sel = data.find((d) => d.k === chartSel) || data[data.length - 1];
  return `
    <section>
      <div class="section-head"><h2>Gasto variable, últimos 6 meses</h2></div>
      <div class="panel chart">
        <p class="chart-readout"><strong>${monthLabel(sel.k)}</strong>: ${money(sel.v)} de ${money(budget)}</p>
        <div class="bars" role="list">
          <span class="budget-line" style="bottom:${(budget / max * 100).toFixed(2)}%"><span>Presupuesto</span></span>
          ${data.map((d) => `
            <button class="bar ${d.k === sel.k ? 'is-sel' : ''} ${d.v > budget ? 'is-over' : ''}" role="listitem"
              data-action="chart-sel" data-k="${d.k}" aria-label="${monthLabel(d.k)}: ${money(d.v)}">
              <span class="bar-fill" style="height:${(d.v / max * 100).toFixed(2)}%"></span>
            </button>`).join('')}
        </div>
        <div class="bar-labels">${data.map((d) => `<span>${shortMonth(d.k)}</span>`).join('')}</div>
      </div>
    </section>`;
}

function movRow(m) {
  const c = catById(m.categoryId);
  const isIncome = m.type === 'ingreso';
  const title = m.note || m.tag || (isIncome ? 'Ingreso' : c?.name || 'Gasto');
  const sub = isIncome ? 'Ingreso' : [c ? c.name : 'Sin categoría', m.note && m.tag ? m.tag : ''].filter(Boolean).join(', ');
  return `
    <li>
      <button class="mov" data-action="edit" data-id="${esc(m.id)}">
        <span class="mov-dot" style="--cat:${isIncome ? 'var(--good)' : catVar(c)}" aria-hidden="true">${isIncome ? '＋' : esc(c?.emoji || '•')}</span>
        <span class="mov-text"><span class="mov-title">${esc(title)}</span><span class="mov-sub">${esc(sub)}</span></span>
        <span class="mov-amt ${isIncome ? 'is-income' : ''}">${isIncome ? '+' : '−'}${money(m.amount)}</span>
      </button>
    </li>`;
}

// ---------- Vista: Movimientos ----------
function renderMovs() {
  const s = monthSummary(state, ym);
  let list = s.movs;
  if (filterCat === 'ingreso') list = list.filter((m) => m.type === 'ingreso');
  else if (filterCat !== 'all') list = list.filter((m) => m.categoryId === filterCat && m.type !== 'ingreso');
  list = [...list].sort((a, b) => (b.date + b.created).localeCompare(a.date + a.created));

  const groups = {};
  list.forEach((m) => { (groups[m.date] = groups[m.date] || []).push(m); });

  const chips = [
    `<button class="chip ${filterCat === 'all' ? 'is-on' : ''}" data-action="filter" data-cat="all">Todos</button>`,
    ...state.settings.categories.map((c) => `<button class="chip ${filterCat === c.id ? 'is-on' : ''}" data-action="filter" data-cat="${esc(c.id)}" style="--cat:${catVar(c)}"><span aria-hidden="true">${esc(c.emoji)}</span> ${esc(c.name)}</button>`),
    `<button class="chip ${filterCat === 'ingreso' ? 'is-on' : ''}" data-action="filter" data-cat="ingreso">Ingresos</button>`,
  ].join('');

  const total = list.filter((m) => m.type !== 'ingreso').reduce((a, m) => a + m.amount, 0);

  return `
    ${monthNav()}
    <div class="chips-row" role="group" aria-label="Filtrar por categoría">${chips}</div>
    ${list.length ? `<p class="muted small list-total">${list.length} movimiento${list.length === 1 ? '' : 's'}, ${money(total)} en gastos</p>` : ''}
    ${Object.keys(groups).length
      ? Object.entries(groups).map(([date, ms]) => {
          const dayTotal = ms.filter((m) => m.type !== 'ingreso').reduce((a, m) => a + m.amount, 0);
          return `
            <section class="day">
              <div class="section-head"><h2>${dayLabel(date)}</h2><span class="muted num">${dayTotal ? '−' + money(dayTotal) : ''}</span></div>
              <ul class="panel movs">${ms.map(movRow).join('')}</ul>
            </section>`;
        }).join('')
      : `<div class="empty"><p>No hay movimientos${filterCat !== 'all' ? ' con este filtro' : ''} en ${monthLabel(ym).toLowerCase()}.</p><button class="btn" data-action="add">Añadir gasto</button></div>`}`;
}

// ---------- Vista: Ahorro ----------
function renderAhorro() {
  const st = state.settings;
  const p = plan(st);
  const saldo = (id) => st.saldos.find((x) => x.id === id)?.amount || 0;
  const rep = (id) => p.reparto.find((x) => x.id === id)?.euros || 0;
  const pag = (id) => p.pagas.find((x) => x.id === id)?.euros || 0;
  const totalAhorrado = st.saldos.reduce((a, x) => a + (x.amount || 0), 0);
  const totalMes = p.reparto.reduce((a, x) => a + x.euros, 0);

  // Fondo de emergencia (hoja Reparto)
  const objetivo = st.fondoMeses * p.gastos;
  const tengo = saldo('emergencia');
  const falta = Math.max(objetivo - tengo, 0);
  const aporteMes = rep('emergencia') + pag('emergencia') / 12;
  const meses = falta === 0 ? 0 : aporteMes > 0 ? Math.ceil(falta / aporteMes) : null;
  const ratio = objetivo > 0 ? Math.min(tengo / objetivo, 1) : 1;
  const fin = meses ? monthLabel(addMonths(todayISO().slice(0, 7), meses)).toLowerCase() : '';

  // Dentro de 12 meses (hoja Resumen)
  const anual = totalMes * 12 + pag('emergencia') + pag('vacaciones');

  // Proyección (hoja Proyeccion)
  const inicial = saldo('inversion');
  const mensual = rep('inversion');
  const years = [1, 3, 5, 10, 15, 20, 30];
  const rows = years.map((y) => {
    const aportado = inicial + mensual * 12 * y;
    const cons = fv(st.rentabilidad.conservadora, y, mensual, inicial);
    const lp = fv(st.rentabilidad.largoPlazo, y, mensual, inicial);
    return `<tr><th scope="row">${y} ${y === 1 ? 'año' : 'años'}</th><td>${money0(aportado)}</td><td>${money0(cons)}</td><td>${money0(lp)}</td></tr>`;
  }).join('');

  return `
    <header class="pagehead"><h1>Ahorro</h1></header>

    <section class="hero">
      <p class="hero-lead">Tienes ahorrado</p>
      <p class="hero-num">${money(totalAhorrado)}</p>
      <p class="hero-sub">En 12 meses podrías tener unos <strong>${money0(totalAhorrado + anual)}</strong>, sin contar rentabilidad.</p>
    </section>

    <section>
      <div class="section-head"><h2>Dónde está</h2><button class="link" data-view-go="ajustes" data-anchor="saldos">Actualizar saldos</button></div>
      <ul class="panel rows">
        ${st.saldos.map((x) => `<li><span>${esc(x.name)}</span><span class="num">${money(x.amount)}</span></li>`).join('')}
      </ul>
    </section>

    <section>
      <div class="section-head"><h2>Fondo de emergencia</h2></div>
      <div class="panel pad">
        <p class="goal"><span class="num">${money0(tengo)}</span> de <span class="num">${money0(objetivo)}</span></p>
        <span class="meter big" role="img" aria-label="Fondo de emergencia al ${pctFmt.format(ratio)}">
          <span class="meter-fill" style="width:${(ratio * 100).toFixed(1)}%; --cat: var(--brand)"></span>
        </span>
        <p class="muted small">
          ${falta === 0
            ? `${ICON_OK} Completado. Pasa su aportación a inversión.`
            : meses === null
              ? 'No tienes aportación al fondo: revisa el reparto en Ajustes.'
              : `Te faltan ${money0(falta)}. Con ${money0(aporteMes)} al mes lo completas en ${meses} meses (${fin}).`}
          Objetivo: ${st.fondoMeses} meses de gastos.
        </p>
      </div>
    </section>

    <section>
      <div class="section-head"><h2>Lo que apartas cada mes</h2><span class="num muted">${money(totalMes)}</span></div>
      <ul class="panel rows">
        ${p.reparto.map((x) => `<li><span>${esc(x.name)} <span class="muted">${pctFmt.format(x.pct)}</span></span><span class="num">${money(x.euros)}</span></li>`).join('')}
      </ul>
      ${p.restante < 0 ? `<p class="alert">${ICON_WARN}<span>Tu presupuesto gasta más de lo que ingresas: no queda nada para repartir.</span></p>` : ''}
    </section>

    <section>
      <div class="section-head"><h2>Pagas extra</h2><span class="num muted">${money(p.totalPagas)} al año</span></div>
      <ul class="panel rows">
        ${p.pagas.map((x) => `<li><span>${esc(x.name)} <span class="muted">${pctFmt.format(x.pct)}</span></span><span class="num">${money(x.euros)}</span></li>`).join('')}
      </ul>
    </section>

    <section>
      <div class="section-head"><h2>Proyección de la inversión</h2></div>
      <div class="panel pad">
        <p class="muted small">Empiezas con ${money0(inicial)} y aportas ${money0(mensual)} al mes. Es una estimación, no una garantía: sin inflación ni impuestos.</p>
        <table class="table">
          <thead><tr><th scope="col">Plazo</th><th scope="col">Aportado</th><th scope="col">Al ${pctFmt.format(st.rentabilidad.conservadora)}</th><th scope="col">Al ${pctFmt.format(st.rentabilidad.largoPlazo)}</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
}

// ---------- Vista: Ajustes ----------
function field(path, value, kind = 'num', label = '') {
  const v = kind === 'pct' ? numInput((value || 0) * 100) : kind === 'num' ? numInput(value) : kind === 'tags' ? (value || []).join(', ') : (value ?? '');
  const mode = kind === 'num' || kind === 'pct' ? 'inputmode="decimal"' : '';
  const ph = kind === 'tags' ? 'placeholder="Etiquetas: Cena, Fiesta…"' : '';
  return `<input class="in in-${kind}" data-path="${path}" data-kind="${kind}" value="${esc(v)}" ${mode} ${ph} aria-label="${esc(label)}" autocomplete="off">`;
}

function editableList(key, items, { withDelete = true, addLabel } = {}) {
  return `
    <ul class="panel edit">
      ${items.map((x, i) => `
        <li>
          ${field(`settings.${key}.${i}.name`, x.name, 'text', 'Nombre')}
          <span class="amount">${field(`settings.${key}.${i}.amount`, x.amount, 'num', `Importe de ${x.name}`)}<span class="unit">€</span></span>
          ${withDelete ? `<button class="iconbtn del" data-action="del-item" data-key="${key}" data-i="${i}" aria-label="Eliminar ${esc(x.name)}">${ICON_X}</button>` : ''}
        </li>`).join('')}
    </ul>
    ${addLabel ? `<button class="link add-row" data-action="add-item" data-key="${key}">${addLabel}</button>` : ''}`;
}
const ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

function pctList(path, items) {
  return `
    <ul class="panel edit">
      ${items.map((x, i) => `
        <li>
          <span class="lbl">${esc(x.name)}</span>
          <span class="amount">${field(`${path}.${i}.pct`, x.pct, 'pct', `Porcentaje para ${x.name}`)}<span class="unit">%</span></span>
        </li>`).join('')}
    </ul>`;
}

function liveTotals() {
  const st = state.settings;
  const p = plan(st);
  const r = st.reparto.reduce((a, x) => a + x.pct, 0);
  const g = st.pagas.reparto.reduce((a, x) => a + x.pct, 0);
  const okR = Math.abs(r - 1) < 0.0001, okG = Math.abs(g - 1) < 0.0001;
  return {
    plan: `Ingresos ${money(p.ingresos)}, gastos ${money(p.gastos)}. Te quedan ${money(p.restante)} al mes para repartir.`,
    reparto: okR ? `${ICON_OK} Suma 100 %` : `${ICON_WARN} Suma ${pctFmt.format(r)}: debe sumar 100 %`,
    pagas: okG ? `${ICON_OK} Suma 100 %` : `${ICON_WARN} Suma ${pctFmt.format(g)}: debe sumar 100 %`,
    repartoOk: okR, pagasOk: okG,
  };
}
function updateLive() {
  const t = liveTotals();
  document.querySelectorAll('[data-live]').forEach((el) => {
    const k = el.dataset.live;
    el.innerHTML = t[k];
    if (k === 'reparto' || k === 'pagas') el.classList.toggle('is-bad', !t[k + 'Ok']);
  });
}

function renderAjustes() {
  const st = state.settings;
  const t = liveTotals();
  return `
    <header class="pagehead"><h1>Ajustes</h1></header>
    <p class="muted small intro">Los cambios se guardan al salir de cada casilla.</p>
    <p class="plan-line" data-live="plan">${t.plan}</p>

    <section>
      <div class="section-head"><h2>Ingresos mensuales</h2></div>
      ${editableList('income', st.income, { addLabel: 'Añadir ingreso' })}
    </section>

    <section>
      <div class="section-head"><h2>Gastos fijos</h2></div>
      <p class="muted small">Se descuentan solos cada mes; no hace falta apuntarlos.</p>
      ${editableList('fixed', st.fixed, { addLabel: 'Añadir gasto fijo' })}
    </section>

    <section>
      <div class="section-head"><h2>Sobres de gasto variable</h2></div>
      <p class="muted small">El límite es lo que te permites gastar al mes. Las etiquetas, separadas por comas, sirven para clasificar dentro del sobre (por ejemplo Cena, Fiesta).</p>
      <ul class="panel edit cats">
        ${st.categories.map((c, i) => `
          <li style="--cat:${catVar(c)}">
            <div class="cat-line">
              <span class="swatch" aria-hidden="true"></span>
              ${field(`settings.categories.${i}.emoji`, c.emoji, 'text', 'Emoji')}
              ${field(`settings.categories.${i}.name`, c.name, 'text', 'Nombre del sobre')}
              <span class="amount">${field(`settings.categories.${i}.limit`, c.limit, 'num', `Límite de ${c.name}`)}<span class="unit">€</span></span>
              <button class="iconbtn del" data-action="del-cat" data-i="${i}" aria-label="Eliminar ${esc(c.name)}">${ICON_X}</button>
            </div>
            ${field(`settings.categories.${i}.tags`, c.tags, 'tags', `Etiquetas de ${c.name}`)}
          </li>`).join('')}
      </ul>
      <button class="link add-row" data-action="add-cat">Añadir sobre</button>
    </section>

    <section id="saldos">
      <div class="section-head"><h2>Saldos actuales</h2></div>
      <p class="muted small">Actualízalos cuando cambien, por ejemplo una vez al mes.</p>
      ${editableList('saldos', st.saldos, { withDelete: false })}
    </section>

    <section>
      <div class="section-head"><h2>Reparto de lo que sobra</h2><span class="sum" data-live="reparto">${t.reparto}</span></div>
      ${pctList('settings.reparto', st.reparto)}
    </section>

    <section>
      <div class="section-head"><h2>Pagas extra</h2><span class="sum" data-live="pagas">${t.pagas}</span></div>
      <ul class="panel edit">
        <li><span class="lbl">Importe neto de cada paga</span><span class="amount">${field('settings.pagas.importe', st.pagas.importe, 'num', 'Importe de cada paga')}<span class="unit">€</span></span></li>
        <li><span class="lbl">Pagas al año</span><span class="amount">${field('settings.pagas.numero', st.pagas.numero, 'num', 'Número de pagas')}<span class="unit"></span></span></li>
      </ul>
      ${pctList('settings.pagas.reparto', st.pagas.reparto)}
    </section>

    <section>
      <div class="section-head"><h2>Objetivos y supuestos</h2></div>
      <ul class="panel edit">
        <li><span class="lbl">Meses de gastos en el fondo de emergencia</span><span class="amount">${field('settings.fondoMeses', st.fondoMeses, 'num', 'Meses')}<span class="unit"></span></span></li>
        <li><span class="lbl">Rentabilidad conservadora</span><span class="amount">${field('settings.rentabilidad.conservadora', st.rentabilidad.conservadora, 'pct', 'Rentabilidad conservadora')}<span class="unit">%</span></span></li>
        <li><span class="lbl">Rentabilidad a largo plazo</span><span class="amount">${field('settings.rentabilidad.largoPlazo', st.rentabilidad.largoPlazo, 'pct', 'Rentabilidad a largo plazo')}<span class="unit">%</span></span></li>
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

function setPath(path, value) {
  const parts = path.split('.');
  let o = state;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts[parts.length - 1]] = value;
}

// ---------- Hoja de añadir / editar ----------
let draft = null;

function openSheet(mov, presetCat) {
  draft = mov
    ? { ...mov, amountText: numInput(mov.amount) }
    : { id: null, type: 'gasto', amountText: '', note: '', categoryId: presetCat || lastCategory || state.settings.categories[0]?.id, tag: '', date: todayISO() };
  if (!mov && ym !== todayISO().slice(0, 7)) {
    // Si estás viendo otro mes, propone el último día de ese mes
    draft.date = ym < todayISO().slice(0, 7) ? `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}` : `${ym}-01`;
  }
  renderSheet();
  $sheet.showModal();
  if (!mov) setTimeout(() => $sheet.querySelector('#amount')?.focus(), 60);
}

function renderSheet() {
  const d = draft;
  const isIncome = d.type === 'ingreso';
  const cat = catById(d.categoryId);
  const tags = cat?.tags || [];
  $sheet.innerHTML = `
    <form method="dialog" class="sheet" novalidate>
      <div class="sheet-head">
        <button type="button" class="link" data-action="close">Cancelar</button>
        <h2 id="sheet-title">${d.id ? 'Editar' : isIncome ? 'Nuevo ingreso' : 'Nuevo gasto'}</h2>
        <button type="submit" class="link strong" data-action="save">Guardar</button>
      </div>

      <div class="seg" role="radiogroup" aria-label="Tipo">
        <button type="button" role="radio" aria-checked="${!isIncome}" class="${!isIncome ? 'is-on' : ''}" data-action="type" data-type="gasto">Gasto</button>
        <button type="button" role="radio" aria-checked="${isIncome}" class="${isIncome ? 'is-on' : ''}" data-action="type" data-type="ingreso">Ingreso</button>
      </div>

      <label class="amount-big">
        <span class="sr">Importe</span>
        <span class="sign" aria-hidden="true">${isIncome ? '+' : '−'}</span>
        <input id="amount" name="amount" inputmode="decimal" placeholder="0,00" value="${esc(d.amountText)}" autocomplete="off" required>
        <span class="unit">€</span>
      </label>
      <p class="err" id="amount-err" hidden>Escribe un importe mayor que 0.</p>

      <label class="fld">
        <span>Concepto</span>
        <input id="note" name="note" placeholder="${isIncome ? 'Venta en Wallapop' : 'Me voy a cenar'}" value="${esc(d.note)}" autocomplete="off" maxlength="80">
      </label>

      ${isIncome ? '' : `
      <fieldset class="fld">
        <legend>Sobre</legend>
        <div class="chips-wrap">
          ${state.settings.categories.map((c) => `
            <button type="button" class="chip ${c.id === d.categoryId ? 'is-on' : ''}" style="--cat:${catVar(c)}"
              data-action="pick-cat" data-cat="${esc(c.id)}" aria-pressed="${c.id === d.categoryId}">
              <span aria-hidden="true">${esc(c.emoji)}</span> ${esc(c.name)}</button>`).join('')}
        </div>
      </fieldset>

      <fieldset class="fld">
        <legend>Etiqueta <span class="muted">(opcional)</span></legend>
        <div class="chips-wrap">
          ${tags.map((t) => `<button type="button" class="chip small ${t === d.tag ? 'is-on' : ''}" data-action="pick-tag" data-tag="${esc(t)}" aria-pressed="${t === d.tag}">${esc(t)}</button>`).join('')}
          ${d.tag && !tags.includes(d.tag) ? `<button type="button" class="chip small is-on" data-action="pick-tag" data-tag="${esc(d.tag)}" aria-pressed="true">${esc(d.tag)}</button>` : ''}
        </div>
        <div class="newtag">
          <input id="newtag" placeholder="Nueva etiqueta, p. ej. Cena nocturna" autocomplete="off" maxlength="30">
          <button type="button" class="btn small ghost" data-action="add-tag">Añadir</button>
        </div>
      </fieldset>`}

      <label class="fld">
        <span>Fecha</span>
        <input id="date" name="date" type="date" value="${esc(d.date)}" required>
      </label>

      ${d.id ? '<button type="button" class="btn danger wide" data-action="delete">Eliminar movimiento</button>' : ''}
    </form>`;
}

// Guarda lo escrito antes de volver a pintar la hoja
function syncDraft() {
  const a = $sheet.querySelector('#amount'); if (a) draft.amountText = a.value;
  const n = $sheet.querySelector('#note'); if (n) draft.note = n.value;
  const dt = $sheet.querySelector('#date'); if (dt) draft.date = dt.value;
}

function saveDraft() {
  syncDraft();
  const amount = parseNum(draft.amountText);
  if (!(amount > 0)) {
    const e = $sheet.querySelector('#amount-err'); e.hidden = false;
    $sheet.querySelector('#amount').focus();
    return;
  }
  const mov = {
    id: draft.id || uid(),
    type: draft.type,
    amount: Math.round(amount * 100) / 100,
    note: draft.note.trim(),
    categoryId: draft.type === 'ingreso' ? null : draft.categoryId,
    tag: draft.type === 'ingreso' ? '' : (draft.tag || ''),
    date: draft.date || todayISO(),
    created: draft.created || new Date().toISOString(),
  };
  const i = state.movements.findIndex((m) => m.id === mov.id);
  if (i >= 0) state.movements[i] = mov; else state.movements.push(mov);
  if (mov.type !== 'ingreso') lastCategory = mov.categoryId;
  persist();
  $sheet.close();
  ym = monthKey(mov.date);
  render();
  toast(i >= 0 ? 'Cambios guardados' : mov.type === 'ingreso' ? `Ingreso guardado: ${money(mov.amount)}` : `Gasto guardado: ${money(mov.amount)}`);
}

// ---------- Copias de seguridad ----------
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: name }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportCSV() {
  const rows = [['Fecha', 'Tipo', 'Importe', 'Sobre', 'Etiqueta', 'Concepto']];
  [...state.movements].sort((a, b) => a.date.localeCompare(b.date)).forEach((m) => {
    const c = catById(m.categoryId);
    rows.push([m.date, m.type === 'ingreso' ? 'Ingreso' : 'Gasto', String(m.type === 'ingreso' ? m.amount : -m.amount).replace('.', ','), c?.name || '', m.tag || '', m.note || '']);
  });
  const csv = '﻿' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  download(`movimientos-${todayISO()}.csv`, csv, 'text/csv');
}

// ---------- Eventos ----------
document.addEventListener('click', (e) => {
  const goBtn = e.target.closest('[data-view-go]');
  if (goBtn) {
    go(goBtn.dataset.viewGo);
    if (goBtn.dataset.anchor) document.getElementById(goBtn.dataset.anchor)?.scrollIntoView();
    return;
  }
  const t = e.target.closest('[data-view], [data-action]');
  if (!t) return;
  if (t.dataset.view && t.classList.contains('tab')) return go(t.dataset.view);

  const a = t.dataset.action;
  switch (a) {
    case 'add': openSheet(null, t.dataset.cat); break;
    case 'edit': openSheet(state.movements.find((m) => m.id === t.dataset.id)); break;
    case 'prev-month': ym = addMonths(ym, -1); chartSel = null; render(); break;
    case 'next-month': ym = addMonths(ym, 1); chartSel = null; render(); break;
    case 'filter': filterCat = t.dataset.cat; render(); break;
    case 'chart-sel': chartSel = t.dataset.k; render(); break;

    // Hoja
    case 'close': $sheet.close(); break;
    case 'save': e.preventDefault(); saveDraft(); break;
    case 'type': syncDraft(); draft.type = t.dataset.type; renderSheet(); break;
    case 'pick-cat': syncDraft(); if (draft.categoryId !== t.dataset.cat) { draft.categoryId = t.dataset.cat; draft.tag = ''; } renderSheet(); break;
    case 'pick-tag': syncDraft(); draft.tag = draft.tag === t.dataset.tag ? '' : t.dataset.tag; renderSheet(); break;
    case 'add-tag': {
      syncDraft();
      const v = $sheet.querySelector('#newtag').value.trim();
      if (!v) break;
      const c = catById(draft.categoryId);
      if (c && !c.tags.some((x) => x.toLowerCase() === v.toLowerCase())) { c.tags.push(v); persist(); }
      draft.tag = c?.tags.find((x) => x.toLowerCase() === v.toLowerCase()) || v;
      renderSheet();
      break;
    }
    case 'delete':
      if (confirm('¿Eliminar este movimiento?')) {
        state.movements = state.movements.filter((m) => m.id !== draft.id);
        persist(); $sheet.close(); render(); toast('Movimiento eliminado');
      }
      break;

    // Ajustes
    case 'add-item': {
      const list = state.settings[t.dataset.key];
      list.push({ id: uid(), name: t.dataset.key === 'income' ? 'Nuevo ingreso' : 'Nuevo gasto fijo', amount: 0 });
      persist(); render();
      break;
    }
    case 'del-item': {
      const list = state.settings[t.dataset.key];
      const item = list[Number(t.dataset.i)];
      if (confirm(`¿Eliminar «${item.name}»?`)) { list.splice(Number(t.dataset.i), 1); persist(); render(); }
      break;
    }
    case 'add-cat':
      state.settings.categories.push({ id: uid(), name: 'Nuevo sobre', emoji: '🏷️', limit: 0, tags: [] });
      ensureColors(); persist(); render();
      break;
    case 'del-cat': {
      const c = state.settings.categories[Number(t.dataset.i)];
      const n = state.movements.filter((m) => m.categoryId === c.id).length;
      if (confirm(n ? `«${c.name}» tiene ${n} gastos. Se quedarán sin sobre. ¿Eliminarlo?` : `¿Eliminar «${c.name}»?`)) {
        state.settings.categories.splice(Number(t.dataset.i), 1); persist(); render();
      }
      break;
    }
    case 'export-json': download(`mis-gastos-copia-${todayISO()}.json`, JSON.stringify(state, null, 2), 'application/json'); break;
    case 'export-csv': exportCSV(); break;
    case 'reset':
      if (confirm('Se borrarán todos tus movimientos y ajustes. ¿Seguro? Exporta antes una copia si la quieres conservar.')) {
        state = resetState(); ensureColors(); persist(); render(); toast('Datos restablecidos');
      }
      break;
  }
});

$sheet.addEventListener('submit', (e) => { e.preventDefault(); saveDraft(); });
$sheet.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'newtag') { e.preventDefault(); $sheet.querySelector('[data-action="add-tag"]').click(); }
});
$sheet.addEventListener('input', (e) => {
  if (e.target.id === 'amount') $sheet.querySelector('#amount-err').hidden = true;
});
// Cerrar al tocar fuera de la hoja
$sheet.addEventListener('click', (e) => { if (e.target === $sheet) $sheet.close(); });

$view.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.action === 'import-json') {
    const f = el.files[0]; if (!f) return;
    f.text().then((txt) => {
      try {
        const data = normalize(JSON.parse(txt));
        if (!confirm(`La copia tiene ${data.movements.length} movimientos. Sustituirá tus datos actuales. ¿Continuar?`)) return;
        state = data; ensureColors(); persist(); render(); toast('Copia importada');
      } catch { toast('Ese archivo no es una copia válida'); }
    });
    return;
  }
  if (!el.dataset.path) return;
  const kind = el.dataset.kind;
  let v = el.value;
  if (kind === 'num' || kind === 'pct') {
    const n = parseNum(v);
    if (Number.isNaN(n)) { toast('Escribe solo el número, por ejemplo 250'); el.focus(); return; }
    v = kind === 'pct' ? n / 100 : n;
  } else if (kind === 'tags') {
    v = v.split(',').map((x) => x.trim()).filter(Boolean);
  } else {
    v = v.trim();
  }
  setPath(el.dataset.path, v);
  persist();
  updateLive();
});

// ---------- Arranque ----------
const startHash = location.hash.slice(1);
go(startHash);
if (startHash === 'nuevo') openSheet(null);
requestPersistence();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
