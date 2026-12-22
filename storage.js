// LocalStorage data management for PawHealth
const SESSION_USER_KEY = 'pawhealth-active-user-id';

export function getActiveUserNamespace() {
  try {
    const uid = localStorage.getItem(SESSION_USER_KEY);
    return uid && uid !== 'user-harshika' && uid !== '__signed_out__' ? `${uid}:` : '';
  } catch {
    return '';
  }
}

export function setActiveUserNamespace(userId) {
  try {
    localStorage.setItem(SESSION_USER_KEY, userId || 'user-harshika');
  } catch {
    // ignore
  }
}

function nsKey(baseKey) {
  const ns = getActiveUserNamespace();
  return ns ? `${ns}${baseKey}` : baseKey;
}

const PETS_KEY = 'pawhealth-pets-v2';
const ACTIVE_PET_KEY = 'pawhealth-active-pet';
const SYMPTOMS_KEY = 'pawhealth-symptom-logs';
const VET_VISITS_KEY = 'pawhealth-vet-visits';
const WEIGHT_LOGS_KEY = 'pawhealth-weight-logs';
const APPETITE_LOGS_KEY = 'pawhealth-appetite-logs';
const REMINDERS_KEY = 'pawhealth-reminders';
const APPOINTMENTS_KEY = 'pawhealth-appointments';
const SNAPSHOT_KEY = 'pawhealth-recovery-snapshot';
const SETTINGS_KEY = 'pawhealth-user-settings';

const DEFAULT_PETS = {
  milo: {
    id: 'milo',
    name: 'Milo',
    species: 'Dog',
    breed: 'golden-retriever',
    breedDisplay: 'Golden Retriever',
    age: 4,
    weight: 31.5,
    gender: 'Neutered Male',
    art: '🐕',
    risk: 18,
    pain: 42,
    activity: 76,
    usual: 8200,
    today: 5940,
    trends: {
      '7D': [55, 68, 80, 58, 88, 64, 76],
      '24H': [18, 12, 31, 54, 70, 81, 76]
    },
    posture: 'Slight posture shift',
    observationAge: 'Since yesterday',
    lastAnalysisDate: '2026-11-19T10:30:00Z',
    notes: 'Likes afternoon tennis ball fetch; gentle on his left forelimb.',
    emergency: {
      microchip: '985141002348911',
      bloodType: 'DEA 1.1 Negative',
      allergies: 'Penicillin, Beef protein',
      primaryVet: 'Oakwood Animal Hospital (555-0192)',
      emergencyVet: 'Metropolitan 24/7 Pet Emergency (555-0911)'
    }
  },
  luna: {
    id: 'luna',
    name: 'Luna',
    species: 'Cat',
    breed: 'persian',
    breedDisplay: 'Persian',
    age: 3,
    weight: 3.9,
    gender: 'Spayed Female',
    art: '🐈',
    risk: 11,
    pain: 16,
    activity: 82,
    usual: 3450,
    today: 3120,
    trends: {
      '7D': [78, 84, 73, 89, 85, 77, 82],
      '24H': [34, 20, 16, 49, 77, 88, 82]
    },
    posture: 'Posture looks typical',
    observationAge: 'Checked today',
    lastAnalysisDate: '2026-11-19T14:15:00Z',
    notes: 'Indoor cat. Prefers scratching post near living room window.',
    emergency: {
      microchip: '985141009823412',
      bloodType: 'Type A Feline',
      allergies: 'None recorded',
      primaryVet: 'Feline Care Specialty Clinic (555-0144)',
      emergencyVet: 'Metropolitan 24/7 Pet Emergency (555-0911)'
    }
  }
};

const DEFAULT_SYMPTOMS = [
  {
    id: 'sym-1',
    petId: 'milo',
    date: '2026-11-18T18:00',
    type: 'Mobility / Stiff Gait',
    severity: 'Mild',
    notes: 'Rose slightly stiffly from bed after 2-hour nap. Resolved after 3 minutes of walking.',
    status: 'Monitoring'
  },
  {
    id: 'sym-3',
    petId: 'milo',
    date: '2026-11-10T14:20',
    type: 'Lethargy / Low Energy',
    severity: 'Mild',
    notes: 'Skipped afternoon fetch after rainy morning walk; rested well and recovered next day.',
    status: 'Resolved'
  },
  {
    id: 'sym-2',
    petId: 'luna',
    date: '2026-11-15T09:30',
    type: 'Appetite / Eating',
    severity: 'Mild',
    notes: 'Left about a third of her morning wet food bowl. Ate fully by evening.',
    status: 'Resolved'
  }
];

const DEFAULT_VET_VISITS = [
  {
    id: 'vet-1',
    petId: 'milo',
    date: '2026-09-12',
    clinic: 'Oakwood Animal Hospital',
    doctor: 'Dr. Sarah Bennett, DVM',
    reason: 'Annual Wellness Exam & Vaccinations',
    diagnosis: 'Healthy adult canine. Grade 1 tartar on premolars, mild joint crepitus left stifle.',
    weight: 31.2,
    recommendations: 'Continue fish oil supplement, add daily dental chews. Recheck in 12 months.'
  },
  {
    id: 'vet-2',
    petId: 'luna',
    date: '2026-08-04',
    clinic: 'Feline Care Specialty Clinic',
    doctor: 'Dr. Marcus Wei, DVM',
    reason: 'Routine Health Check & FVRCP Booster',
    diagnosis: 'Healthy coat, clear lungs, body condition score 5/9.',
    weight: 3.85,
    recommendations: 'Encourage hydration with water fountain. Normal exam.'
  }
];

const DEFAULT_WEIGHT_LOGS = [
  {
    id: 'w-1',
    petId: 'milo',
    date: '2026-11-01',
    weight: 31.5,
    conditionScore: '5/9 (Ideal)',
    notes: 'Steady healthy adult weight.'
  },
  {
    id: 'w-2',
    petId: 'milo',
    date: '2026-09-12',
    weight: 31.2,
    conditionScore: '5/9 (Ideal)',
    notes: 'Weighed during annual vet checkup.'
  },
  {
    id: 'w-4',
    petId: 'milo',
    date: '2026-06-20',
    weight: 30.1,
    conditionScore: '5/9 (Ideal)',
    notes: 'Summer activity weight check.'
  },
  {
    id: 'w-5',
    petId: 'milo',
    date: '2026-03-15',
    weight: 28.4,
    conditionScore: '4/9 (Lean)',
    notes: 'Late adolescent growth baseline.'
  },
  {
    id: 'w-3',
    petId: 'luna',
    date: '2026-11-10',
    weight: 3.9,
    conditionScore: '5/9 (Ideal)',
    notes: 'Measured on home kitchen scale.'
  }
];

const DEFAULT_APPETITE_LOGS = [
  {
    id: 'app-1',
    petId: 'milo',
    date: '2026-11-23T18:30',
    level: 'Normal / Finished Bowl',
    mealType: 'Dinner',
    foodType: 'Salmon & Brown Rice Kibble',
    notes: 'Ate enthusiastically within 3 minutes.'
  },
  {
    id: 'app-2',
    petId: 'milo',
    date: '2026-11-23T08:00',
    level: 'Normal / Finished Bowl',
    mealType: 'Breakfast',
    foodType: 'Salmon Kibble + Glucosamine Chew',
    notes: 'Good appetite.'
  },
  {
    id: 'app-3',
    petId: 'luna',
    date: '2026-11-23T19:00',
    level: 'Partial / Left Kibble',
    mealType: 'Dinner',
    foodType: 'Chicken Wet Pate',
    notes: 'Licked the gravy, left about half the meat.'
  }
];

const DEFAULT_REMINDERS = {
  medications: [
    {
      id: 'med-1',
      petId: 'milo',
      name: 'Glucosamine & Chondroitin Chew',
      dosage: '1 chewable tablet with breakfast',
      frequency: 'Daily',
      active: true,
      lastGiven: '2026-11-24T08:30'
    },
    {
      id: 'med-2',
      petId: 'milo',
      name: 'Heartgard Plus (Ivermectin)',
      dosage: '1 chew monthly',
      frequency: 'Monthly (1st of month)',
      active: true,
      lastGiven: '2026-11-01T09:00'
    },
    {
      id: 'med-3',
      petId: 'luna',
      name: 'Revolution Plus Topical',
      dosage: '1 tube applied to back of neck',
      frequency: 'Monthly (15th of month)',
      active: true,
      lastGiven: '2026-11-15T19:00'
    }
  ],
  vaccinations: [
    {
      id: 'vac-1',
      petId: 'milo',
      name: 'Rabies (3-Year)',
      dateGiven: '2024-09-12',
      nextDue: '2027-09-12',
      status: 'Current'
    },
    {
      id: 'vac-2',
      petId: 'milo',
      name: 'DHPP (Distemper, Parvo, Hep)',
      dateGiven: '2025-09-12',
      nextDue: '2026-12-10',
      status: 'Due Soon'
    },
    {
      id: 'vac-3',
      petId: 'luna',
      name: 'FVRCP Feline Core',
      dateGiven: '2026-08-04',
      nextDue: '2027-08-04',
      status: 'Current'
    },
    {
      id: 'vac-4',
      petId: 'luna',
      name: 'Rabies (1-Year Feline)',
      dateGiven: '2026-08-04',
      nextDue: '2027-08-04',
      status: 'Current'
    }
  ],
  deworming: [
    {
      id: 'dew-1',
      petId: 'milo',
      name: 'Simparica Trio (Sarolaner/Moxidectin/Pyrantel)',
      type: 'Broad-Spectrum Dewormer & Flea/Tick',
      dateGiven: '2026-11-01',
      nextDue: '2026-12-01',
      frequency: 'Monthly',
      status: 'Current',
      notes: 'Administered chewable with morning food.'
    },
    {
      id: 'dew-2',
      petId: 'luna',
      name: 'Drontal Feline (Praziquantel/Pyrantel Pamoate)',
      type: 'Tapeworm & Roundworm Dewormer',
      dateGiven: '2026-08-04',
      nextDue: '2026-11-30',
      frequency: 'Quarterly',
      status: 'Due Soon',
      notes: 'Routine quarterly indoor cat deworming.'
    }
  ]
};

const DEFAULT_APPOINTMENTS = [
  {
    id: 'apt-1',
    petId: 'milo',
    date: '2026-12-10',
    time: '10:30',
    clinic: 'Oakwood Animal Hospital',
    doctor: 'Dr. Sarah Bennett, DVM',
    reason: 'DHPP Vaccination Booster & Left Stifle Joint Evaluation',
    type: 'Vaccination / Follow-up',
    notes: 'Bring previous mobility log notes and discussion of fish oil supplements.',
    status: 'Scheduled'
  },
  {
    id: 'apt-2',
    petId: 'luna',
    date: '2026-12-15',
    time: '14:00',
    clinic: 'Feline Care Specialty Clinic',
    doctor: 'Dr. Marcus Wei, DVM',
    reason: 'Routine Dental Inspection & Weight Check',
    type: 'Dental / Routine',
    notes: 'Check premolar tartar progress.',
    status: 'Scheduled'
  }
];

// Storage helper functions
export function loadPets() {
  try {
    const raw = localStorage.getItem(nsKey(PETS_KEY));
    if (!raw) {
      const cloned = structuredClone(DEFAULT_PETS);
      savePets(cloned);
      return cloned;
    }
    const parsed = JSON.parse(raw);
    return Object.keys(parsed).length > 0 ? parsed : structuredClone(DEFAULT_PETS);
  } catch (e) {
    console.error('Error loading pets from localStorage', e);
    return structuredClone(DEFAULT_PETS);
  }
}

export function savePets(pets) {
  try {
    localStorage.setItem(nsKey(PETS_KEY), JSON.stringify(pets));
  } catch (e) {
    console.error('Error saving pets to localStorage', e);
  }
}

export function savePet(pet) {
  const pets = loadPets();
  pets[pet.id] = { ...pets[pet.id], ...pet };
  savePets(pets);
  return pets[pet.id];
}

export function deletePet(petId) {
  const pets = loadPets();
  if (pets[petId] && Object.keys(pets).length > 1) {
    delete pets[petId];
    savePets(pets);
    return true;
  }
  return false;
}

export function getActivePetId() {
  const active = localStorage.getItem(nsKey(ACTIVE_PET_KEY));
  const pets = loadPets();
  if (active && pets[active]) return active;
  const firstId = Object.keys(pets)[0] || 'milo';
  setActivePetId(firstId);
  return firstId;
}

export function setActivePetId(petId) {
  localStorage.setItem(nsKey(ACTIVE_PET_KEY), petId);
}

// Symptom Logs
export function loadSymptoms(petId = null) {
  try {
    const raw = localStorage.getItem(nsKey(SYMPTOMS_KEY));
    const list = raw ? JSON.parse(raw) : DEFAULT_SYMPTOMS;
    if (!petId) return list;
    return list.filter((s) => s.petId === petId);
  } catch {
    return DEFAULT_SYMPTOMS;
  }
}

export function addSymptom(symptom) {
  const list = loadSymptoms();
  const entry = {
    id: `sym-${Date.now()}`,
    ...symptom
  };
  list.unshift(entry);
  localStorage.setItem(nsKey(SYMPTOMS_KEY), JSON.stringify(list));
  return entry;
}

export function deleteSymptom(id) {
  const list = loadSymptoms().filter((s) => s.id !== id);
  localStorage.setItem(nsKey(SYMPTOMS_KEY), JSON.stringify(list));
}

// Vet Visits
export function loadVetVisits(petId = null) {
  try {
    const raw = localStorage.getItem(nsKey(VET_VISITS_KEY));
    const list = raw ? JSON.parse(raw) : DEFAULT_VET_VISITS;
    if (!petId) return list;
    return list.filter((v) => v.petId === petId);
  } catch {
    return DEFAULT_VET_VISITS;
  }
}

export function addVetVisit(visit) {
  const list = loadVetVisits();
  const entry = {
    id: `vet-${Date.now()}`,
    ...visit
  };
  list.unshift(entry);
  localStorage.setItem(nsKey(VET_VISITS_KEY), JSON.stringify(list));
  return entry;
}

export function deleteVetVisit(id) {
  const list = loadVetVisits().filter((v) => v.id !== id);
  localStorage.setItem(nsKey(VET_VISITS_KEY), JSON.stringify(list));
}

// Weight Logs
export function loadWeightLogs(petId = null) {
  try {
    const raw = localStorage.getItem(nsKey(WEIGHT_LOGS_KEY));
    const list = raw ? JSON.parse(raw) : DEFAULT_WEIGHT_LOGS;
    if (!petId) return list;
    return list.filter((w) => w.petId === petId);
  } catch {
    return DEFAULT_WEIGHT_LOGS;
  }
}

export function addWeightLog(weightEntry) {
  const list = loadWeightLogs();
  const entry = {
    id: `w-${Date.now()}`,
    ...weightEntry
  };
  list.unshift(entry);
  localStorage.setItem(nsKey(WEIGHT_LOGS_KEY), JSON.stringify(list));

  // Update pet's current weight attribute
  const pets = loadPets();
  if (pets[weightEntry.petId]) {
    pets[weightEntry.petId].weight = weightEntry.weight;
    savePets(pets);
  }
  return entry;
}

export function deleteWeightLog(id) {
  const list = loadWeightLogs().filter((w) => w.id !== id);
  localStorage.setItem(nsKey(WEIGHT_LOGS_KEY), JSON.stringify(list));
}

// Appetite Logs
export function loadAppetiteLogs(petId = null) {
  try {
    const raw = localStorage.getItem(nsKey(APPETITE_LOGS_KEY));
    const list = raw ? JSON.parse(raw) : DEFAULT_APPETITE_LOGS;
    if (!petId) return list;
    return list.filter((a) => a.petId === petId);
  } catch {
    return DEFAULT_APPETITE_LOGS;
  }
}

export function addAppetiteLog(appetiteEntry) {
  const list = loadAppetiteLogs();
  const entry = {
    id: `app-${Date.now()}`,
    ...appetiteEntry
  };
  list.unshift(entry);
  localStorage.setItem(nsKey(APPETITE_LOGS_KEY), JSON.stringify(list));
  return entry;
}

export function deleteAppetiteLog(id) {
  const list = loadAppetiteLogs().filter((a) => a.id !== id);
  localStorage.setItem(nsKey(APPETITE_LOGS_KEY), JSON.stringify(list));
}

// Reminders & Preventive Care
export function loadReminders(petId = null) {
  try {
    const raw = localStorage.getItem(nsKey(REMINDERS_KEY));
    const data = raw ? JSON.parse(raw) : DEFAULT_REMINDERS;
    if (!data.deworming) data.deworming = DEFAULT_REMINDERS.deworming || [];
    if (!petId) return data;
    return {
      medications: (data.medications || []).filter((m) => m.petId === petId),
      vaccinations: (data.vaccinations || []).filter((v) => v.petId === petId),
      deworming: (data.deworming || []).filter((d) => d.petId === petId)
    };
  } catch {
    return DEFAULT_REMINDERS;
  }
}

export function saveAllReminders(data) {
  localStorage.setItem(nsKey(REMINDERS_KEY), JSON.stringify(data));
}

export function addMedication(med) {
  const all = loadReminders();
  const entry = {
    id: `med-${Date.now()}`,
    ...med,
    active: true,
    lastGiven: null
  };
  all.medications = all.medications || [];
  all.medications.push(entry);
  saveAllReminders(all);
  return entry;
}

export function toggleMedicationGiven(medId) {
  const all = loadReminders();
  const target = (all.medications || []).find((m) => m.id === medId);
  if (target) {
    target.lastGiven = new Date().toISOString();
    saveAllReminders(all);
    return target;
  }
  return null;
}

export function deleteMedication(id) {
  const all = loadReminders();
  all.medications = (all.medications || []).filter((m) => m.id !== id);
  saveAllReminders(all);
}

export function addVaccination(vac) {
  const all = loadReminders();
  const entry = {
    id: `vac-${Date.now()}`,
    ...vac
  };
  all.vaccinations = all.vaccinations || [];
  all.vaccinations.push(entry);
  saveAllReminders(all);
  return entry;
}

export function deleteVaccination(id) {
  const all = loadReminders();
  all.vaccinations = (all.vaccinations || []).filter((v) => v.id !== id);
  saveAllReminders(all);
}

export function addDeworming(dew) {
  const all = loadReminders();
  const entry = {
    id: `dew-${Date.now()}`,
    ...dew
  };
  all.deworming = all.deworming || [];
  all.deworming.push(entry);
  saveAllReminders(all);
  return entry;
}

export function deleteDeworming(id) {
  const all = loadReminders();
  all.deworming = (all.deworming || []).filter((d) => d.id !== id);
  saveAllReminders(all);
}

// Vet Appointments & Calendar Integration
export function loadAppointments(petId = null) {
  try {
    const raw = localStorage.getItem(nsKey(APPOINTMENTS_KEY));
    const list = raw ? JSON.parse(raw) : DEFAULT_APPOINTMENTS;
    if (!petId) return list;
    return list.filter((a) => a.petId === petId);
  } catch {
    return DEFAULT_APPOINTMENTS;
  }
}

export function addAppointment(apt) {
  const list = loadAppointments();
  const entry = {
    id: `apt-${Date.now()}`,
    status: 'Scheduled',
    ...apt
  };
  list.unshift(entry);
  localStorage.setItem(nsKey(APPOINTMENTS_KEY), JSON.stringify(list));
  return entry;
}

export function updateAppointment(id, updates) {
  const list = loadAppointments();
  const idx = list.findIndex((a) => a.id === id);
  if (idx !== -1) {
    list[idx] = { ...list[idx], ...updates };
    localStorage.setItem(nsKey(APPOINTMENTS_KEY), JSON.stringify(list));
    return list[idx];
  }
  return null;
}

export function deleteAppointment(id) {
  const list = loadAppointments().filter((a) => a.id !== id);
  localStorage.setItem(nsKey(APPOINTMENTS_KEY), JSON.stringify(list));
}

// Escape HTML special characters before interpolating untrusted strings into HTML/SVG templates
export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

import {
  getLocalDateString,
  escapeICSText,
  foldICSLine,
  generateAppointmentICS,
  generateVaccineICS
} from './calendar-utils.js';

export {
  getLocalDateString,
  escapeICSText,
  foldICSLine,
  generateAppointmentICS,
  generateVaccineICS
};

export { getDueAlerts, getPetTimeline } from './health-records.js';
export {
  loadSharedTokens,
  saveSharedTokens,
  revokeSharedToken,
  isTokenRevoked,
  deleteSharedToken,
  generateEncryptedVetPayload,
  decryptVetPayload,
  parseShareablePetPayload,
  encryptSyncEnvelope,
  decryptSyncEnvelope
} from './vet-sharing.js';
import { encryptSyncEnvelope, decryptSyncEnvelope } from './vet-sharing.js';

// Settings & Security
// API key is strictly held in session memory (never in localStorage).
// Active scrubber to purge any legacy API key from localStorage immediately on script load.
export function scrubApiKeyFromLocalStorage() {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.geminiApiKey || parsed.apiKey || parsed.key) {
        delete parsed.geminiApiKey;
        delete parsed.apiKey;
        delete parsed.key;
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(parsed));
      }
    }
    const legacyKeys = [
      'geminiApiKey',
      'gemini-api-key',
      'gemini_api_key',
      'pawhealth-gemini-key',
      'pawhealth-api-key',
      'apiKey',
      'pawhealth-session-api-key'
    ];
    legacyKeys.forEach((k) => localStorage.removeItem(k));
  } catch (err) {
    // Non-fatal if in mock/test environment
  }
}
scrubApiKeyFromLocalStorage();

export function loadSettings() {
  scrubApiKeyFromLocalStorage();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      geminiApiKey: '', // Key is memory-only; never loaded from localStorage
      geminiModel: parsed.geminiModel || 'gemini-3.7-flash',
      proxyUrl: parsed.proxyUrl || '',
      cloudSyncEndpoint: parsed.cloudSyncEndpoint || '',
      cloudSyncAuthKey: parsed.cloudSyncAuthKey || '',
      lastSyncedAt: parsed.lastSyncedAt || null
    };
  } catch {
    return {
      geminiApiKey: '',
      geminiModel: 'gemini-3.7-flash',
      proxyUrl: '',
      cloudSyncEndpoint: '',
      cloudSyncAuthKey: '',
      lastSyncedAt: null
    };
  }
}

export function saveSettings(settings) {
  scrubApiKeyFromLocalStorage();
  // Only non-sensitive settings are persisted to localStorage.
  const toStore = {
    geminiModel: settings.geminiModel || 'gemini-3.7-flash',
    proxyUrl: settings.proxyUrl || '',
    cloudSyncEndpoint: settings.cloudSyncEndpoint || '',
    cloudSyncAuthKey: settings.cloudSyncAuthKey || '',
    lastSyncedAt: settings.lastSyncedAt || null
    // geminiApiKey is strictly never stored in localStorage
  };

  localStorage.setItem(SETTINGS_KEY, JSON.stringify(toStore));
}

// Cloud Backup / Export & Import
export function exportAllDataAsJSON() {
  return JSON.stringify({
    version: '2.2',
    exportedAt: new Date().toISOString(),
    pets: loadPets(),
    symptoms: loadSymptoms(),
    vetVisits: loadVetVisits(),
    appointments: loadAppointments(),
    weightLogs: loadWeightLogs(),
    appetiteLogs: loadAppetiteLogs(),
    reminders: loadReminders()
  }, null, 2);
}

// Automatic Recovery Snapshot & Rollback
export function createRecoverySnapshot(label = 'Pre-sync snapshot') {
  try {
    const snapshot = {
      timestamp: new Date().toISOString(),
      label,
      data: {
        pets: loadPets(),
        symptoms: loadSymptoms(),
        vetVisits: loadVetVisits(),
        appointments: loadAppointments(),
        weightLogs: loadWeightLogs(),
        appetiteLogs: loadAppetiteLogs(),
        reminders: loadReminders()
      }
    };
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
    return { success: true, timestamp: snapshot.timestamp };
  } catch (err) {
    console.error('Failed to create recovery snapshot', err);
    return { success: false, error: err.message };
  }
}

export function getRecoverySnapshotInfo() {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return { exists: false };
    const snapshot = JSON.parse(raw);
    const d = snapshot.data || {};
    return {
      exists: true,
      timestamp: snapshot.timestamp,
      label: snapshot.label,
      petCount: Object.keys(d.pets || {}).length,
      totalRecords: (d.symptoms?.length || 0) + (d.vetVisits?.length || 0) + (d.appointments?.length || 0) + (d.weightLogs?.length || 0)
    };
  } catch {
    return { exists: false };
  }
}

export function restoreRecoverySnapshot() {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) throw new Error('No recovery snapshot found.');
    const snapshot = JSON.parse(raw);
    const d = snapshot.data;
    if (!d || !d.pets) throw new Error('Corrupted snapshot data.');

    savePets(d.pets);
    if (Array.isArray(d.symptoms)) localStorage.setItem(SYMPTOMS_KEY, JSON.stringify(d.symptoms));
    if (Array.isArray(d.vetVisits)) localStorage.setItem(VET_VISITS_KEY, JSON.stringify(d.vetVisits));
    if (Array.isArray(d.appointments)) localStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(d.appointments));
    if (Array.isArray(d.weightLogs)) localStorage.setItem(WEIGHT_LOGS_KEY, JSON.stringify(d.weightLogs));
    if (Array.isArray(d.appetiteLogs)) localStorage.setItem(APPETITE_LOGS_KEY, JSON.stringify(d.appetiteLogs));
    if (d.reminders) saveAllReminders(d.reminders);

    return {
      success: true,
      timestamp: snapshot.timestamp,
      count: Object.keys(d.pets).length
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export function clearRecoverySnapshot() {
  localStorage.removeItem(SNAPSHOT_KEY);
}

// Smart Conflict Resolution & Multi-Device Merge
export function mergeDataWithConflictResolution(jsonString, strategy = 'smart-merge') {
  try {
    const incoming = JSON.parse(jsonString);
    if (!incoming.pets || typeof incoming.pets !== 'object') {
      throw new Error('Invalid backup file: Missing pet records.');
    }

    // 1. Always create a recovery snapshot before making any changes!
    createRecoverySnapshot(`Automatic snapshot before ${strategy} import`);

    // 2. Full Replace Strategy
    if (strategy === 'replace') {
      savePets(incoming.pets);
      if (Array.isArray(incoming.symptoms)) localStorage.setItem(SYMPTOMS_KEY, JSON.stringify(incoming.symptoms));
      if (Array.isArray(incoming.vetVisits)) localStorage.setItem(VET_VISITS_KEY, JSON.stringify(incoming.vetVisits));
      if (Array.isArray(incoming.appointments)) localStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(incoming.appointments));
      if (Array.isArray(incoming.weightLogs)) localStorage.setItem(WEIGHT_LOGS_KEY, JSON.stringify(incoming.weightLogs));
      if (Array.isArray(incoming.appetiteLogs)) localStorage.setItem(APPETITE_LOGS_KEY, JSON.stringify(incoming.appetiteLogs));
      if (incoming.reminders) saveAllReminders(incoming.reminders);
      return {
        success: true,
        strategy: 'replace',
        snapshotTaken: true,
        summary: { petsAdded: Object.keys(incoming.pets).length, conflictsResolved: 0 }
      };
    }

    // 3. Smart Merge / Keep Local Strategy
    const localPets = loadPets();
    const localSymptoms = loadSymptoms();
    const localVisits = loadVetVisits();
    const localAppointments = loadAppointments();
    const localWeights = loadWeightLogs();
    const localAppetite = loadAppetiteLogs();
    const localReminders = loadReminders();

    let petsAdded = 0;
    let petsMerged = 0;
    let conflictsResolved = 0;

    // Merge Pets
    const mergedPets = { ...localPets };
    Object.entries(incoming.pets).forEach(([id, incPet]) => {
      if (!mergedPets[id]) {
        mergedPets[id] = incPet;
        petsAdded++;
      } else if (strategy === 'smart-merge') {
        // Compare lastAnalysisDate timestamps: newer observation takes precedence for dynamic biometrics
        const localDate = new Date(mergedPets[id].lastAnalysisDate || 0).getTime();
        const incDate = new Date(incPet.lastAnalysisDate || 0).getTime();
        if (incDate > localDate) {
          mergedPets[id] = { ...mergedPets[id], ...incPet };
          conflictsResolved++;
        } else {
          // Keep local biometrics, but take any newly added fields
          mergedPets[id] = { ...incPet, ...mergedPets[id] };
        }
        petsMerged++;
      }
    });
    savePets(mergedPets);

    // Helper for merging list records by ID
    const mergeList = (localList, incomingList, dateField = 'date') => {
      if (!Array.isArray(incomingList)) return { list: localList, added: 0, resolved: 0 };
      const map = new Map(localList.map((item) => [item.id, item]));
      let added = 0;
      let resolved = 0;

      incomingList.forEach((incItem) => {
        if (!incItem.id) incItem.id = `gen-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
        if (!map.has(incItem.id)) {
          map.set(incItem.id, incItem);
          added++;
        } else if (strategy === 'smart-merge') {
          const localItem = map.get(incItem.id);
          const localTime = new Date(localItem[dateField] || 0).getTime();
          const incTime = new Date(incItem[dateField] || 0).getTime();
          if (incTime > localTime) {
            map.set(incItem.id, { ...localItem, ...incItem });
            resolved++;
          }
        }
      });

      return { list: Array.from(map.values()), added, resolved };
    };

    const symResult = mergeList(localSymptoms, incoming.symptoms);
    localStorage.setItem(SYMPTOMS_KEY, JSON.stringify(symResult.list));

    const visitResult = mergeList(localVisits, incoming.vetVisits);
    localStorage.setItem(VET_VISITS_KEY, JSON.stringify(visitResult.list));

    const aptResult = mergeList(localAppointments, incoming.appointments);
    localStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(aptResult.list));

    const weightResult = mergeList(localWeights, incoming.weightLogs);
    localStorage.setItem(WEIGHT_LOGS_KEY, JSON.stringify(weightResult.list));

    const appResult = mergeList(localAppetite, incoming.appetiteLogs);
    localStorage.setItem(APPETITE_LOGS_KEY, JSON.stringify(appResult.list));

    // Merge Reminders
    const incRem = incoming.reminders || {};
    const medResult = mergeList(localReminders.medications || [], incRem.medications || []);
    const vacResult = mergeList(localReminders.vaccinations || [], incRem.vaccinations || [], 'dateGiven');
    const dewResult = mergeList(localReminders.deworming || [], incRem.deworming || [], 'dateGiven');

    saveAllReminders({
      medications: medResult.list,
      vaccinations: vacResult.list,
      deworming: dewResult.list
    });

    const totalAdded = symResult.added + visitResult.added + aptResult.added + weightResult.added + appResult.added + medResult.added + vacResult.added + dewResult.added;
    const totalResolved = conflictsResolved + symResult.resolved + visitResult.resolved + aptResult.resolved;

    return {
      success: true,
      strategy,
      snapshotTaken: true,
      summary: {
        petsAdded,
        petsMerged,
        recordsAdded: totalAdded,
        conflictsResolved: totalResolved
      }
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export function importDataFromJSON(jsonString) {
  // Uses smart merge with automatic recovery snapshot
  return mergeDataWithConflictResolution(jsonString, 'smart-merge');
}

// Real HTTP Remote Cloud Sync (REST API / Webhooks, with optional E2E encrypted envelope; local-first by default)
export async function syncPushToRemoteCloud(endpointUrl, authKey = '', syncPassphrase = '') {
  if (!endpointUrl || !endpointUrl.trim()) {
    throw new Error('Cloud sync endpoint URL is required.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (authKey && authKey.trim()) {
      headers['Authorization'] = `Bearer ${authKey.trim()}`;
    }

    const rawPayload = exportAllDataAsJSON();
    const body = syncPassphrase && syncPassphrase.trim()
      ? await encryptSyncEnvelope(rawPayload, syncPassphrase)
      : rawPayload;
    const response = await fetch(endpointUrl.trim(), {
      method: 'POST',
      headers,
      body,
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Remote cloud returned HTTP ${response.status}: ${errText.slice(0, 140)}`);
    }

    const now = new Date().toISOString();
    const settings = loadSettings();
    saveSettings({ ...settings, lastSyncedAt: now, cloudSyncEndpoint: endpointUrl, cloudSyncAuthKey: authKey });

    return {
      success: true,
      timestamp: now,
      status: response.status
    };
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

export async function syncPullFromRemoteCloud(endpointUrl, authKey = '', strategy = 'smart-merge', syncPassphrase = '') {
  if (!endpointUrl || !endpointUrl.trim()) {
    throw new Error('Cloud sync endpoint URL is required.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const headers = {};
    if (authKey && authKey.trim()) {
      headers['Authorization'] = `Bearer ${authKey.trim()}`;
    }

    const response = await fetch(endpointUrl.trim(), {
      method: 'GET',
      headers,
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Remote cloud returned HTTP ${response.status}: ${errText.slice(0, 140)}`);
    }

    const rawText = await response.text();
    const text = await decryptSyncEnvelope(rawText, syncPassphrase);
    const mergeRes = mergeDataWithConflictResolution(text, strategy);

    if (mergeRes.success) {
      const now = new Date().toISOString();
      const settings = loadSettings();
      saveSettings({ ...settings, lastSyncedAt: now, cloudSyncEndpoint: endpointUrl, cloudSyncAuthKey: authKey });
    }

    return mergeRes;
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

const PHOTO_TIMELINE_KEY = 'pawhealth-photo-timeline';

export function loadPhotoTimeline(petId = null) {
  try {
    const raw = localStorage.getItem(nsKey(PHOTO_TIMELINE_KEY));
    const list = raw ? JSON.parse(raw) : [];
    return petId ? list.filter((p) => p.petId === petId) : list;
  } catch {
    return [];
  }
}

export function addPhotoSnapshot(entry) {
  const list = loadPhotoTimeline();
  const next = [{
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: getLocalDateString(),
    ...entry
  }, ...list];
  // Cap at 12 snapshots per pet to preserve localStorage quota
  const counts = {};
  const trimmed = next.filter((item) => {
    counts[item.petId] = (counts[item.petId] || 0) + 1;
    return counts[item.petId] <= 12;
  });
  localStorage.setItem(nsKey(PHOTO_TIMELINE_KEY), JSON.stringify(trimmed));
  return trimmed;
}

export function deletePhotoSnapshot(id) {
  const list = loadPhotoTimeline().filter((p) => p.id !== id);
  localStorage.setItem(nsKey(PHOTO_TIMELINE_KEY), JSON.stringify(list));
}

// Clear all PawHealth demo/user state and restore clean factory seed data
export function resetDemoData() {
  const keysToReset = [
    PETS_KEY,
    ACTIVE_PET_KEY,
    SYMPTOMS_KEY,
    VET_VISITS_KEY,
    WEIGHT_LOGS_KEY,
    APPETITE_LOGS_KEY,
    REMINDERS_KEY,
    APPOINTMENTS_KEY,
    SNAPSHOT_KEY,
    PHOTO_TIMELINE_KEY,
    'pawhealth-shared-tokens',
    'pawhealth-notified-date'
  ];
  keysToReset.forEach((k) => localStorage.removeItem(nsKey(k)));
  const pets = loadPets();
  setActivePetId('milo');
  return pets;
}
