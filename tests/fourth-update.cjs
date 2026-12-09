const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { align } = require('../learning-math.js');

const root = path.join(__dirname, '..');
const input = file => fs.readFileSync(path.join(root, file));
const json = file => JSON.parse(input(file));
const context = { window: {} };
for (const file of ['data.js', 'assets/evidence/results.js']) vm.runInNewContext(input(file).toString(), context);
const data = context.window.MAP_DATA;
const results = context.window.RECOGNITION_EVIDENCE;
assert.equal(data.updates[0].version, 'v0.10');
assert.match(data.updates[0].feedbackRef, /G40.*G41.*G42.*G43.*G99/);
assert.equal(data.evidence.findings.length, 3);
assert.equal(data.evidence.turns.length, 2);
const entries = Object.values(data.maps).flatMap(map => map.entries);
const byId = new Map(entries.map(node => [node.id, node]));
const links = (from, to) => byId.get(from).detail.related.some(rel => rel.id === to && rel.kind);
for (const [left, right] of [
  ['c-topic-product','d-task'], ['c-topic-vision','d-ocr'], ['c-topic-vision','d-recognition'],
  ['c-field-summary','d-ocr-run'], ['c-field-summary','d-pill-run'], ['d-ocr','d-course']
]) {
  assert(links(left,right), left + ' misses ' + right);
  assert(links(right,left), right + ' misses ' + left);
}
assert(links('e-pytorch','e-sklearn'));
assert.equal(byId.get('e-paddleocr').detail.related.find(rel => rel.id==='e-opencv').kind,'可选依赖');
assert(entries.every(node => node.detail.related.every(rel => rel.kind)));
assert.equal(byId.get('d-intro').detail.scope, data.scope);
for (const key of ['ocr', 'pill']) {
  assert.deepEqual(JSON.parse(JSON.stringify(results[key])), json('assets/evidence/' + key + '-results.json'));
}

const norm = text => text.normalize('NFC').replace(/\s/gu,'');
const ocr = results.ocr.samples;
assert.equal(ocr.length, 24);
for (const row of ocr) {
  assert.equal(createHash('sha256').update(input('assets/evidence/' + row.image)).digest('hex'), row.sha256);
  const { S, D, I, N } = align(norm(row.reference), norm(row.prediction));
  assert.deepEqual([row.S, row.D, row.I, row.N], [S, D, I, N]);
  const field = norm(row.prediction).match(/[A-Za-z0-9]+$/u)?.[0] ?? '';
  assert.equal(field, row.extractedField);
  assert.equal(row.fieldStatus, field === row.expectedField ? 'match' : field ? 'wrong' : 'missing');
}
for (const [condition, match, wrong, missing] of [['clear',3,3,0],['contrast',3,3,0],['blur',0,0,6],['small',2,4,0]]) {
  const count = status => ocr.filter(row => row.condition === condition && row.fieldStatus === status).length;
  assert.deepEqual([count('match'), count('wrong'), count('missing')], [match,wrong,missing]);
}

const pill = results.pill;
assert.equal(pill.references.length, 6);
const gallery = new Set(pill.references.map(row => row.label));
const known = pill.samples.filter(row => row.inGallery);
const unknown = pill.samples.filter(row => !row.inGallery);
assert.equal(known.length, 24);
assert.equal(unknown.length, 4);
assert.equal(new Set([...pill.references,...pill.samples].map(row => row.sha256)).size,34);
for (const [mode, topOne] of [['rgb',15],['gray',14]]) {
  assert.equal(known.filter(row => row.predictions[mode][0].label === row.label).length, topOne);
  assert.equal(known.filter(row => row.predictions[mode].some(item => item.label === row.label)).length, 24);
  assert(unknown.every(row => !gallery.has(row.label) && gallery.has(row.predictions[mode][0].label)));
}
console.log(JSON.stringify({ok:true,nodes:entries.length,ocr:ocr.length,pillKnown:known.length,pillUnknown:unknown.length}));
