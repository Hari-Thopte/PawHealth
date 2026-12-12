// Automated Test Suite for PawHealth: Conflict Resolution, Recovery, Timeline, AES-GCM Encryption & Cloud Sync
import assert from 'node:assert';

// Polyfill in-memory localStorage and sessionStorage for node test environment
class MockStorage {
  constructor() {
    this.store = new Map();
  }
  getItem(key) {
    return this.store.has(key) ? this.store.get(key) : null;
  }
  setItem(key, value) {
    this.store.set(key, String(value));
  }
  removeItem(key) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

if (!globalThis.localStorage) {
  globalThis.localStorage = new MockStorage();
}
if (!globalThis.sessionStorage) {
  globalThis.sessionStorage = new MockStorage();
}

// Import storage module
const {
  loadPets,
  savePets,
  loadSymptoms,
  loadVetVisits,
  loadAppointments,
  loadWeightLogs,
  loadReminders,
  createRecoverySnapshot,
  getRecoverySnapshotInfo,
  restoreRecoverySnapshot,
  mergeDataWithConflictResolution,
  getPetTimeline,
  getLocalDateString,
  escapeHTML,
  escapeICSText,
  foldICSLine,
  generateAppointmentICS,
  generateVaccineICS,
  getDueAlerts,
  addVaccination,
  addAppointment,
  exportAllDataAsJSON,
  generateEncryptedVetPayload,
  decryptVetPayload,
  loadSharedTokens,
  revokeSharedToken,
  isTokenRevoked,
  syncPushToRemoteCloud,
  syncPullFromRemoteCloud,
  scrubApiKeyFromLocalStorage,
  loadSettings,
  saveSettings
} = await import('../storage.js');
const { analyzeImagePixels } = await import('../vision.js');
const { getBreedData } = await import('../breeds.js');
const { buildVetPDFBytes } = await import('../pdf.js');

let testsPassed = 0;
let testsFailed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    testsPassed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    testsFailed++;
  }
}

console.log('\n🐾 PawHealth Test Suite: Conflict Resolution, Recovery, Timeline & AES-GCM Security');

// Test 1: Automatic Recovery Snapshot
await runTest('Should capture and restore an automatic recovery snapshot', () => {
  localStorage.clear();
  const initialPets = loadPets();
  assert.ok(initialPets.milo, 'Milo should exist initially');

  const snapRes = createRecoverySnapshot('Test Snapshot');
  assert.strictEqual(snapRes.success, true, 'Snapshot should succeed');

  const info = getRecoverySnapshotInfo();
  assert.strictEqual(info.exists, true, 'Snapshot info should exist');
  assert.strictEqual(info.petCount >= 2, true, 'Snapshot should capture pet count');

  // Mutate data
  savePets({
    milo: { id: 'milo', name: 'Mutated Milo', species: 'Dog' }
  });
  assert.strictEqual(loadPets().milo.name, 'Mutated Milo');

  // Restore snapshot
  const restoreRes = restoreRecoverySnapshot();
  assert.strictEqual(restoreRes.success, true);
  assert.strictEqual(loadPets().milo.name, 'Milo', 'Milo name should be restored');
});

// Test 2: Smart Merge - Union & Deduplication
await runTest('Smart Merge should combine unique records and deduplicate identical ones', () => {
  localStorage.clear();
  loadPets(); // init defaults

  const initialSymCount = loadSymptoms().length;
  const initialWeightCount = loadWeightLogs().length;

  const incomingPayload = JSON.stringify({
    version: '2.2',
    pets: {
      milo: {
        id: 'milo',
        name: 'Milo',
        species: 'Dog',
        lastAnalysisDate: '2026-11-20T12:00:00Z',
        risk: 22,
        pain: 30,
        activity: 80
      },
      rocky: {
        id: 'rocky',
        name: 'Rocky',
        species: 'Dog',
        breed: 'boxer',
        age: 2,
        weight: 28.0
      }
    },
    symptoms: [
      {
        id: 'sym-new-1',
        petId: 'milo',
        date: '2026-11-25T10:00',
        type: 'Digestive',
        severity: 'Mild',
        notes: 'Ate grass in yard'
      }
    ],
    weightLogs: [
      {
        id: 'w-new-1',
        petId: 'rocky',
        date: '2026-11-26',
        weight: 28.2,
        conditionScore: '5/9 (Ideal)'
      }
    ]
  });

  const res = mergeDataWithConflictResolution(incomingPayload, 'smart-merge');
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.snapshotTaken, true);

  const updatedPets = loadPets();
  assert.ok(updatedPets.rocky, 'Rocky should have been added');
  assert.strictEqual(updatedPets.rocky.name, 'Rocky');

  const updatedSyms = loadSymptoms();
  assert.strictEqual(updatedSyms.length, initialSymCount + 1, 'New symptom should be appended');

  const updatedWeights = loadWeightLogs();
  assert.strictEqual(updatedWeights.length, initialWeightCount + 1, 'New weight log should be appended');
});

// Test 3: Conflict Resolution by Newer Timestamp
await runTest('Smart Merge should resolve pet biometrics conflicts using newest timestamp', () => {
  localStorage.clear();
  savePets({
    milo: {
      id: 'milo',
      name: 'Milo',
      lastAnalysisDate: '2026-11-10T10:00:00Z',
      pain: 50,
      notes: 'Local important notes'
    }
  });

  const incomingOlder = JSON.stringify({
    pets: {
      milo: {
        id: 'milo',
        name: 'Milo Older',
        lastAnalysisDate: '2026-11-05T10:00:00Z',
        pain: 10
      }
    }
  });

  const olderRes = mergeDataWithConflictResolution(incomingOlder, 'smart-merge');
  assert.strictEqual(olderRes.success, true);
  assert.strictEqual(loadPets().milo.pain, 50, 'Local newer pain score (50) should be retained');

  const incomingNewer = JSON.stringify({
    pets: {
      milo: {
        id: 'milo',
        name: 'Milo Newer',
        lastAnalysisDate: '2026-11-25T10:00:00Z',
        pain: 15
      }
    }
  });

  const newerRes = mergeDataWithConflictResolution(incomingNewer, 'smart-merge');
  assert.strictEqual(newerRes.success, true);
  assert.strictEqual(loadPets().milo.pain, 15, 'Incoming newer pain score (15) should win');
});

// Test 4: Corrupted JSON Handling
await runTest('Should gracefully fail and protect data when corrupted JSON is imported', () => {
  localStorage.clear();
  loadPets();
  const res = mergeDataWithConflictResolution('NOT VALID JSON {{{');
  assert.strictEqual(res.success, false);
  assert.ok(res.error, 'Should return error message');
  assert.ok(loadPets().milo, 'Existing data should remain untouched');
});

// Test 5: Pet Health Timeline Aggregator
await runTest('getPetTimeline should aggregate events across vaccines, deworming, meds, visits, and weight in reverse chronological order', () => {
  localStorage.clear();
  loadPets();

  const timeline = getPetTimeline('milo');
  assert.ok(Array.isArray(timeline), 'Timeline should be an array');
  assert.ok(timeline.length >= 3, 'Timeline should have multiple aggregated events');

  for (let i = 1; i < timeline.length; i++) {
    assert.ok(
      timeline[i].sortDate <= timeline[i - 1].sortDate,
      `Timeline event at index ${i} (${timeline[i].date}) should be older or equal to index ${i - 1} (${timeline[i - 1].date})`
    );
  }

  const categories = new Set(timeline.map((ev) => ev.category));
  assert.ok(categories.has('vaccine'), 'Should contain vaccine events');
  assert.ok(categories.has('medication') || categories.has('deworming'), 'Should contain medication or deworming events');
});

// Test 6: Zero-Knowledge AES-GCM-256 Veterinary Link Encryption & Decryption
await runTest('generateEncryptedVetPayload and decryptVetPayload should encrypt with AES-GCM-256 and decrypt cleanly', async () => {
  localStorage.clear();
  loadPets();

  const enc = await generateEncryptedVetPayload('milo', { expiresInHours: 48 });
  assert.ok(enc.tokenId, 'Token ID should be generated');
  assert.ok(enc.hashData, 'Encrypted hash payload should be generated');
  assert.ok(enc.key, 'Secret key should be generated in Base64URL');
  assert.ok(!enc.hashData.includes(enc.key), 'Key must not appear in cipher data');

  // Decrypt
  const decrypted = await decryptVetPayload(enc.hashData, enc.key);
  assert.strictEqual(decrypted.version, '3.0');
  assert.strictEqual(decrypted.pet.id, 'milo');
  assert.strictEqual(decrypted.pet.name, 'Milo');
  assert.ok(Array.isArray(decrypted.weightLogs), 'Should contain weight logs');
  assert.ok(Array.isArray(decrypted.symptoms), 'Should contain symptoms');
});

// Test 7: Cryptographic Expiration Enforcement
await runTest('decryptVetPayload should reject expired consultation links', async () => {
  localStorage.clear();
  loadPets();

  // Create an expired payload by passing negative hours
  const enc = await generateEncryptedVetPayload('milo', { expiresInHours: -1 });
  let failed = false;
  try {
    await decryptVetPayload(enc.hashData, enc.key);
  } catch (err) {
    failed = true;
    assert.ok(err.message.includes('expired'), `Expected expiration error message, got: ${err.message}`);
  }
  assert.strictEqual(failed, true, 'Expired payload must be rejected');
});

// Test 8: Revocation Enforcement
await runTest('revokeSharedToken should immediately revoke consultation access', async () => {
  localStorage.clear();
  loadPets();

  const enc = await generateEncryptedVetPayload('milo', { expiresInHours: 24 });

  // Valid before revocation
  const validDecrypted = await decryptVetPayload(enc.hashData, enc.key);
  assert.strictEqual(validDecrypted.pet.name, 'Milo');

  // Revoke token
  revokeSharedToken(enc.tokenId);
  assert.strictEqual(isTokenRevoked(enc.tokenId), true, 'Token should be marked revoked');

  let failed = false;
  try {
    await decryptVetPayload(enc.hashData, enc.key);
  } catch (err) {
    failed = true;
    assert.ok(err.message.includes('revoked'), `Expected revocation error message, got: ${err.message}`);
  }
  assert.strictEqual(failed, true, 'Revoked token must be rejected');
});

// Test 9: Remote Cloud Sync with Mock Server
await runTest('syncPushToRemoteCloud and syncPullFromRemoteCloud should perform HTTP REST requests with auth', async () => {
  localStorage.clear();
  loadPets();

  // Mock global fetch
  const originalFetch = globalThis.fetch;
  let sentHeaders = null;
  let sentBody = null;

  globalThis.fetch = async (url, opts) => {
    sentHeaders = opts.headers;
    sentBody = opts.body ? JSON.parse(opts.body) : null;
    const payloadObj = {
      success: true,
      version: '3.0',
      exportedAt: new Date().toISOString(),
      pets: {
        milo: { id: 'milo', name: 'Milo', lastAnalysisDate: new Date().toISOString() },
        cloudBuddy: { id: 'cloudBuddy', name: 'Cloud Buddy', species: 'Cat' }
      }
    };
    return {
      ok: true,
      status: 200,
      json: async () => payloadObj,
      text: async () => JSON.stringify(payloadObj)
    };
  };

  try {
    // 1. Push
    const pushRes = await syncPushToRemoteCloud('https://api.test-clinic.com/sync', 'secret-bearer-123');
    assert.strictEqual(pushRes.success, true);
    assert.strictEqual(sentHeaders['Authorization'], 'Bearer secret-bearer-123');
    assert.ok(sentBody.pets.milo, 'Should have sent Milo data in payload');

    // 2. Pull
    const pullRes = await syncPullFromRemoteCloud('https://api.test-clinic.com/sync', 'secret-bearer-123', 'smart-merge');
    assert.strictEqual(pullRes.success, true);
    assert.strictEqual(loadPets().cloudBuddy.name, 'Cloud Buddy', 'Cloud Buddy should be merged');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// Test 10: Strict API Key Purging from localStorage
await runTest('scrubApiKeyFromLocalStorage and saveSettings should strictly purge Gemini API keys from localStorage', () => {
  localStorage.clear();

  // Simulate a legacy session that stored an API key in localStorage
  localStorage.setItem('pawhealth-user-settings', JSON.stringify({
    geminiApiKey: 'AIzaSyLegacyKey999',
    geminiModel: 'gemini-3.7-flash',
    proxyUrl: 'https://proxy.example.com'
  }));
  localStorage.setItem('geminiApiKey', 'AIzaSyLegacyKey999');
  localStorage.setItem('pawhealth-gemini-key', 'AIzaSyLegacyKey999');

  // Assert keys exist before scrub
  assert.ok(localStorage.getItem('geminiApiKey'), 'Should have legacy key before scrub');

  // Trigger scrub
  scrubApiKeyFromLocalStorage();

  // Check standalone keys were deleted
  assert.strictEqual(localStorage.getItem('geminiApiKey'), null, 'Standalone geminiApiKey must be purged');
  assert.strictEqual(localStorage.getItem('pawhealth-gemini-key'), null, 'Standalone pawhealth-gemini-key must be purged');

  // Check key was removed from pawhealth-user-settings object in localStorage
  const scrubbedSettings = JSON.parse(localStorage.getItem('pawhealth-user-settings'));
  assert.strictEqual(scrubbedSettings.geminiApiKey, undefined, 'geminiApiKey must not exist in localStorage settings blob');
  assert.strictEqual(scrubbedSettings.geminiModel, 'gemini-3.7-flash', 'Non-sensitive model setting should be preserved');

  // Calling saveSettings should never write geminiApiKey to localStorage
  saveSettings({
    geminiApiKey: 'AIzaSyNewAttemptedKey',
    geminiModel: 'gemini-3.7-flash'
  });

  const updatedRaw = localStorage.getItem('pawhealth-user-settings');
  assert.ok(!updatedRaw.includes('AIzaSyNewAttemptedKey'), 'API key must NEVER be written to localStorage by saveSettings');
  assert.strictEqual(loadSettings().geminiApiKey, '', 'loadSettings must never return API key from localStorage');
});

// Test 11: Non-Pet & Human / Textile Pattern Detection Guardrails
await runTest('analyzeImagePixels should flag human skin tones and repetitive textile craft patterns as isAnimalDetected: false', () => {
  const w = 120;
  const h = 120;

  // 1. Test image with human skin tones
  const skinData = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < skinData.length; i += 4) {
    // Skin tone in YCbCr / RGB (warm human skin)
    skinData[i] = 195;     // R
    skinData[i + 1] = 140; // G
    skinData[i + 2] = 110; // B
    skinData[i + 3] = 255; // A
  }

  const mockSkinCanvas = {
    width: w,
    height: h,
    getContext: () => ({
      getImageData: () => ({ data: skinData })
    })
  };

  const humanResult = analyzeImagePixels(mockSkinCanvas, { species: 'Dog', risk: 10, pain: 10, activity: 80 });
  assert.strictEqual(humanResult.isAnimalDetected, false, 'Human skin image must not be detected as an animal');
  assert.ok(humanResult.detectedSubject.includes('Human subject'), 'Should flag human subject');

  // 2. Test image with textile / weaving lattice pattern
  const textileData = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      // High-frequency alternating grid pattern (weaving / fabric loom)
      const isGrid = (x % 4 === 0) || (y % 4 === 0);
      const val = isGrid ? 30 : 210;
      textileData[idx] = val;
      textileData[idx + 1] = val;
      textileData[idx + 2] = val;
      textileData[idx + 3] = 255;
    }
  }

  const mockTextileCanvas = {
    width: w,
    height: h,
    getContext: () => ({
      getImageData: () => ({ data: textileData })
    })
  };

  const textileResult = analyzeImagePixels(mockTextileCanvas, { species: 'Dog', risk: 10, pain: 10, activity: 80 });
  assert.strictEqual(textileResult.isAnimalDetected, false, 'Textile/weaving grid must not be detected as an animal');
  assert.ok(textileResult.detectedSubject.includes('Textile'), 'Should flag textile/craft pattern');
});

// Test 12: Vaccine/Vet Calendar ICS Export, Due Alerts & Breed Growth Lookup
await runTest('getDueAlerts, generateVaccineICS, and getBreedData should support calendar notifications and breed growth curves', () => {
  localStorage.clear();
  const refDate = new Date('2026-12-02T10:00:00Z');
  addVaccination({
    petId: 'milo',
    name: 'Rabies Booster',
    dateGiven: '2025-12-05',
    nextDue: '2026-12-05',
    status: 'Due Soon'
  });
  addAppointment({
    petId: 'milo',
    date: '2026-12-01',
    time: '09:30',
    clinic: 'Oakwood Vet',
    reason: 'Annual Checkup',
    status: 'Scheduled'
  });

  const alerts = getDueAlerts('milo', refDate);
  assert.ok(alerts.some((a) => a.kind === 'vaccine' && a.title === 'Rabies Booster' && a.daysRemaining === 3), 'Should detect upcoming vaccine within 14 days');
  assert.ok(alerts.some((a) => a.kind === 'appointment' && a.daysRemaining === -1), 'Should detect missed/yesterday appointment');

  const ics = generateVaccineICS({ id: 'v1', name: 'Rabies Booster', dateGiven: '2025-12-05', nextDue: '2026-12-05' }, { name: 'Milo' });
  assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('DTSTART;VALUE=DATE:20261205') && ics.includes('Rabies Booster'), 'Should generate valid RFC 5545 ICS for vaccine');

  const golden = getBreedData('golden-retriever');
  assert.strictEqual(golden.weightRange, '25 - 34 kg', 'Should resolve Golden Retriever weight range');
  const frenchie = getBreedData('french-bulldog');
  assert.strictEqual(frenchie.weightRange, '9 - 13 kg', 'Should resolve French Bulldog weight range');
});

// Test 13: Local Date Helper (Avoids UTC off-by-one-day bug)
await runTest('getLocalDateString should always return local YYYY-MM-DD instead of UTC date', () => {
  const sample = new Date(2026, 11, 3, 1, 15, 0); // Dec 3, 2026 01:15 local time
  const expected = `${sample.getFullYear()}-${String(sample.getMonth() + 1).padStart(2, '0')}-${String(sample.getDate()).padStart(2, '0')}`;
  assert.strictEqual(getLocalDateString(sample), expected);
});

// Test 14: ICS Escaping, 75-Byte Line Folding, and Appointment UTC Rollover
await runTest('generateVaccineICS and generateAppointmentICS should escape special chars, fold >75B lines, and avoid floating/overflow times', () => {
  const evilVac = {
    id: 'v-evil',
    name: 'Rabies, booster; "annual"\nATTENDEE:mailto:evil@example.com',
    dateGiven: '2026-01-01',
    nextDue: '2026-12-10'
  };
  const vacIcs = generateVaccineICS(evilVac, { name: 'Milo, Jr.;\\Test' });
  const unfolded = vacIcs.replace(/\r\n /g, '');
  assert.ok(!unfolded.split('\r\n').some((l) => l.startsWith('ATTENDEE:')), 'Newline injection must not create a new ATTENDEE property');
  assert.ok(unfolded.includes('Rabies\\, booster\\;'), 'Commas and semicolons must be escaped');
  assert.ok(unfolded.includes('Milo\\, Jr.\\;\\\\Test'), 'Pet name special chars must be escaped');

  const encoder = new TextEncoder();
  for (const line of vacIcs.split('\r\n')) {
    assert.ok(encoder.encode(line).length <= 75, `ICS line exceeds 75 bytes: ${line}`);
  }

  const aptIcs = generateAppointmentICS(
    { id: 'a1', date: '2026-12-10', time: '10:45', clinic: 'Oakwood; Clinic', reason: 'Checkup, Annual' },
    { name: 'Milo' }
  );
  const aptLines = aptIcs.replace(/\r\n /g, '').split('\r\n');
  const dtStart = aptLines.find((l) => l.startsWith('DTSTART:'));
  const dtEnd = aptLines.find((l) => l.startsWith('DTEND:'));
  assert.ok(dtStart && dtStart.endsWith('Z'), 'Appointment DTSTART must be UTC (Z), not floating');
  assert.ok(dtEnd && dtEnd.endsWith('Z'), 'Appointment DTEND must be UTC (Z), not floating');
  assert.ok(!dtEnd.includes('109000'), '45-min rollover from 10:45 must not produce invalid 109000');
});

// Test 15: Species-aware Breed Default Fallback
await runTest('getBreedData should default unknown breeds by species (Cat -> mixed-cat, Dog -> mixed-dog)', () => {
  const unknownCat = getBreedData('', 'Cat');
  assert.strictEqual(unknownCat.species, 'Cat');
  assert.strictEqual(unknownCat.name, 'Mixed Breed / Other Cat');

  const unknownDog = getBreedData(undefined, 'Dog');
  assert.strictEqual(unknownDog.species, 'Dog');
  assert.strictEqual(unknownDog.name, 'Mixed Breed / Other Dog');
});

// Test 16: PDF Accented Characters, Non-Latin Fallback & Multi-Page Symptom Inclusion
await runTest('buildVetPDFBytes should preserve accented Latin chars, flag non-Latin text, and paginate all symptoms without truncation', () => {
  const manySymptoms = Array.from({ length: 12 }, (_, i) => ({
    date: `2026-11-${String(10 + i).padStart(2, '0')}T10:00:00Z`,
    type: `SymptomMarker${i + 1}`,
    severity: i % 2 === 0 ? 'Mild' : 'Moderate',
    notes: 'Detailed clinical observation note that wraps across multiple lines to verify that lines past two and symptoms past four are all preserved cleanly in the PDF output.'
  }));

  const pdfBytes = buildVetPDFBytes(
    { name: 'José', species: 'Dog', breed: 'mixed-dog', age: 4, weight: 15, usual: 6000, risk: 10, pain: 10, activity: 85 },
    { weightRange: '12 - 22 kg', restRespiratoryRate: '15 - 30 breaths/min' },
    manySymptoms,
    { medications: [], vaccinations: [], deworming: [] },
    null
  );

  assert.ok(pdfBytes.includes('PATIENT: JOSE'), 'Accented pet name José should normalize to JOSE instead of dropping é');
  assert.ok(pdfBytes.includes('SymptomMarker12'), 'All 12 symptoms should be included without cutting off past 4');
  assert.ok(pdfBytes.includes('/Count 2') || pdfBytes.includes('/Count 3'), 'Long symptom history should paginate onto multiple pages');

  const hindiPdf = buildVetPDFBytes(
    { name: 'मिलो', species: 'Dog', breed: 'mixed-dog', age: 2, weight: 10, usual: 5000, risk: 5, pain: 5, activity: 90 },
    {},
    [],
    {},
    null
  );
  assert.ok(hindiPdf.includes('Non-Latin') || hindiPdf.includes('Print-to-PDF'), 'Non-Latin pet name should not silently render blank');
});

// Test 17: XSS Sanitization & CSP Compliance
await runTest('escapeHTML should neutralize HTML/SVG script payloads in pet names and imported backups', async () => {
  const fs = await import('node:fs');
  const xssName = '<img src=x onerror=alert(1)>';
  const escaped = escapeHTML(xssName);
  assert.strictEqual(escaped, '&lt;img src=x onerror=alert(1)&gt;');
  assert.ok(!escaped.includes('<img'), 'Raw HTML tags must be escaped');

  const growthSrc = fs.readFileSync(new URL('../growth-analytics.js', import.meta.url), 'utf8');
  assert.ok(growthSrc.includes('escapeHTML(pet.name)'), 'growth-analytics.js must escape pet.name before innerHTML');

  const htmlSrc = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(htmlSrc.includes('http-equiv="Content-Security-Policy"'), 'index.html must define a Content-Security-Policy');
  assert.ok(!/\sonclick=/.test(htmlSrc), 'index.html must not contain inline onclick handlers under script-src self');
});

console.log(`\nResults: ${testsPassed} passed, ${testsFailed} failed\n`);
if (testsFailed > 0) process.exit(1);
