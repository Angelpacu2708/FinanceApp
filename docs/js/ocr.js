// Reconocimiento de texto (OCR) de una foto con Tesseract.js.
// La librería y el idioma se descargan del CDN la primera vez que se escanea; después quedan en la caché del navegador.
// La foto se procesa en el propio dispositivo: no se envía a ningún servidor.
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';
const OCR_LANGUAGE = 'spa';
const RECOGNIZING_STATUS = 'recognizing text'; // mensaje de Tesseract mientras lee la imagen
const MAX_IMAGE_SIDE_PX = 2000; // las fotos del móvil se reducen: el OCR va más rápido y lee igual de bien

let oWorkerPromise = null;      // el lector se crea una sola vez y se reutiliza
let fnCurrentProgress = null;   // a quién avisar del progreso de la lectura en curso

function fnGetWorker() {
  if (!oWorkerPromise) {
    oWorkerPromise = import(TESSERACT_URL)
      .then((oModule) => oModule.default.createWorker(OCR_LANGUAGE, undefined, { logger: fnReportProgress }))
      .catch((oError) => { oWorkerPromise = null; throw oError; }); // permite reintentar si falló la descarga
  }
  return oWorkerPromise;
}

function fnReportProgress(oMessage) {
  if (fnCurrentProgress && oMessage.status === RECOGNIZING_STATUS) fnCurrentProgress(oMessage.progress);
}

// Reduce la foto a un tamaño manejable (respeta la orientación con la que se hizo)
async function fnPrepareImage(oFile) {
  const oBitmap = await createImageBitmap(oFile);
  const nScale = Math.min(1, MAX_IMAGE_SIDE_PX / Math.max(oBitmap.width, oBitmap.height));
  const elCanvas = document.createElement('canvas');
  elCanvas.width = Math.round(oBitmap.width * nScale);
  elCanvas.height = Math.round(oBitmap.height * nScale);
  elCanvas.getContext('2d').drawImage(oBitmap, 0, 0, elCanvas.width, elCanvas.height);
  oBitmap.close();
  return elCanvas;
}

// Devuelve el texto de la imagen. fnOnProgress recibe un número de 0 a 1 mientras se lee
export async function fnRecognizeText(oFile, fnOnProgress) {
  const [oWorker, elCanvas] = await Promise.all([fnGetWorker(), fnPrepareImage(oFile)]);
  fnCurrentProgress = fnOnProgress;
  try {
    const oResult = await oWorker.recognize(elCanvas);
    return oResult.data.text;
  } finally {
    fnCurrentProgress = null;
  }
}
