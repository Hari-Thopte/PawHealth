// Native node:test suite for modular PawHealth utilities, clinical features & service contracts
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
if (!globalThis.localStorage) globalThis.localStorage = new MemoryStorage();
if (!globalThis.sessionStorage) globalThis.sessionStorage = new MemoryStorage();

const { getLocalDateString, escapeICSText, foldICSLine, generateVaccineICS, generateAppointmentICS } = await import('../calendar-utils.js');
const {
  loadPets,
  savePet,
  loadPhotoTimeline,
  addPhotoSnapshot,
  deletePhotoSnapshot,
  addSymptom,
  addVaccination,
  addWeightLog,
  loadReminders,
  loadWeightLogs,
  loadSymptoms,
  loadAppointments,
  resetDemoData,
  getActiveUserNamespace
} = await import('../storage.js');
const { registerUser, loginUser, logoutUser, getCurrentUser, listUsers, switchActiveUserDirect } = await import('../auth-db.js');
const { getDueAlerts, getPetTimeline } = await import('../health-records.js');
const { generateEncryptedVetPayload, decryptVetPayload, encryptSyncEnvelope, decryptSyncEnvelope } = await import('../vet-sharing.js');
const {
  loadHousehold,
  addFamilyMember,
  setActiveMember,
  getActiveRolePermissions,
  assertCanPerform,
  updateFamilyMemberRole,
  generateFamilyInvitePayload,
  applyFamilyInviteHash,
  getHouseholdSummary
} = await import('../household.js');
const { buildVetPrepChecklist } = await import('../vet-prep.js');
const { calculateAdvisoryDose } = await import('../reminders-manager.js');
const { getBreedData } = await import('../breeds.js');
const { buildVetPDFBytes } = await import('../pdf.js');

describe('PawHealth Modular Utilities & Features', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('calendar-utils: formats local YYYY-MM-DD and folds/escapes .ics lines safely', () => {
    const d = new Date(2026, 11, 5, 0, 30, 0);
    assert.equal(getLocalDateString(d), '2026-12-05');

    const escaped = escapeICSText('Rabies, booster; test\nATTENDEE:evil');
    assert.equal(escaped, 'Rabies\\, booster\\; test\\nATTENDEE:evil');

    const longLine = 'SUMMARY:' + 'A'.repeat(120);
    const folded = foldICSLine(longLine);
    const enc = new TextEncoder();
    for (const part of folded.split('\r\n')) {
      assert.ok(enc.encode(part).length <= 75);
    }

    const ics = generateVaccineICS({ id: 'v1', name: 'DHPP, Annual', nextDue: '2026-12-10' }, { name: 'Milo' });
    assert.ok(ics.includes('DHPP\\, Annual'));
  });

  it('reminders-manager: calculates weight-based advisory medication doses', () => {
    const res = calculateAdvisoryDose(25, 'glucosamine');
    assert.equal(res.minMg, 500);
    assert.equal(res.maxMg, 500);
    assert.ok(res.summary.includes('Confirm with your veterinarian'));

    const range = calculateAdvisoryDose(10, 'diphenhydramine');
    assert.equal(range.minMg, 10);
    assert.equal(range.maxMg, 20);
    assert.equal(calculateAdvisoryDose(-5, 'glucosamine'), null);
  });

  it('vet-prep: generates checklist items from symptoms, alerts, and breed baseline', () => {
    addSymptom({ petId: 'milo', date: '2026-12-04T10:00:00Z', type: 'Limping', severity: 'Severe', notes: 'Right hind' });
    addVaccination({ petId: 'milo', name: 'Rabies', dateGiven: '2025-12-06', nextDue: '2026-12-06', status: 'Due Soon' });

    const prep = buildVetPrepChecklist('milo');
    assert.equal(prep.petName, 'Milo');
    assert.ok(prep.items.some((i) => i.group === 'Symptoms to Discuss' && i.text.includes('Limping')));
    assert.ok(prep.items.some((i) => i.group === 'Preventive Care' && i.text.includes('Rabies')));
  });

  it('photo-timeline: stores, caps at 12 snapshots per pet, and deletes cleanly', () => {
    for (let i = 0; i < 15; i++) {
      addPhotoSnapshot({ petId: 'milo', dataUrl: `data:image/jpeg;base64,${i}`, posture: `Posture ${i}`, risk: i, pain: i });
    }
    const list = loadPhotoTimeline('milo');
    assert.equal(list.length, 12);
    deletePhotoSnapshot(list[0].id);
    assert.equal(loadPhotoTimeline('milo').length, 11);
  });
});

describe('PawHealth Integration & Service Contracts', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('storage -> vet-prep -> pdf contract: clinical updates flow end-to-end into PDF bytes', () => {
    addWeightLog({ petId: 'milo', date: '2026-12-05', weight: 32.1, conditionScore: '5/9 (Ideal)', notes: 'Post-walk weigh-in' });
    addSymptom({ petId: 'milo', date: '2026-12-05T08:00:00', type: 'Coughing', severity: 'Moderate', notes: 'Dry cough in morning' });

    const pets = loadPets();
    const milo = pets.milo;
    const breedInfo = getBreedData(milo.breed, milo.species);
    const prep = buildVetPrepChecklist('milo');
    assert.ok(prep.items.some((i) => i.text.includes('Coughing')));

    const pdfText = buildVetPDFBytes(
      milo,
      breedInfo,
      loadSymptoms('milo'),
      loadReminders('milo'),
      { summary: 'Mild cough noted', action: 'Share timeline with vet' },
      loadWeightLogs('milo'),
      [],
      loadAppointments('milo')
    );

    assert.ok(pdfText.startsWith('%PDF-1.4'));
    assert.ok(pdfText.includes('Coughing'));
    assert.ok(pdfText.includes('32.1'));
  });

  it('storage -> vet-sharing contract: AES-GCM-256 encrypted payload roundtrips clinical records', async () => {
    const payload = await generateEncryptedVetPayload('luna', { expiresInHours: 24 });
    assert.ok(payload.hashData.includes('.'));
    assert.ok(payload.key.length > 20);

    const decrypted = await decryptVetPayload(payload.hashData, payload.key);
    assert.equal(decrypted.pet.name, 'Luna');
    assert.ok(Array.isArray(decrypted.weightLogs));
    assert.ok(decrypted.weightLogs.length >= 1);
  });

  it('health-records -> calendar-utils contract: due alerts produce valid ICS exports', () => {
    const refDate = new Date(2026, 11, 5); // 2026-12-05
    const alerts = getDueAlerts('milo', refDate);
    assert.ok(alerts.some((a) => a.title.includes('DHPP')));

    const timeline = getPetTimeline('milo');
    assert.ok(timeline.length >= 5);

    const apt = loadAppointments('milo')[0];
    const ics = generateAppointmentICS(apt, loadPets().milo);
    assert.ok(ics.includes('BEGIN:VCALENDAR'));
    assert.ok(ics.includes('BEGIN:VEVENT'));
    assert.ok(ics.includes('END:VCALENDAR'));
  });

  it('resetDemoData: restores factory pets, weight logs, and clears custom additions', () => {
    const pets = loadPets();
    pets.milo.name = 'ModifiedName';
    savePet(pets.milo);
    addPhotoSnapshot({ petId: 'milo', dataUrl: 'data:image/jpeg;base64,abc', posture: 'Test', risk: 1, pain: 1 });
    assert.equal(loadPets().milo.name, 'ModifiedName');
    assert.equal(loadPhotoTimeline('milo').length, 1);

    const restored = resetDemoData();
    assert.equal(restored.milo.name, 'Milo');
    assert.equal(loadPets().milo.name, 'Milo');
    assert.equal(loadPhotoTimeline('milo').length, 0);
  });

  it('household: enforces role permissions and roundtrips family role invite hash', () => {
    const hh = loadHousehold();
    assert.equal(hh.members.length, 2);

    const viewer = addFamilyMember('Grandma', 'Read-Only');
    setActiveMember(viewer.id);
    const perms = getActiveRolePermissions();
    assert.equal(perms.canLog, false);
    assert.equal(perms.canScan, false);
    assert.equal(perms.canManagePets, false);
    let toastMsg = '';
    assert.equal(assertCanPerform('canLog', (m) => { toastMsg = m; }), false);
    assert.ok(toastMsg.includes('View-only'));

    assert.throws(() => updateFamilyMemberRole('member-owner', 'Caregiver'), /At least one Owner/);

    const summary = getHouseholdSummary();
    assert.ok(summary.some((p) => p.name === 'Milo'));

    const token = generateFamilyInvitePayload(viewer.id);
    localStorage.clear();
    const joined = applyFamilyInviteHash(`#family=${token}`);
    assert.equal(joined.name, 'Grandma');
    assert.equal(joined.role, 'Read-Only');
  });

  it('vet-sharing: encryptSyncEnvelope and decryptSyncEnvelope roundtrip with passphrase', async () => {
    const raw = JSON.stringify({ pets: { milo: { name: 'Milo' } } });
    const encrypted = await encryptSyncEnvelope(raw, 'secret-paw-2026');
    const parsed = JSON.parse(encrypted);
    assert.equal(parsed.encrypted, true);
    assert.equal(parsed.alg, 'AES-GCM-256-PBKDF2');

    const decrypted = await decryptSyncEnvelope(encrypted, 'secret-paw-2026');
    assert.equal(decrypted, raw);

    await assert.rejects(() => decryptSyncEnvelope(encrypted, ''), /Enter your sync passphrase/);
    await assert.rejects(() => decryptSyncEnvelope(encrypted, 'wrong-pass'));
  });

  it('auth-db: registers, hashes passwords with PBKDF2, authenticates, and isolates user data', async () => {
    const demo = getCurrentUser();
    assert.equal(demo.name, 'Harshika');
    assert.equal(getActiveUserNamespace(), '');

    const alex = await registerUser({
      name: 'Alex Patel',
      email: 'alex@example.com',
      password: 'secret-password-1',
      roleLabel: 'Veterinarian'
    });
    assert.equal(alex.name, 'Alex Patel');
    assert.equal(alex.initials, 'AP');
    assert.ok(getActiveUserNamespace().startsWith('user-'));

    // Per-user vault isolation: edit Alex's pet name without touching Harshika's
    const alexPets = loadPets();
    alexPets.milo.name = 'AlexMilo';
    savePet(alexPets.milo);
    assert.equal(loadPets().milo.name, 'AlexMilo');

    switchActiveUserDirect('user-harshika');
    assert.equal(loadPets().milo.name, 'Milo');

    logoutUser();
    assert.equal(getCurrentUser(), null);

    await assert.rejects(() => loginUser({ email: 'alex@example.com', password: 'wrong' }), /Incorrect password/);
    const loggedIn = await loginUser({ email: 'alex@example.com', password: 'secret-password-1' });
    assert.equal(loggedIn.name, 'Alex Patel');
    assert.equal(listUsers().length, 2);
  });
});
