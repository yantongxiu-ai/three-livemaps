// The input labels are fictional. Every prediction is produced by the OCR worker.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createWorker, PSM } = require('tesseract.js');
const { align } = require('../learning-math.js');

const assets = path.join(__dirname, '../assets/evidence');
const labels = Object.entries({ A: 'Q105', B: 'Q1O5', C: 'P028', D: 'B703', E: 'O239', F: 'I602' });
const conditions = ['clear', 'contrast', 'blur', 'small'];
const normalize = text => text.normalize('NFC').replace(/\s/gu, '');
const sha256 = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function run() {
  const langPath = process.env.OCR_LANG_PATH;
  if (!langPath) throw new Error('Set OCR_LANG_PATH to the directory containing eng and chi_sim traineddata.gz.');
  const worker = await createWorker('chi_sim+eng', 1, { langPath, cacheMethod: 'none' });
  const samples = [];
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
    for (const [label, expectedField] of labels) {
      for (const condition of conditions) {
        const image = `ocr/${label}-${condition}.png`;
        const file = path.join(assets, image);
        const reference = '样品代号 ' + expectedField;
        const { data } = await worker.recognize(file);
        const prediction = data.text.trim();
        const { S, D, I, N } = align(normalize(reference), normalize(prediction));
        const extractedField = normalize(prediction).match(/[A-Za-z0-9]+$/u)?.[0] ?? '';
        samples.push({ label, condition, image, sha256: sha256(file), reference, prediction,
          expectedField, extractedField, fieldStatus: extractedField === expectedField ? 'match' : extractedField ? 'wrong' : 'missing',
          confidence: Number(data.confidence.toFixed(2)), S, D, I, N });
      }
    }
  } finally {
    await worker.terminate();
  }
  const result = {
    engine: 'Tesseract.js ' + require('tesseract.js/package.json').version,
    languages: Object.fromEntries(['chi_sim', 'eng'].map(lang => [lang, sha256(path.join(langPath, lang + '.traineddata.gz'))])),
    pageSegmentation: 'SINGLE_LINE',
    samples
  };
  console.log(JSON.stringify(result, null, 2));
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
