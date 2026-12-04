// Formateo de importes, números, fechas y texto. Sin estado.

const oEuroFormat = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const oEuroRoundedFormat = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const oPercentFormat = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });

export const fnFormatMoney = (nAmount) => oEuroFormat.format(nAmount || 0);
export const fnFormatMoneyRounded = (nAmount) => oEuroRoundedFormat.format(Math.round(nAmount || 0));
export const fnFormatPercent = (nRatio) => oPercentFormat.format(nRatio);

// ---------- Fechas ('YYYY-MM-DD') y meses ('YYYY-MM') ----------

const fnPadTwo = (iNumber) => String(iNumber).padStart(2, '0');

export const fnToISODate = (dDate) => `${dDate.getFullYear()}-${fnPadTwo(dDate.getMonth() + 1)}-${fnPadTwo(dDate.getDate())}`;
export const fnGetTodayISO = () => fnToISODate(new Date());
export const fnGetCurrentMonthKey = () => fnGetTodayISO().slice(0, 7);

// Fecha de un mes, desplazada iMonthOffset meses. iDay = 0 da el último día del mes anterior.
function fnMonthKeyToDate(sMonthKey, iMonthOffset = 0, iDay = 1) {
  const [iYear, iMonth] = sMonthKey.split('-').map(Number);
  return new Date(iYear, iMonth - 1 + iMonthOffset, iDay);
}

export const fnAddMonths = (sMonthKey, iDelta) => fnToISODate(fnMonthKeyToDate(sMonthKey, iDelta)).slice(0, 7);
export const fnGetDaysInMonth = (sMonthKey) => fnMonthKeyToDate(sMonthKey, 1, 0).getDate();

const fnCapitalize = (sText) => sText.charAt(0).toUpperCase() + sText.slice(1);

export function fnFormatMonthLabel(sMonthKey) {
  return fnCapitalize(fnMonthKeyToDate(sMonthKey).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
}
export function fnFormatShortMonth(sMonthKey) {
  return fnCapitalize(fnMonthKeyToDate(sMonthKey).toLocaleDateString('es-ES', { month: 'short' }).replace('.', ''));
}
export function fnFormatDayLabel(sIsoDate) {
  const dYesterday = new Date();
  dYesterday.setDate(dYesterday.getDate() - 1);
  if (sIsoDate === fnGetTodayISO()) return 'Hoy';
  if (sIsoDate === fnToISODate(dYesterday)) return 'Ayer';
  const [iYear, iMonth, iDay] = sIsoDate.split('-').map(Number);
  return fnCapitalize(new Date(iYear, iMonth - 1, iDay).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
}

// ---------- Números escritos por el usuario ----------

// Acepta un número o un texto como "1.234,56", "1234.56" o "250 €". Devuelve NaN si no es válido.
export function fnParseNumber(xValue) {
  if (typeof xValue === 'number') return xValue;
  const sCleanValue = String(xValue ?? '').trim().replace(/\s|€/g, '');
  if (!sCleanValue) return 0;
  const sNormalized = sCleanValue.includes(',') ? sCleanValue.replace(/\./g, '').replace(',', '.') : sCleanValue;
  const nNumber = Number(sNormalized);
  return Number.isFinite(nNumber) ? nNumber : NaN;
}

// Número para mostrar en una casilla: dos decimales como máximo y coma decimal
export const fnFormatNumberInput = (nNumber) => (Math.round((nNumber || 0) * 100) / 100).toString().replace('.', ',');

// ---------- HTML ----------

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const fnEscapeHtml = (sText) => String(sText ?? '').replace(/[&<>"']/g, (sChar) => HTML_ESCAPES[sChar]);
