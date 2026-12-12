// AES-GCM-256 Encrypted Veterinary Sharing & Revocation Management
import {
  loadPets,
  loadSymptoms,
  loadVetVisits,
  loadAppointments,
  loadWeightLogs,
  loadAppetiteLogs,
  loadReminders
} from './storage.js';

const SHARED_TOKENS_KEY = 'pawhealth-shared-tokens';

export function loadSharedTokens() {
  try {
    const raw = localStorage.getItem(SHARED_TOKENS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSharedTokens(tokens) {
  localStorage.setItem(SHARED_TOKENS_KEY, JSON.stringify(tokens));
}

export function revokeSharedToken(tokenId) {
  const tokens = loadSharedTokens();
  const token = tokens.find((t) => t.id === tokenId);
  if (token) {
    token.status = 'Revoked';
    token.revokedAt = new Date().toISOString();
    saveSharedTokens(tokens);
    return true;
  }
  return false;
}

export function isTokenRevoked(tokenId) {
  const tokens = loadSharedTokens();
  const token = tokens.find((t) => t.id === tokenId);
  return token ? token.status === 'Revoked' : false;
}

export function deleteSharedToken(tokenId) {
  const tokens = loadSharedTokens().filter((t) => t.id !== tokenId);
  saveSharedTokens(tokens);
}

// Generate an AES-GCM-256 encrypted, expiring consultation link
export async function generateEncryptedVetPayload(petId, options = {}) {
  const pets = loadPets();
  const pet = pets[petId];
  if (!pet) throw new Error('Pet profile not found.');

  const expiresInHours = options.expiresInHours || 72; // default 3 days
  const expiresAt = new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString();
  const tokenId = `tok-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;

  const clinicalData = {
    version: '3.0',
    tokenId,
    expiresAt,
    generatedAt: new Date().toISOString(),
    pet,
    symptoms: loadSymptoms(petId).slice(0, 15),
    vetVisits: loadVetVisits(petId).slice(0, 8),
    appointments: loadAppointments(petId).slice(0, 5),
    weightLogs: loadWeightLogs(petId).slice(0, 10),
    appetiteLogs: loadAppetiteLogs(petId).slice(0, 10),
    reminders: loadReminders(petId)
  };

  const plainText = JSON.stringify(clinicalData);
  const cryptoObj = globalThis.crypto || window.crypto;

  // Generate 256-bit AES-GCM Key
  const rawKey = cryptoObj.getRandomValues(new Uint8Array(32));
  const cryptoKey = await cryptoObj.subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  // Generate 12-byte initialization vector (IV)
  const iv = cryptoObj.getRandomValues(new Uint8Array(12));
  const encodedPlain = new TextEncoder().encode(plainText);
  const cipherBuffer = await cryptoObj.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    encodedPlain
  );

  const toBase64Url = (bytes) => {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };

  const ivB64 = toBase64Url(iv);
  const cipherB64 = toBase64Url(new Uint8Array(cipherBuffer));
  const keyB64 = toBase64Url(rawKey);

  // Record active token in owner's registry
  const tokens = loadSharedTokens();
  tokens.unshift({
    id: tokenId,
    petId,
    petName: pet.name,
    createdAt: new Date().toISOString(),
    expiresAt,
    expiresInHours,
    status: 'Active'
  });
  saveSharedTokens(tokens);

  return {
    tokenId,
    expiresAt,
    hashData: `${tokenId}.${ivB64}.${cipherB64}`,
    key: keyB64
  };
}

// Decrypt an AES-GCM-256 encrypted consultation payload
export async function decryptVetPayload(hashData, keyB64) {
  if (!hashData || !keyB64) {
    throw new Error('Invalid consultation link: Missing encrypted data or decryption key.');
  }

  const parts = hashData.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload format.');
  }

  const [tokenId, ivB64, cipherB64] = parts;

  // Check owner's local revocation registry if present on device
  if (isTokenRevoked(tokenId)) {
    throw new Error('Access revoked: This clinical report was revoked by the pet owner.');
  }

  const fromBase64Url = (str) => {
    let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  };

  const cryptoObj = globalThis.crypto || window.crypto;
  const rawKey = fromBase64Url(keyB64);
  const iv = fromBase64Url(ivB64);
  const cipherBytes = fromBase64Url(cipherB64);

  const cryptoKey = await cryptoObj.subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );

  const decryptedBuffer = await cryptoObj.subtle.decrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    cipherBytes
  );

  const plainJson = new TextDecoder().decode(decryptedBuffer);
  const data = JSON.parse(plainJson);

  // Expiration check
  if (data.expiresAt && new Date(data.expiresAt) < new Date()) {
    const expDate = new Date(data.expiresAt).toLocaleString();
    throw new Error(`This veterinary consultation link expired on ${expDate}. Please request a fresh link from the pet owner.`);
  }

  return data;
}

// Backward compatibility helper for legacy v2.1 unencrypted links
export function parseShareablePetPayload(hashString) {
  try {
    const jsonStr = decodeURIComponent(escape(atob(hashString)));
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

function bytesToB64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function b64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function derivePassphraseKey(passphrase, salt, usages) {
  const cryptoObj = globalThis.crypto || window.crypto;
  const keyMaterial = await cryptoObj.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return cryptoObj.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

// Optional E2E encrypted sync envelope (PBKDF2 + AES-GCM-256). Local-first remains the default.
export async function encryptSyncEnvelope(plainJson, passphrase) {
  if (!passphrase || !passphrase.trim()) {
    throw new Error('Sync passphrase is required for E2E encrypted sync.');
  }
  const cryptoObj = globalThis.crypto || window.crypto;
  const salt = cryptoObj.getRandomValues(new Uint8Array(16));
  const iv = cryptoObj.getRandomValues(new Uint8Array(12));
  const key = await derivePassphraseKey(passphrase.trim(), salt, ['encrypt']);
  const cipherBuffer = await cryptoObj.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plainJson)
  );
  return JSON.stringify({
    encrypted: true,
    alg: 'AES-GCM-256-PBKDF2',
    salt: bytesToB64(salt),
    iv: bytesToB64(iv),
    ciphertext: bytesToB64(new Uint8Array(cipherBuffer))
  });
}

export async function decryptSyncEnvelope(rawText, passphrase) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return rawText;
  }
  if (!parsed || !parsed.encrypted) return rawText;
  if (!passphrase || !passphrase.trim()) {
    throw new Error('Remote backup is E2E encrypted. Enter your sync passphrase to decrypt.');
  }
  const cryptoObj = globalThis.crypto || window.crypto;
  const salt = b64ToBytes(parsed.salt);
  const iv = b64ToBytes(parsed.iv);
  const cipherBytes = b64ToBytes(parsed.ciphertext);
  const key = await derivePassphraseKey(passphrase.trim(), salt, ['decrypt']);
  const plainBuffer = await cryptoObj.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
  return new TextDecoder().decode(plainBuffer);
}
