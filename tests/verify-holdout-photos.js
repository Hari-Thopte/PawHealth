import fs from 'fs';
import { analyzeImagePixels } from '../vision.js';

const holdout = [
  { name: 'HOLDOUT 1: Corgi Dog (Portrait 320x480)', file: 'test-images/holdout_corgi.rgba', w: 320, h: 480, expected: true, species: 'Dog', breed: 'Pembroke Welsh Corgi' },
  { name: 'HOLDOUT 2: Tabby Cat Indoors (Square 320x320)', file: 'test-images/holdout_tabby_cat.rgba', w: 320, h: 320, expected: true, species: 'Cat', breed: 'Mixed Cat' },
  { name: 'HOLDOUT 3: Man Portrait (320x480)', file: 'test-images/holdout_man.rgba', w: 320, h: 480, expected: false, species: 'Dog', breed: 'Mixed Dog' },
  { name: 'HOLDOUT 4: Bicycle Object (320x213)', file: 'test-images/holdout_bicycle.rgba', w: 320, h: 213, expected: false, species: 'Dog', breed: 'Mixed Dog' }
];

console.log('\n--- Unseen Holdout Photos Evaluation (No Tuning) ---');
let passedCount = 0;
for (const h of holdout) {
  const buf = fs.readFileSync(h.file);
  const data = new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.byteLength);
  const canvas = { width: h.w, height: h.h, getContext: () => ({ getImageData: () => ({ data }) }) };
  const res = analyzeImagePixels(canvas, { species: h.species, breed: h.breed });
  const ok = res.isAnimalDetected === h.expected;
  if (ok) passedCount++;
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${h.name} => isAnimalDetected=${res.isAnimalDetected} (expected ${h.expected}) | subject="${res.detectedSubject}" | conf=${res.confidenceScore}`);
}
console.log(`Holdout score: ${passedCount}/${holdout.length}\n`);
