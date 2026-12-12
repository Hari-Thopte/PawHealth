// Multi-Pet Household & Role-Based Family Sharing Module
import { loadPets, savePets, setActivePetId, getDueAlerts } from './storage.js';

const HOUSEHOLD_KEY = 'pawhealth-household';

export const ROLE_PERMISSIONS = {
  Owner: {
    canLog: true,
    canScan: true,
    canManagePets: true,
    canShare: true,
    canResetDemo: true,
    label: 'Full Access (Manage pets, share, log & scan)'
  },
  Caregiver: {
    canLog: true,
    canScan: true,
    canManagePets: false,
    canShare: false,
    canResetDemo: false,
    label: 'Caregiver (Log symptoms/meds & run scans; no delete/reset)'
  },
  'Read-Only': {
    canLog: false,
    canScan: false,
    canManagePets: false,
    canShare: false,
    canResetDemo: false,
    label: 'Read-Only (View dashboard, growth & timelines only)'
  }
};

function defaultHousehold() {
  return {
    householdName: 'My Pet Household',
    activeMemberId: 'member-owner',
    members: [
      { id: 'member-owner', name: 'Primary Owner', role: 'Owner', addedAt: '2026-11-01T09:00:00Z' },
      { id: 'member-caregiver', name: 'Family Caregiver', role: 'Caregiver', addedAt: '2026-11-05T10:00:00Z' }
    ]
  };
}

export function loadHousehold() {
  try {
    const raw = localStorage.getItem(HOUSEHOLD_KEY);
    if (!raw) {
      const def = defaultHousehold();
      saveHousehold(def);
      return def;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.members) || parsed.members.length === 0) {
      const def = defaultHousehold();
      saveHousehold(def);
      return def;
    }
    return parsed;
  } catch {
    return defaultHousehold();
  }
}

export function saveHousehold(data) {
  localStorage.setItem(HOUSEHOLD_KEY, JSON.stringify(data));
}

export function resetHousehold() {
  localStorage.removeItem(HOUSEHOLD_KEY);
  return loadHousehold();
}

export function getActiveMember() {
  const hh = loadHousehold();
  return hh.members.find((m) => m.id === hh.activeMemberId) || hh.members[0];
}

export function getActiveRolePermissions() {
  const member = getActiveMember();
  return {
    member,
    ...(ROLE_PERMISSIONS[member?.role] || ROLE_PERMISSIONS.Owner)
  };
}

export function canPerformAction(permissionKey) {
  const perms = getActiveRolePermissions();
  return Boolean(perms[permissionKey]);
}

export function assertCanPerform(permissionKey, showToastFn = null, customMessage = '') {
  if (canPerformAction(permissionKey)) return true;
  if (showToastFn) {
    showToastFn(customMessage || 'View-only family role: editing is disabled.');
  }
  return false;
}

export function setActiveMember(memberId) {
  const hh = loadHousehold();
  if (!hh.members.some((m) => m.id === memberId)) return null;
  hh.activeMemberId = memberId;
  saveHousehold(hh);
  return getActiveMember();
}

export function addFamilyMember(name, role = 'Caregiver') {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Member name is required.');
  const validRole = ROLE_PERMISSIONS[role] ? role : 'Caregiver';
  const hh = loadHousehold();
  const member = {
    id: `member-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    role: validRole,
    addedAt: new Date().toISOString()
  };
  hh.members.push(member);
  saveHousehold(hh);
  return member;
}

export function updateFamilyMemberRole(memberId, role) {
  if (!ROLE_PERMISSIONS[role]) return false;
  const hh = loadHousehold();
  const target = hh.members.find((m) => m.id === memberId);
  if (!target) return false;
  // Prevent locking out the last Owner
  if (target.role === 'Owner' && role !== 'Owner') {
    const ownerCount = hh.members.filter((m) => m.role === 'Owner').length;
    if (ownerCount <= 1) throw new Error('At least one Owner is required in the household.');
  }
  target.role = role;
  saveHousehold(hh);
  return true;
}

export function removeFamilyMember(memberId) {
  const hh = loadHousehold();
  const target = hh.members.find((m) => m.id === memberId);
  if (!target) return false;
  if (target.role === 'Owner' && hh.members.filter((m) => m.role === 'Owner').length <= 1) {
    throw new Error('Cannot remove the last Owner.');
  }
  hh.members = hh.members.filter((m) => m.id !== memberId);
  if (hh.activeMemberId === memberId) {
    hh.activeMemberId = hh.members[0]?.id || 'member-owner';
  }
  saveHousehold(hh);
  return true;
}

export function getHouseholdSummary() {
  const pets = Object.values(loadPets());
  return pets.map((pet) => {
    const alerts = getDueAlerts(pet.id);
    return {
      id: pet.id,
      name: pet.name,
      species: pet.species,
      breedDisplay: pet.breedDisplay || pet.breed,
      art: pet.art || (pet.species === 'Cat' ? '🐈' : '🐕'),
      weight: pet.weight,
      pain: pet.pain,
      risk: pet.risk,
      alertCount: alerts.length,
      urgentCount: alerts.filter((a) => a.severity === 'overdue' || a.severity === 'urgent').length
    };
  });
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  let s = b64.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function generateFamilyInvitePayload(memberId) {
  const hh = loadHousehold();
  const member = hh.members.find((m) => m.id === memberId) || getActiveMember();
  const payload = {
    v: 1,
    householdName: hh.householdName,
    member,
    pets: loadPets()
  };
  return toBase64Url(JSON.stringify(payload));
}

export function applyFamilyInviteHash(hashStr) {
  if (!hashStr || !hashStr.includes('family=')) return null;
  try {
    const raw = hashStr.split('family=')[1].split('&')[0];
    const parsed = JSON.parse(fromBase64Url(raw));
    if (!parsed || !parsed.member || !ROLE_PERMISSIONS[parsed.member.role]) return null;
    const hh = loadHousehold();
    hh.householdName = parsed.householdName || hh.householdName;
    const existing = hh.members.find((m) => m.id === parsed.member.id);
    if (!existing) hh.members.push(parsed.member);
    else existing.role = parsed.member.role;
    hh.activeMemberId = parsed.member.id;
    saveHousehold(hh);
    if (parsed.pets && Object.keys(parsed.pets).length > 0) {
      savePets(parsed.pets);
    }
    return parsed.member;
  } catch {
    return null;
  }
}

export class HouseholdManager {
  constructor(state, showToast, onPetSelected, onHouseholdChanged) {
    this.state = state;
    this.showToast = showToast;
    this.onPetSelected = onPetSelected;
    this.onHouseholdChanged = onHouseholdChanged;

    this.modal = document.querySelector('#household-modal');
    this.rosterContainer = document.querySelector('#household-pets-roster');
    this.membersContainer = document.querySelector('#household-members-list');
    this.addForm = document.querySelector('#household-add-member-form');
    this.inviteOut = document.querySelector('#household-invite-output');

    this.initEventListeners();
    this.checkFamilyHashOnLoad();
    this.applyRolePermissionsToUI();
  }

  initEventListeners() {
    document.querySelectorAll('[data-open-household]').forEach((el) => {
      el.addEventListener('click', () => this.openModal());
    });
    document.querySelectorAll('[data-close-household]').forEach((el) => {
      el.addEventListener('click', () => this.closeModal());
    });
    if (this.modal) {
      this.modal.addEventListener('click', (e) => {
        if (e.target === this.modal) this.closeModal();
      });
    }
    if (this.addForm) {
      this.addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!canPerformAction('canManagePets')) {
          this.showToast('Only Household Owners can add family members.');
          return;
        }
        const nameInput = this.addForm.querySelector('#household-member-name');
        const roleSelect = this.addForm.querySelector('#household-member-role');
        try {
          const added = addFamilyMember(nameInput?.value, roleSelect?.value);
          if (nameInput) nameInput.value = '';
          this.renderModal();
          this.showToast(`Added ${added.name} (${added.role})`);
        } catch (err) {
          this.showToast(err.message);
        }
      });
    }
  }

  checkFamilyHashOnLoad() {
    if (typeof window === 'undefined' || !window.location.hash.includes('family=')) return;
    const joined = applyFamilyInviteHash(window.location.hash);
    if (joined) {
      this.applyRolePermissionsToUI();
      this.showToast(`Joined household as ${joined.name} (${joined.role})`);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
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

  applyRolePermissionsToUI() {
    const perms = getActiveRolePermissions();
    document.querySelectorAll('[data-role-badge]').forEach((el) => {
      el.textContent = `${perms.member?.name || 'Owner'} · ${perms.member?.role || 'Owner'}`;
    });

    const toggleControl = (selector, allowed, reason) => {
      document.querySelectorAll(selector).forEach((el) => {
        el.disabled = !allowed;
        el.classList.toggle('role-locked', !allowed);
        if (!allowed) {
          el.dataset.originalTitle = el.dataset.originalTitle || el.title || '';
          el.title = reason;
        } else if (el.dataset.originalTitle !== undefined) {
          el.title = el.dataset.originalTitle;
        }
      });
    };

    toggleControl('[data-open-add-pet], [data-open-edit-pet]', perms.canManagePets, 'Owner role required to manage pets');
    toggleControl('[data-reset-demo]', perms.canResetDemo, 'Owner role required to reset demo data');
    toggleControl('[data-open-share]', perms.canShare, 'Owner role required to share vet links');
    toggleControl('[data-open-scan]', perms.canScan, 'Read-Only role cannot run new scans');
    toggleControl(
      '#add-symptom-form button[type="submit"], #add-vet-form button[type="submit"], #add-weight-form button[type="submit"], #add-appetite-form button[type="submit"], #add-apt-form button[type="submit"], #add-med-form button[type="submit"], #add-vac-form button[type="submit"], #add-dew-form button[type="submit"], #growth-quick-add-form button[type="submit"], #btn-save-emergency, #btn-import-backup, #btn-cloud-push, #btn-cloud-pull, #btn-rollback-snapshot',
      perms.canLog,
      'Read-Only role: editing and syncing are disabled'
    );

    const roleBanner = document.querySelector('[data-role-banner]');
    if (roleBanner) {
      roleBanner.hidden = perms.canLog;
      if (!perms.canLog) {
        roleBanner.textContent = `🔒 View-Only Mode (${perms.member?.name || 'Guest'}): Logging, editing, and scanning are disabled.`;
      }
    }
  }

  renderModal() {
    const hh = loadHousehold();
    const perms = getActiveRolePermissions();

    const descEl = document.querySelector('[data-household-role-summary]');
    if (descEl) {
      descEl.textContent = `Active: ${perms.member?.name} (${perms.member?.role}) — ${perms.label}`;
    }

    if (this.rosterContainer) {
      this.rosterContainer.textContent = '';
      const summary = getHouseholdSummary();
      summary.forEach((p) => {
        const card = document.createElement('div');
        card.className = `household-pet-card ${p.id === this.state.activePet ? 'is-active' : ''}`;

        const top = document.createElement('div');
        top.className = 'household-pet-top';
        const title = document.createElement('strong');
        title.textContent = `${p.art} ${p.name}`;
        const badge = document.createElement('span');
        badge.className = `badge-pill ${p.urgentCount > 0 ? 'badge-moderate' : 'badge-mild'}`;
        badge.textContent = p.alertCount > 0 ? `${p.alertCount} alert${p.alertCount > 1 ? 's' : ''}` : 'All clear';
        top.append(title, badge);

        const meta = document.createElement('div');
        meta.className = 'household-pet-meta';
        meta.textContent = `${p.breedDisplay} · ${p.weight} kg · Pain ${p.pain}% · Risk ${p.risk}%`;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dash-action-btn';
        btn.textContent = p.id === this.state.activePet ? 'Active Pet' : 'Switch to Pet';
        btn.disabled = p.id === this.state.activePet;
        btn.addEventListener('click', () => {
          setActivePetId(p.id);
          if (this.onPetSelected) this.onPetSelected(p.id);
          this.renderModal();
        });

        card.append(top, meta, btn);
        this.rosterContainer.appendChild(card);
      });
    }

    if (this.membersContainer) {
      this.membersContainer.textContent = '';
      hh.members.forEach((m) => {
        const row = document.createElement('div');
        row.className = `household-member-row ${m.id === hh.activeMemberId ? 'is-active' : ''}`;

        const info = document.createElement('div');
        const nameEl = document.createElement('strong');
        nameEl.textContent = m.name;
        const roleEl = document.createElement('small');
        roleEl.textContent = ` · ${m.role}${m.id === hh.activeMemberId ? ' (You)' : ''}`;
        info.append(nameEl, roleEl);

        const actions = document.createElement('div');
        actions.className = 'household-member-actions';

        const switchBtn = document.createElement('button');
        switchBtn.type = 'button';
        switchBtn.className = 'dash-action-btn';
        switchBtn.textContent = m.id === hh.activeMemberId ? 'Active' : 'Use Role';
        switchBtn.disabled = m.id === hh.activeMemberId;
        switchBtn.addEventListener('click', () => {
          setActiveMember(m.id);
          this.applyRolePermissionsToUI();
          this.renderModal();
          if (this.onHouseholdChanged) this.onHouseholdChanged();
          this.showToast(`Switched active role to ${m.name} (${m.role})`);
        });

        const inviteBtn = document.createElement('button');
        inviteBtn.type = 'button';
        inviteBtn.className = 'dash-action-btn';
        inviteBtn.textContent = 'Copy Invite';
        inviteBtn.disabled = !perms.canManagePets;
        inviteBtn.addEventListener('click', async () => {
          const token = generateFamilyInvitePayload(m.id);
          const url = `${window.location.origin}${window.location.pathname}#family=${token}`;
          if (this.inviteOut) {
            this.inviteOut.hidden = false;
            this.inviteOut.value = url;
          }
          try {
            await navigator.clipboard.writeText(url);
            this.showToast(`Copied ${m.role} family invite link`);
          } catch {
            this.showToast(`Generated ${m.role} invite link below`);
          }
        });

        const roleSelect = document.createElement('select');
        roleSelect.className = 'retro-input';
        roleSelect.style.padding = '4px 6px';
        roleSelect.style.fontSize = '0.78rem';
        roleSelect.disabled = !perms.canManagePets;
        ['Owner', 'Caregiver', 'Read-Only'].forEach((r) => {
          const opt = document.createElement('option');
          opt.value = r;
          opt.textContent = r;
          opt.selected = m.role === r;
          roleSelect.appendChild(opt);
        });
        roleSelect.addEventListener('change', () => {
          try {
            updateFamilyMemberRole(m.id, roleSelect.value);
            this.applyRolePermissionsToUI();
            this.renderModal();
            this.showToast(`Updated ${m.name} to ${roleSelect.value}`);
          } catch (err) {
            roleSelect.value = m.role;
            this.showToast(err.message);
          }
        });

        actions.append(switchBtn, roleSelect, inviteBtn);
        row.append(info, actions);
        this.membersContainer.appendChild(row);
      });
    }
  }
}
