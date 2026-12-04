import { DEFAULT_STATE } from './defaults.js';

// Clave en localStorage. No cambiarla: se perderían los datos guardados en los dispositivos.
const STORAGE_KEY = 'finanzas.v1';
const STATE_VERSION = 1;
const NO_TAG_LABEL = 'Sin etiqueta';

// Valores del campo "type" de un movimiento (se guardan así en las copias: no cambiarlos)
export const MOVEMENT_TYPE = { EXPENSE: 'gasto', INCOME: 'ingreso' };

const fnDeepClone = (oValue) => JSON.parse(JSON.stringify(oValue));

export function fnLoadState() {
  try {
    const sStoredState = localStorage.getItem(STORAGE_KEY);
    if (!sStoredState) return fnDeepClone(DEFAULT_STATE);
    return fnNormalizeState(JSON.parse(sStoredState));
  } catch {
    return fnDeepClone(DEFAULT_STATE);
  }
}

export function fnSaveState(oState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(oState));
}

export function fnResetState() {
  localStorage.removeItem(STORAGE_KEY);
  return fnDeepClone(DEFAULT_STATE);
}

// Rellena campos que falten (copias antiguas o importadas)
export function fnNormalizeState(oState) {
  const oDefaults = fnDeepClone(DEFAULT_STATE);
  if (!oState || typeof oState !== 'object') return oDefaults;
  const oSettings = { ...oDefaults.settings, ...(oState.settings || {}) };
  oSettings.pagas = { ...oDefaults.settings.pagas, ...(oSettings.pagas || {}) };
  oSettings.rentabilidad = { ...oDefaults.settings.rentabilidad, ...(oSettings.rentabilidad || {}) };
  oSettings.categories = (oSettings.categories || []).map((oCategory) => ({ tags: [], limit: 0, emoji: '•', ...oCategory }));
  const aMovements = Array.isArray(oState.movements) ? oState.movements : [];
  return { version: STATE_VERSION, settings: oSettings, movements: aMovements };
}

// Pide al navegador que no borre los datos si falta espacio
export async function fnRequestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (!(await navigator.storage.persisted())) await navigator.storage.persist();
    }
  } catch { /* no disponible */ }
}

export const fnCreateId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- Cálculos (equivalentes a las fórmulas del Excel) ----------

const fnSum = (aItems, fnGetValue = (nValue) => nValue) =>
  aItems.reduce((nTotal, oItem) => nTotal + (Number(fnGetValue(oItem)) || 0), 0);

export const fnGetMonthKey = (sDate) => sDate.slice(0, 7); // 'YYYY-MM'

// Presupuesto mensual a partir de los ajustes
export function fnCalculatePlan(oSettings) {
  const nIncome = fnSum(oSettings.income, (oIncome) => oIncome.amount);
  const nFixed = fnSum(oSettings.fixed, (oFixedExpense) => oFixedExpense.amount);
  const nVariable = fnSum(oSettings.categories, (oCategory) => oCategory.limit);
  const nRemaining = nIncome - nFixed - nVariable;
  const nDistributable = Math.max(nRemaining, 0);
  const aAllocations = oSettings.reparto.map((oShare) => ({ ...oShare, amount: nDistributable * oShare.pct }));
  const nBonusTotal = oSettings.pagas.importe * oSettings.pagas.numero;
  const aBonusAllocations = oSettings.pagas.reparto.map((oShare) => ({ ...oShare, amount: nBonusTotal * oShare.pct }));
  return {
    income: nIncome,
    fixed: nFixed,
    variable: nVariable,
    expenses: nFixed + nVariable,
    remaining: nRemaining,
    allocations: aAllocations,
    bonusTotal: nBonusTotal,
    bonusAllocations: aBonusAllocations,
  };
}

// Resumen de un mes: gasto por sobre, lo que queda, excesos y ahorro previsto
export function fnCalculateMonthSummary(oState, sMonthKey) {
  const oSettings = oState.settings;
  const oPlan = fnCalculatePlan(oSettings);
  const aMovements = oState.movements.filter((oMovement) => fnGetMonthKey(oMovement.date) === sMonthKey);
  const aExpenses = aMovements.filter((oMovement) => oMovement.type !== MOVEMENT_TYPE.INCOME);
  const aIncomes = aMovements.filter((oMovement) => oMovement.type === MOVEMENT_TYPE.INCOME);
  const fnGetAmount = (oMovement) => oMovement.amount;
  const nExtraIncome = fnSum(aIncomes, fnGetAmount);
  const nSpent = fnSum(aExpenses, fnGetAmount);

  const oKnownCategoryIds = new Set(oSettings.categories.map((oCategory) => oCategory.id));
  const aCategories = oSettings.categories.map((oCategory) => {
    const aCategoryExpenses = aExpenses.filter((oMovement) => oMovement.categoryId === oCategory.id);
    const nCategorySpent = fnSum(aCategoryExpenses, fnGetAmount);
    const oSpentByTag = {};
    aCategoryExpenses.forEach((oMovement) => {
      const sTag = oMovement.tag || NO_TAG_LABEL;
      oSpentByTag[sTag] = (oSpentByTag[sTag] || 0) + oMovement.amount;
    });
    return { ...oCategory, spent: nCategorySpent, left: oCategory.limit - nCategorySpent, count: aCategoryExpenses.length, byTag: oSpentByTag };
  });
  // Gastos de categorías que ya no existen
  const nOrphanSpent = fnSum(aExpenses.filter((oMovement) => !oKnownCategoryIds.has(oMovement.categoryId)), fnGetAmount);

  const nAvailable = fnSum(aCategories, (oCategory) => Math.max(oCategory.left, 0));
  const nOverspent = fnSum(aCategories, (oCategory) => Math.max(-oCategory.left, 0)) + nOrphanSpent;
  const nIncome = oPlan.income + nExtraIncome;
  // Ahorro si gastas justo lo presupuestado en lo que te queda de mes
  const nBudgetedOrSpent = fnSum(aCategories, (oCategory) => Math.max(oCategory.spent, oCategory.limit));
  const nProjectedSavings = nIncome - oPlan.fixed - nBudgetedOrSpent - nOrphanSpent;

  return {
    monthKey: sMonthKey,
    plan: oPlan,
    movements: aMovements,
    spent: nSpent,
    extraIncome: nExtraIncome,
    income: nIncome,
    categories: aCategories,
    available: nAvailable,
    overspent: nOverspent,
    projectedSavings: nProjectedSavings,
  };
}

// Valor futuro como la función FV de Excel (aportación al final de cada mes)
export function fnFutureValue(nYearlyRate, iYears, nMonthlyContribution, nInitialAmount) {
  const nMonthlyRate = nYearlyRate / 12;
  const iMonths = iYears * 12;
  if (nMonthlyRate === 0) return nInitialAmount + nMonthlyContribution * iMonths;
  const nGrowth = Math.pow(1 + nMonthlyRate, iMonths);
  return nInitialAmount * nGrowth + nMonthlyContribution * (nGrowth - 1) / nMonthlyRate;
}
