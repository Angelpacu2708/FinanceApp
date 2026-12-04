import { DEFAULT_STATE } from './defaults.js';

const KEY = 'finanzas.v1';
const clone = (o) => JSON.parse(JSON.stringify(o));

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return clone(DEFAULT_STATE);
    const s = JSON.parse(raw);
    return normalize(s);
  } catch {
    return clone(DEFAULT_STATE);
  }
}

export function saveState(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function resetState() {
  localStorage.removeItem(KEY);
  return clone(DEFAULT_STATE);
}

// Rellena campos que falten (copias antiguas o importadas)
export function normalize(s) {
  const d = clone(DEFAULT_STATE);
  if (!s || typeof s !== 'object') return d;
  const settings = { ...d.settings, ...(s.settings || {}) };
  settings.pagas = { ...d.settings.pagas, ...(settings.pagas || {}) };
  settings.rentabilidad = { ...d.settings.rentabilidad, ...(settings.rentabilidad || {}) };
  settings.categories = (settings.categories || []).map((c) => ({ tags: [], limit: 0, emoji: '•', ...c }));
  const movements = Array.isArray(s.movements) ? s.movements : [];
  return { version: 1, settings, movements };
}

// Pide al navegador que no borre los datos si falta espacio
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (!(await navigator.storage.persisted())) await navigator.storage.persist();
    }
  } catch { /* no disponible */ }
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- Cálculos (equivalentes a las fórmulas del Excel) ----------

const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

export const monthKey = (date) => date.slice(0, 7); // 'YYYY-MM'

export function plan(settings) {
  const ingresos = sum(settings.income, (i) => i.amount);
  const fijos = sum(settings.fixed, (f) => f.amount);
  const variables = sum(settings.categories, (c) => c.limit);
  const restante = ingresos - fijos - variables;
  const restanteRepartible = Math.max(restante, 0);
  const reparto = settings.reparto.map((r) => ({ ...r, euros: restanteRepartible * r.pct }));
  const totalPagas = settings.pagas.importe * settings.pagas.numero;
  const pagas = settings.pagas.reparto.map((r) => ({ ...r, euros: totalPagas * r.pct }));
  return { ingresos, fijos, variables, gastos: fijos + variables, restante, reparto, totalPagas, pagas };
}

export function monthSummary(state, ym) {
  const { settings } = state;
  const p = plan(settings);
  const movs = state.movements.filter((m) => monthKey(m.date) === ym);
  const gastos = movs.filter((m) => m.type !== 'ingreso');
  const ingresosExtra = sum(movs.filter((m) => m.type === 'ingreso'), (m) => m.amount);
  const gastado = sum(gastos, (m) => m.amount);

  const known = new Set(settings.categories.map((c) => c.id));
  const cats = settings.categories.map((c) => {
    const list = gastos.filter((m) => m.categoryId === c.id);
    const spent = sum(list, (m) => m.amount);
    const byTag = {};
    list.forEach((m) => { const t = m.tag || 'Sin etiqueta'; byTag[t] = (byTag[t] || 0) + m.amount; });
    return { ...c, spent, left: c.limit - spent, count: list.length, byTag };
  });
  // Gastos de categorías que ya no existen
  const orphan = sum(gastos.filter((m) => !known.has(m.categoryId)), (m) => m.amount);

  const disponible = sum(cats, (c) => Math.max(c.left, 0));
  const exceso = sum(cats, (c) => Math.max(-c.left, 0)) + orphan;
  const ingresos = p.ingresos + ingresosExtra;
  // Ahorro si gastas justo lo presupuestado en lo que te queda de mes
  const ahorroPrevisto = ingresos - p.fijos - sum(cats, (c) => Math.max(c.spent, c.limit)) - orphan;

  return { ym, plan: p, movs, gastado, ingresosExtra, ingresos, cats, disponible, exceso, ahorroPrevisto };
}

// Valor futuro como la función FV de Excel (aportación al final de cada mes)
export function fv(rateYear, years, monthly, initial) {
  const r = rateYear / 12, n = years * 12;
  if (r === 0) return initial + monthly * n;
  const g = Math.pow(1 + r, n);
  return initial * g + monthly * (g - 1) / r;
}
