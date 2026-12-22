// Multi-User Local Account Database (IndexedDB + localStorage + PBKDF2-SHA256)
import { setActiveUserNamespace } from './storage.js';

const USERS_DB_KEY = 'pawhealth-users-db';
const SESSION_USER_KEY = 'pawhealth-active-user-id';
const IDB_NAME = 'PawHealthAuthDB';
const IDB_STORE = 'users';

function makeInitials(name) {
  const parts = String(name || 'User').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(name || 'HP').slice(0, 2).toUpperCase();
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password, saltHex) {
  const cryptoObj = globalThis.crypto || window.crypto;
  const keyMat = await cryptoObj.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = new Uint8Array(saltHex.match(/.{2}/g).map((h) => parseInt(h, 16)));
  const bits = await cryptoObj.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    keyMat,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

function openAuthIDB() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function mirrorUsersToIDB(users) {
  const db = await openAuthIDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.clear();
    users.forEach((u) => store.put(u));
  } catch {
    // Non-fatal in private browsing
  }
}

const DEFAULT_DEMO_USER = {
  id: 'user-harshika',
  name: 'Harshika',
  initials: 'HP',
  email: 'harshika@pawhealth.local',
  roleLabel: 'Pet parent',
  // Pre-hashed PBKDF2-SHA256 for 'pawhealth-demo' or verified lazily on demo login
  salt: '00112233445566778899aabbccddeeff',
  passwordHash: null,
  isDemo: true,
  createdAt: '2026-11-01T09:00:00Z'
};

function loadUsersRaw() {
  try {
    const raw = localStorage.getItem(USERS_DB_KEY);
    if (!raw) {
      const seed = [{ ...DEFAULT_DEMO_USER }];
      localStorage.setItem(USERS_DB_KEY, JSON.stringify(seed));
      mirrorUsersToIDB(seed);
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seed = [{ ...DEFAULT_DEMO_USER }];
      localStorage.setItem(USERS_DB_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return [{ ...DEFAULT_DEMO_USER }];
  }
}

function saveUsersRaw(users) {
  localStorage.setItem(USERS_DB_KEY, JSON.stringify(users));
  mirrorUsersToIDB(users);
}

export function listUsers() {
  return loadUsersRaw().map(({ id, name, initials, email, roleLabel, isDemo, createdAt }) => ({
    id,
    name,
    initials,
    email,
    roleLabel,
    isDemo: Boolean(isDemo),
    createdAt
  }));
}

export function getCurrentUser() {
  const users = loadUsersRaw();
  const activeId = localStorage.getItem(SESSION_USER_KEY) || 'user-harshika';
  if (activeId === '__signed_out__') return null;
  const found = users.find((u) => u.id === activeId) || users[0];
  return found ? {
    id: found.id,
    name: found.name,
    initials: found.initials,
    email: found.email,
    roleLabel: found.roleLabel,
    isDemo: Boolean(found.isDemo)
  } : null;
}

export async function registerUser({ name, email, password, roleLabel = 'Pet parent' }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');

  if (!cleanName) throw new Error('Name is required.');
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Valid email is required.');
  if (cleanPass.length < 6) throw new Error('Password must be at least 6 characters.');

  const users = loadUsersRaw();
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('An account with this email already exists.');
  }

  const cryptoObj = globalThis.crypto || window.crypto;
  const saltHex = bytesToHex(cryptoObj.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(cleanPass, saltHex);

  const user = {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    initials: makeInitials(cleanName),
    email: cleanEmail,
    roleLabel: String(roleLabel || 'Pet parent').trim() || 'Pet parent',
    salt: saltHex,
    passwordHash,
    isDemo: false,
    createdAt: new Date().toISOString()
  };

  users.push(user);
  saveUsersRaw(users);
  setActiveUserNamespace(user.id);
  return getCurrentUser();
}

export async function loginUser({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');
  const users = loadUsersRaw();
  const user = users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!user) throw new Error('No account found with that email.');

  if (user.isDemo && user.passwordHash === null) {
    if (cleanPass !== 'pawhealth-demo') {
      throw new Error('Invalid password (demo password is pawhealth-demo).');
    }
  } else {
    const computed = await hashPassword(cleanPass, user.salt);
    if (computed !== user.passwordHash) {
      throw new Error('Incorrect password.');
    }
  }

  setActiveUserNamespace(user.id);
  return getCurrentUser();
}

export function logoutUser() {
  localStorage.setItem(SESSION_USER_KEY, '__signed_out__');
  return null;
}

export function switchActiveUserDirect(userId) {
  const users = loadUsersRaw();
  const target = users.find((u) => u.id === userId);
  if (!target) return null;
  setActiveUserNamespace(target.id);
  return getCurrentUser();
}

export class AccountManager {
  constructor(showToast, onSessionChanged) {
    this.showToast = showToast;
    this.onSessionChanged = onSessionChanged;

    this.modal = document.querySelector('#account-modal');
    this.userRowBtn = document.querySelector('.user-row');
    this.loginForm = document.querySelector('#account-login-form');
    this.signupForm = document.querySelector('#account-signup-form');
    this.usersListEl = document.querySelector('#account-users-list');
    this.currentCardEl = document.querySelector('#account-current-summary');
    this.btnLogout = document.querySelector('#btn-account-logout');

    this.initEventListeners();
    this.renderProfileChrome();
  }

  initEventListeners() {
    if (this.userRowBtn) {
      this.userRowBtn.addEventListener('click', () => this.openModal());
    }
    document.querySelectorAll('[data-open-account]').forEach((el) => {
      el.addEventListener('click', () => this.openModal());
    });
    document.querySelectorAll('[data-close-account]').forEach((el) => {
      el.addEventListener('click', () => this.closeModal());
    });
    if (this.modal) {
      this.modal.addEventListener('click', (e) => {
        if (e.target === this.modal) this.closeModal();
      });
    }

    document.querySelectorAll('[data-account-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.accountTab));
    });

    if (this.loginForm) {
      this.loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.querySelector('#login-email')?.value;
        const password = document.querySelector('#login-password')?.value;
        try {
          const user = await loginUser({ email, password });
          this.loginForm.reset();
          this.renderProfileChrome();
          this.renderModal();
          this.closeModal();
          if (this.onSessionChanged) this.onSessionChanged(user);
          this.showToast(`Signed in as ${user.name}`);
        } catch (err) {
          this.showToast(err.message);
        }
      });
    }

    if (this.signupForm) {
      this.signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.querySelector('#signup-name')?.value;
        const email = document.querySelector('#signup-email')?.value;
        const password = document.querySelector('#signup-password')?.value;
        const roleLabel = document.querySelector('#signup-role')?.value || 'Pet parent';
        try {
          const user = await registerUser({ name, email, password, roleLabel });
          this.signupForm.reset();
          this.renderProfileChrome();
          this.renderModal();
          this.closeModal();
          if (this.onSessionChanged) this.onSessionChanged(user);
          this.showToast(`Account created — welcome, ${user.name}!`);
        } catch (err) {
          this.showToast(err.message);
        }
      });
    }

    if (this.btnLogout) {
      this.btnLogout.addEventListener('click', () => {
        logoutUser();
        this.renderProfileChrome();
        this.renderModal();
        this.showToast('Signed out. Select or sign into an account.');
      });
    }
  }

  switchTab(tab) {
    document.querySelectorAll('[data-account-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.accountTab === tab);
    });
    const loginView = document.querySelector('#account-login-view');
    const signupView = document.querySelector('#account-signup-view');
    if (loginView) loginView.hidden = tab !== 'login';
    if (signupView) signupView.hidden = tab !== 'signup';
  }

  openModal() {
    if (!this.modal) return;
    this.renderModal();
    this.modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  closeModal() {
    if (!this.modal) return;
    this.modal.hidden = true;
    document.body.style.overflow = '';
  }

  renderProfileChrome() {
    const user = getCurrentUser();
    const avatarEl = document.querySelector('.user-row .user-avatar');
    const nameEl = document.querySelector('.user-row strong');
    const roleEl = document.querySelector('.user-row small');
    const greetingEl = document.querySelector('[data-user-greeting]');

    if (user) {
      if (avatarEl) avatarEl.textContent = user.initials;
      if (nameEl) nameEl.textContent = user.name;
      if (roleEl) roleEl.textContent = user.roleLabel;
      if (greetingEl) greetingEl.textContent = `Good morning, ${user.name}!`;
    } else {
      if (avatarEl) avatarEl.textContent = '?';
      if (nameEl) nameEl.textContent = 'Sign in';
      if (roleEl) roleEl.textContent = 'Guest session';
      if (greetingEl) greetingEl.textContent = 'Welcome to PawHealth!';
    }
  }

  renderModal() {
    const current = getCurrentUser();
    const users = listUsers();

    if (this.currentCardEl) {
      this.currentCardEl.textContent = current
        ? `Signed in as ${current.name} (${current.email}) · ${current.roleLabel}`
        : 'Currently signed out. Sign in below or create a new account.';
    }
    if (this.btnLogout) {
      this.btnLogout.hidden = !current;
    }

    if (this.usersListEl) {
      this.usersListEl.textContent = '';
      users.forEach((u) => {
        const row = document.createElement('div');
        row.className = 'household-member-row';
        const info = document.createElement('div');
        const strong = document.createElement('strong');
        strong.textContent = `${u.name} (${u.initials})`;
        const small = document.createElement('small');
        small.textContent = ` · ${u.email} · ${u.roleLabel}`;
        info.append(strong, small);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dash-action-btn';
        const isCurrent = current && current.id === u.id;
        btn.textContent = isCurrent ? 'Active' : 'Switch';
        btn.disabled = isCurrent;
        btn.addEventListener('click', () => {
          const switched = switchActiveUserDirect(u.id);
          this.renderProfileChrome();
          this.renderModal();
          if (this.onSessionChanged) this.onSessionChanged(switched);
          this.showToast(`Switched to ${switched.name}`);
        });

        row.append(info, btn);
        this.usersListEl.appendChild(row);
      });
    }
  }
}
