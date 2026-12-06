// Interpreta el texto de un ticket leído por el OCR: importe total, fecha y comercio.
// Funciones puras: no tocan el DOM, la red ni el almacenamiento.
import { MOVEMENT_TYPE } from './store.js';

// Importes con dos decimales: "12,50", "12.50", "1.234,56" y el espacio que a veces mete el OCR ("12, 50")
const AMOUNT_PATTERN = /(\d{1,3}(?:\.\d{3})+|\d{1,6})\s?[,.]\s?(\d{2})(?!\d)/g;
const DATE_PATTERN = /\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})\b/g;
// Línea del total. "T0TAL" cubre el cero que el OCR lee a veces en lugar de la O
const TOTAL_PATTERN = /T[O0]TAL|IMPORTE|A PAGAR/;
// Líneas que parecen un total pero no lo son: subtotales, impuestos, dinero entregado, cambio...
// "TOTAL IVA" se descarta, pero "TOTAL (IVA INCLUIDO)" no
const NOT_TOTAL_PATTERN = /SUBTOTAL|BASE|\bIVA\b(?!\W*INC)|CUOTA|ARTICULOS|UNIDADES|AHORRO|DESCUENTO|ENTREGAD|EFECTIVO|CAMBIO|DEVOLUCION|PUNTOS/;
const MERCHANT_SEARCH_LINES = 5;   // el nombre del comercio suele estar arriba del todo
const MIN_MERCHANT_LETTERS = 3;
const MIN_MERCHANT_LETTER_RATIO = 0.6; // descarta líneas que son sobre todo números (NIF, teléfono...)
const MAX_MERCHANT_LENGTH = 40;
const MAX_RECEIPT_AMOUNT = 100000;
const FIRST_YEAR_OF_CENTURY = 2000;

// Devuelve { amount, date, merchant }; cada dato es null si no se ha encontrado
export function fnParseReceipt(sText, sTodayISO) {
  const aLines = String(sText || '').split('\n').map((sLine) => sLine.trim()).filter(Boolean);
  const aUpperLines = aLines.map(fnNormalizeLine);
  return {
    amount: fnFindTotalAmount(aUpperLines),
    date: fnFindDate(aUpperLines, sTodayISO),
    merchant: fnFindMerchant(aLines),
  };
}

// Mayúsculas y sin tildes, para comparar con las palabras clave
const fnNormalizeLine = (sLine) => sLine.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function fnFindAmounts(sLine) {
  return [...sLine.matchAll(AMOUNT_PATTERN)]
    .map((aMatch) => Number(`${aMatch[1].replace(/\./g, '')}.${aMatch[2]}`))
    .filter((nAmount) => nAmount > 0 && nAmount < MAX_RECEIPT_AMOUNT);
}

// El mayor importe de las líneas de total; si no hay ninguna, el mayor del ticket
function fnFindTotalAmount(aUpperLines) {
  const aTotalAmounts = [];
  const aOtherAmounts = [];
  aUpperLines.forEach((sLine, i) => {
    if (NOT_TOTAL_PATTERN.test(sLine)) return;
    const aLineAmounts = fnFindAmounts(sLine);
    if (!TOTAL_PATTERN.test(sLine)) { aOtherAmounts.push(...aLineAmounts); return; }
    // A veces el importe del total sale en la línea siguiente
    const sNextLine = aUpperLines[i + 1] || '';
    if (aLineAmounts.length) aTotalAmounts.push(...aLineAmounts);
    else if (!NOT_TOTAL_PATTERN.test(sNextLine)) aTotalAmounts.push(...fnFindAmounts(sNextLine));
  });
  const aCandidates = aTotalAmounts.length ? aTotalAmounts : aOtherAmounts;
  return aCandidates.length ? Math.max(...aCandidates) : null;
}

// Primera fecha válida que no sea futura, en formato YYYY-MM-DD
function fnFindDate(aUpperLines, sTodayISO) {
  for (const sLine of aUpperLines) {
    for (const aMatch of sLine.matchAll(DATE_PATTERN)) {
      const sDate = fnBuildISODate(Number(aMatch[1]), Number(aMatch[2]), Number(aMatch[3]));
      if (sDate && sDate <= sTodayISO) return sDate;
    }
  }
  return null;
}

function fnBuildISODate(iDay, iMonth, iYear) {
  const iFullYear = iYear < 100 ? FIRST_YEAR_OF_CENTURY + iYear : iYear;
  const dDate = new Date(iFullYear, iMonth - 1, iDay);
  // Descarta fechas imposibles como el 31/02 (Date las pasa al mes siguiente)
  if (dDate.getFullYear() !== iFullYear || dDate.getMonth() !== iMonth - 1 || dDate.getDate() !== iDay) return null;
  return `${iFullYear}-${String(iMonth).padStart(2, '0')}-${String(iDay).padStart(2, '0')}`;
}

function fnFindMerchant(aLines) {
  const sMerchant = aLines.slice(0, MERCHANT_SEARCH_LINES).find((sLine) => {
    const iLetterCount = (sLine.match(/\p{L}/gu) || []).length;
    return iLetterCount >= MIN_MERCHANT_LETTERS && iLetterCount / sLine.length >= MIN_MERCHANT_LETTER_RATIO;
  });
  return sMerchant ? sMerchant.replace(/\s+/g, ' ').slice(0, MAX_MERCHANT_LENGTH).trim() : null;
}

// Último gasto con el mismo concepto, para proponer su sobre y su etiqueta
export function fnFindLastExpenseByNote(aMovements, sNote) {
  const sNoteKey = fnNormalizeLine(String(sNote || '').trim());
  if (!sNoteKey) return null;
  return aMovements
    .filter((oMovement) => oMovement.type === MOVEMENT_TYPE.EXPENSE && fnNormalizeLine(String(oMovement.note || '').trim()) === sNoteKey)
    .reduce((oNewest, oMovement) => (!oNewest || oMovement.date > oNewest.date ? oMovement : oNewest), null);
}
