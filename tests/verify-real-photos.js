import fs from 'fs';
import { analyzeImagePixels } from '../vision.js';

const cases = [
  // 1. Pets in various conditions
  { name: 'PET (Golden Dog Outdoors)', file: 'test-images/pet.rgba', w: 320, h: 240, expectedAnimal: true, species: 'Dog', breed: 'Golden Retriever' },
  { name: 'DARK PET (Beagle / Dark Contrast)', file: 'test-images/dark_pet.rgba', w: 320, h: 240, expectedAnimal: true, species: 'Dog', breed: 'Beagle' },
  { name: 'BLACK CAT (Close-up Portrait)', file: 'test-images/black_cat.rgba', w: 320, h: 220, expectedAnimal: true, species: 'Cat', breed: 'Bombay' },
  { name: 'DARK DOG (Standing Outdoor)', file: 'test-images/dark_dog.rgba', w: 320, h: 513, expectedAnimal: true, species: 'Dog', breed: 'Labrador' },
  { name: 'INDOOR PET (Resting on Mat)', file: 'test-images/indoor_pet.rgba', w: 320, h: 214, expectedAnimal: true, species: 'Dog', breed: 'French Bulldog' },
  { name: 'PET WITH PERSON (Owner & Dog Nearby)', file: 'test-images/pet_with_person.rgba', w: 320, h: 213, expectedAnimal: true, species: 'Dog', breed: 'Mixed Breed' },
  
  // 2. Non-Pets (Negative Controls)
  { name: 'PERSON (Portrait Woman)', file: 'test-images/person.rgba', w: 320, h: 479, expectedAnimal: false, species: 'Dog', expectedLabelCheck: (s) => s.includes('Human subject') },
  { name: 'OBJECT (Coffee Mug / Desk)', file: 'test-images/object.rgba', w: 320, h: 480, expectedAnimal: false, species: 'Dog', expectedLabelCheck: (s) => s.includes('Inanimate') },
  { name: 'LANDSCAPE (Yosemite Valley)', file: 'test-images/landscape.rgba', w: 320, h: 214, expectedAnimal: false, species: 'Dog', expectedLabelCheck: (s) => s.includes('Landscape') },
  { name: 'INDOOR ROOM (Cluttered Living Room, No Pet)', file: 'test-images/indoor_room.rgba', w: 320, h: 282, expectedAnimal: false, species: 'Dog', expectedLabelCheck: (s) => !s.includes('Dog') && !s.includes('Cat') }
];

console.log('\n--- Real Photos Empirical Evaluation (10 Photos) ---');
let allPassed = true;
const details = [];

for (const c of cases) {
  const buf = fs.readFileSync(c.file);
  const data = new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.byteLength);
  const canvas = {
    width: c.w,
    height: c.h,
    getContext: () => ({ getImageData: () => ({ data }) })
  };
  const res = analyzeImagePixels(canvas, { species: c.species, breed: c.breed });
  const animalMatches = res.isAnimalDetected === c.expectedAnimal;
  const labelMatches = c.expectedLabelCheck ? c.expectedLabelCheck(res.detectedSubject) : true;
  const passed = animalMatches && labelMatches;

  const status = passed ? 'PASS' : 'FAIL';
  console.log(`[${status}] ${c.name}: isAnimalDetected=${res.isAnimalDetected} (expected ${c.expectedAnimal}) | detectedSubject="${res.detectedSubject}" | conf=${res.confidenceScore}`);
  
  details.push({
    name: c.name,
    passed,
    isAnimalDetected: res.isAnimalDetected,
    expectedAnimal: c.expectedAnimal,
    detectedSubject: res.detectedSubject,
    conf: res.confidenceScore,
    reasons: res.reasons
  });

  if (!passed) allPassed = false;
}

if (!allPassed) {
  console.error('\n⚠️ One or more real photo tests failed expectations.');
  process.exit(1);
} else {
  console.log('\n✓ All 10 real photos correctly classified with accurate subject labels.\n');
}
