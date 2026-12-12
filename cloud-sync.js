// Cloud Sync, Conflict Resolution & Shareable Vet Link Module
import {
  exportAllDataAsJSON,
  importDataFromJSON,
  mergeDataWithConflictResolution,
  createRecoverySnapshot,
  getRecoverySnapshotInfo,
  restoreRecoverySnapshot,
  parseShareablePetPayload,
  generateEncryptedVetPayload,
  decryptVetPayload,
  loadSharedTokens,
  revokeSharedToken,
  syncPushToRemoteCloud,
  syncPullFromRemoteCloud,
  getLocalDateString,
  escapeHTML,
  loadPets,
  loadSettings,
  saveSettings,
  encryptSyncEnvelope,
  decryptSyncEnvelope
} from './storage.js';
import { assertCanPerform } from './household.js';

export class CloudSyncManager {
  constructor(state, showToast, onDataRestored) {
    this.state = state;
    this.showToast = showToast;
    this.onDataRestored = onDataRestored;

    this.cloudModal = document.querySelector('#cloud-modal');
    this.shareModal = document.querySelector('#share-modal');
    this.vetViewModal = document.querySelector('#vet-view-modal');

    this.initEventListeners();
    this.checkUrlForShareableLink();
  }

  initEventListeners() {
    // Open Cloud Modal
    document.querySelectorAll('[data-open-cloud]').forEach((el) => {
      el.addEventListener('click', () => this.openCloudModal());
    });
    document.querySelectorAll('[data-close-cloud-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeCloudModal());
    });

    // Open Shareable Link Modal
    document.querySelectorAll('[data-open-share]').forEach((el) => {
      el.addEventListener('click', () => this.openShareModal());
    });
    document.querySelectorAll('[data-close-share-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeShareModal());
    });
    document.querySelectorAll('[data-close-vet-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeVetModal());
    });

    // Real Remote HTTP Cloud Sync - Push
    const btnCloudPush = document.querySelector('#btn-cloud-push');
    if (btnCloudPush) {
      btnCloudPush.addEventListener('click', () => this.handleRemoteCloudPush());
    }

    // Real Remote HTTP Cloud Sync - Pull
    const btnCloudPull = document.querySelector('#btn-cloud-pull');
    if (btnCloudPull) {
      btnCloudPull.addEventListener('click', () => this.handleRemoteCloudPull());
    }

    // Expiration selector change inside Share Modal
    const expirySelect = document.querySelector('#share-expiry-select');
    if (expirySelect) {
      expirySelect.addEventListener('change', () => this.generateAndDisplayShareLink());
    }

    // Export JSON Backup
    const btnExport = document.querySelector('#btn-export-backup');
    if (btnExport) {
      btnExport.addEventListener('click', () => this.exportBackup());
    }

    // Import JSON Backup File
    const fileImportInput = document.querySelector('#import-file-input');
    const btnImport = document.querySelector('#btn-import-backup');
    if (btnImport && fileImportInput) {
      btnImport.addEventListener('click', () => fileImportInput.click());
      fileImportInput.addEventListener('change', (e) => this.handleImportFile(e));
    }

    // Rollback Snapshot Button
    const btnRollback = document.querySelector('#btn-rollback-snapshot');
    if (btnRollback) {
      btnRollback.addEventListener('click', () => this.handleRollback());
    }

    // Run Conflict Resolution Diagnostics
    const btnDiagnostics = document.querySelector('#btn-run-conflict-diag');
    if (btnDiagnostics) {
      btnDiagnostics.addEventListener('click', () => this.runConflictDiagnostics());
    }

    // Copy Shareable Link
    const btnCopyShare = document.querySelector('#btn-copy-share-link');
    if (btnCopyShare) {
      btnCopyShare.addEventListener('click', () => this.copyShareableLink());
    }
  }

  openCloudModal() {
    if (!this.cloudModal) return;
    this.cloudModal.hidden = false;
    document.body.style.overflow = 'hidden';

    const settings = loadSettings();
    const endpointInput = document.querySelector('#cloud-sync-endpoint');
    if (endpointInput) endpointInput.value = settings.cloudSyncEndpoint || '';

    const tokenInput = document.querySelector('#cloud-sync-token');
    if (tokenInput) tokenInput.value = settings.cloudSyncAuthKey || '';

    const lastSyncEl = document.querySelector('#cloud-last-synced');
    if (lastSyncEl) {
      lastSyncEl.textContent = settings.lastSyncedAt
        ? new Date(settings.lastSyncedAt).toLocaleString()
        : 'Never synced';
    }

    this.updateSnapshotStatus();
  }

  async handleRemoteCloudPush() {
    if (!assertCanPerform('canLog', this.showToast, 'View-only family role cannot push to cloud sync.')) return;
    const endpointInput = document.querySelector('#cloud-sync-endpoint');
    const tokenInput = document.querySelector('#cloud-sync-token');
    const passInput = document.querySelector('#cloud-sync-passphrase');
    const statusEl = document.querySelector('#cloud-sync-status-badge');
    const pushBtn = document.querySelector('#btn-cloud-push');

    const endpoint = endpointInput ? endpointInput.value.trim() : '';
    const authKey = tokenInput ? tokenInput.value.trim() : '';
    const syncPassphrase = passInput ? passInput.value.trim() : '';

    if (!endpoint) {
      alert('Please enter a remote synchronization endpoint URL (e.g., https://api.yourclinic.com/sync).');
      if (endpointInput) endpointInput.focus();
      return;
    }

    // Persist settings
    saveSettings({
      ...loadSettings(),
      cloudSyncEndpoint: endpoint,
      cloudSyncAuthKey: authKey
    });

    if (pushBtn) {
      pushBtn.disabled = true;
      pushBtn.textContent = 'Uploading to Cloud...';
    }
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = 'Pushing records to remote endpoint...';
      statusEl.style.color = 'var(--ink-soft)';
    }

    try {
      const res = await syncPushToRemoteCloud(endpoint, authKey, syncPassphrase);
      if (res.success) {
        this.showToast('Successfully synchronized local records to cloud endpoint');
        if (statusEl) {
          statusEl.textContent = `✓ Upload complete: ${res.petCount} pets, ${res.totalRecords} records synced at ${new Date(res.timestamp).toLocaleTimeString()}`;
          statusEl.style.color = 'var(--green)';
        }
        const lastSyncEl = document.querySelector('#cloud-last-synced');
        if (lastSyncEl) lastSyncEl.textContent = new Date(res.timestamp).toLocaleString();
      } else {
        alert('Cloud sync failed: ' + res.error);
        if (statusEl) {
          statusEl.textContent = `✗ Sync failed: ${res.error}`;
          statusEl.style.color = 'var(--red)';
        }
      }
    } catch (err) {
      alert('Network error during cloud sync: ' + err.message);
      if (statusEl) {
        statusEl.textContent = `✗ Network error: ${err.message}`;
        statusEl.style.color = 'var(--red)';
      }
    } finally {
      if (pushBtn) {
        pushBtn.disabled = false;
        pushBtn.textContent = '☁️ Push to Cloud';
      }
    }
  }

  async handleRemoteCloudPull() {
    if (!assertCanPerform('canLog', this.showToast, 'View-only family role cannot pull/merge cloud sync.')) return;
    const endpointInput = document.querySelector('#cloud-sync-endpoint');
    const tokenInput = document.querySelector('#cloud-sync-token');
    const passInput = document.querySelector('#cloud-sync-passphrase');
    const strategySelect = document.querySelector('#import-strategy-select');
    const statusEl = document.querySelector('#cloud-sync-status-badge');
    const pullBtn = document.querySelector('#btn-cloud-pull');

    const endpoint = endpointInput ? endpointInput.value.trim() : '';
    const authKey = tokenInput ? tokenInput.value.trim() : '';
    const syncPassphrase = passInput ? passInput.value.trim() : '';
    const strategy = strategySelect ? strategySelect.value : 'smart-merge';

    if (!endpoint) {
      alert('Please enter a remote synchronization endpoint URL.');
      if (endpointInput) endpointInput.focus();
      return;
    }

    saveSettings({
      ...loadSettings(),
      cloudSyncEndpoint: endpoint,
      cloudSyncAuthKey: authKey
    });

    if (pullBtn) {
      pullBtn.disabled = true;
      pullBtn.textContent = 'Downloading...';
    }
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = 'Fetching latest data from remote cloud...';
      statusEl.style.color = 'var(--ink-soft)';
    }

    try {
      const res = await syncPullFromRemoteCloud(endpoint, authKey, strategy, syncPassphrase);
      if (res.success) {
        const sum = res.summary;
        const msg = `Cloud pull successful! Added ${sum.recordsAdded} records, resolved ${sum.conflictsResolved} conflicts.`;
        this.showToast(msg);

        if (statusEl) {
          statusEl.textContent = `✓ Pulled & Merged: ${sum.recordsAdded} records updated (${new Date(res.timestamp).toLocaleTimeString()})`;
          statusEl.style.color = 'var(--green)';
        }
        const lastSyncEl = document.querySelector('#cloud-last-synced');
        if (lastSyncEl) lastSyncEl.textContent = new Date(res.timestamp).toLocaleString();

        this.updateSnapshotStatus();
        if (this.onDataRestored) this.onDataRestored();
      } else {
        alert('Cloud pull failed: ' + res.error);
        if (statusEl) {
          statusEl.textContent = `✗ Pull failed: ${res.error}`;
          statusEl.style.color = 'var(--red)';
        }
      }
    } catch (err) {
      alert('Network error during cloud pull: ' + err.message);
      if (statusEl) {
        statusEl.textContent = `✗ Network error: ${err.message}`;
        statusEl.style.color = 'var(--red)';
      }
    } finally {
      if (pullBtn) {
        pullBtn.disabled = false;
        pullBtn.textContent = '📥 Pull from Cloud';
      }
    }
  }

  updateSnapshotStatus() {
    const snapshotEl = document.querySelector('#cloud-snapshot-status');
    const rollbackBtn = document.querySelector('#btn-rollback-snapshot');
    const info = getRecoverySnapshotInfo();

    if (snapshotEl) {
      if (info.exists) {
        snapshotEl.textContent = `Snapshot available: ${new Date(info.timestamp).toLocaleTimeString()} (${info.label || 'Auto'}) · ${info.petCount} pets, ${info.totalRecords} records`;
        if (rollbackBtn) rollbackBtn.disabled = false;
      } else {
        snapshotEl.textContent = 'No snapshot saved yet (one is automatically captured before imports and cloud syncs).';
        if (rollbackBtn) rollbackBtn.disabled = true;
      }
    }
  }

  closeCloudModal() {
    if (this.cloudModal) this.cloudModal.hidden = true;
    document.body.style.overflow = '';
  }

  async openShareModal() {
    if (!this.shareModal) return;
    this.shareModal.hidden = false;
    document.body.style.overflow = 'hidden';

    const pets = loadPets();
    const currentPet = pets[this.state.activePet];
    const petLabel = document.querySelector('[data-share-pet-label]');
    if (petLabel && currentPet) petLabel.textContent = currentPet.name;

    await this.generateAndDisplayShareLink();
    this.renderActiveTokensTable();
  }

  async generateAndDisplayShareLink() {
    const linkInput = document.querySelector('#shareable-link-input');
    const expirySelect = document.querySelector('#share-expiry-select');
    const expiryHours = parseInt(expirySelect?.value, 10) || 72;

    if (linkInput) {
      linkInput.value = 'Generating AES-GCM-256 encrypted consultation payload...';
    }

    try {
      const enc = await generateEncryptedVetPayload(this.state.activePet, {
        expiresInHours: expiryHours
      });

      if (linkInput) {
        // Zero-knowledge URL structure: RFC 3986 URL hash fragment is never sent to the host server
        const baseUrl = window.location.origin + window.location.pathname;
        linkInput.value = `${baseUrl}#vet-connect=${enc.hashData}&k=${enc.key}`;
      }

      const expiryNote = document.querySelector('#share-expiry-note');
      if (expiryNote) {
        expiryNote.textContent = `Expires on ${new Date(enc.expiresAt).toLocaleDateString()} at ${new Date(enc.expiresAt).toLocaleTimeString()}`;
      }

      this.renderActiveTokensTable();
    } catch (err) {
      console.error('Failed to generate encrypted link:', err);
      if (linkInput) linkInput.value = 'Error generating encrypted consultation link: ' + err.message;
    }
  }

  renderActiveTokensTable() {
    const container = document.querySelector('#active-tokens-table-body');
    if (!container) return;

    const tokens = loadSharedTokens();
    const currentPetId = this.state.activePet;
    const petTokens = tokens.filter((t) => t.petId === currentPetId);

    container.textContent = '';
    if (petTokens.length === 0) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td colspan="4" style="text-align: center; color: var(--ink-soft); font-size: 10px; padding: 10px;">No active shared consultation links.</td>`;
      container.appendChild(tr);
      return;
    }

    petTokens.forEach((tok) => {
      const isExpired = new Date(tok.expiresAt) < new Date();
      const isRevoked = tok.status === 'Revoked';
      const tr = document.createElement('tr');
      tr.style.fontSize = '10px';
      tr.style.borderBottom = '1px solid var(--line)';

      let statusBadge = `<span class="badge-pill badge-mild">Active</span>`;
      if (isRevoked) {
        statusBadge = `<span class="badge-pill badge-severe">Revoked</span>`;
      } else if (isExpired) {
        statusBadge = `<span class="badge-pill badge-moderate">Expired</span>`;
      }

      tr.innerHTML = `
        <td style="padding: 6px 8px;"><code>${tok.id.slice(0, 14)}...</code></td>
        <td style="padding: 6px 8px;">${new Date(tok.createdAt).toLocaleDateString()}</td>
        <td style="padding: 6px 8px;">${new Date(tok.expiresAt).toLocaleDateString()} ${new Date(tok.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
        <td style="padding: 6px 8px; text-align: right;">
          ${statusBadge}
          ${!isRevoked && !isExpired ? `
            <button type="button" class="dash-action-btn danger-pulse" data-revoke-token="${tok.id}" style="font-size: 9px; padding: 2px 6px; margin-left: 6px;">Revoke</button>
          ` : ''}
        </td>
      `;

      const revokeBtn = tr.querySelector('[data-revoke-token]');
      if (revokeBtn) {
        revokeBtn.addEventListener('click', () => {
          if (confirm('Immediately revoke access to this clinical consultation link? Veterinarians using this link will be denied access.')) {
            revokeSharedToken(tok.id);
            this.showToast('Revoked clinical sharing link');
            this.renderActiveTokensTable();
          }
        });
      }

      container.appendChild(tr);
    });
  }

  closeShareModal() {
    if (this.shareModal) this.shareModal.hidden = true;
    document.body.style.overflow = '';
  }

  closeVetModal() {
    if (this.vetViewModal) this.vetViewModal.hidden = true;
    document.body.style.overflow = '';
    // Clear hash without page reload
    history.replaceState(null, '', window.location.pathname);
  }

  async exportBackup() {
    const json = exportAllDataAsJSON();
    const passphrase = document.querySelector('#cloud-sync-passphrase')?.value?.trim() || '';
    const isEncrypted = Boolean(passphrase);
    const payload = isEncrypted ? await encryptSyncEnvelope(json, passphrase) : json;
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = isEncrypted
      ? `pawhealth-e2e-sync-${getLocalDateString()}.pawvault.json`
      : `pawhealth-backup-${getLocalDateString()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.showToast(isEncrypted ? 'Exported E2E encrypted multi-device sync file' : 'Exported complete data backup');
  }

  handleImportFile(event) {
    if (!assertCanPerform('canLog', this.showToast, 'View-only family role cannot import backups.')) {
      event.target.value = '';
      return;
    }
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      let text = e.target?.result;
      if (typeof text !== 'string') return;

      try {
        const maybeEnv = JSON.parse(text);
        if (maybeEnv && maybeEnv.encrypted) {
          let passphrase = document.querySelector('#cloud-sync-passphrase')?.value?.trim() || '';
          if (!passphrase) {
            passphrase = window.prompt('This multi-device sync file is E2E encrypted. Enter your sync passphrase:') || '';
          }
          text = await decryptSyncEnvelope(text, passphrase);
        }
      } catch (decErr) {
        if (decErr && decErr.message && decErr.message.includes('passphrase')) {
          alert(decErr.message);
          return;
        }
        if (text.includes('"encrypted":true') || text.includes('"encrypted": true')) {
          alert('Decryption failed: Invalid sync passphrase or corrupted encrypted file.');
          return;
        }
      }

      const strategySelect = document.querySelector('#import-strategy-select');
      const strategy = strategySelect ? strategySelect.value : 'smart-merge';

      const promptMsg = strategy === 'smart-merge'
        ? 'PawHealth will smart-merge incoming records with your current data (resolving conflicts by newer timestamps, and saving an automatic recovery snapshot). Proceed?'
        : 'Warning: This will overwrite your current local records with the imported file. Proceed?';

      if (confirm(promptMsg)) {
        const res = mergeDataWithConflictResolution(text, strategy);
        if (res.success) {
          const sum = res.summary;
          const msg = strategy === 'smart-merge'
            ? `Smart-merge complete! Added ${sum.recordsAdded} records, resolved ${sum.conflictsResolved} conflicts.`
            : `Restored ${sum.petsAdded} pets from backup file.`;

          this.showToast(msg);
          this.updateSnapshotStatus();
          this.closeCloudModal();
          if (this.onDataRestored) this.onDataRestored();
        } else {
          alert('Import failed: ' + res.error);
        }
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  handleRollback() {
    if (!assertCanPerform('canLog', this.showToast, 'View-only family role cannot restore snapshots.')) return;
    if (confirm('Restore the automatic recovery snapshot taken before your last sync? Current unsaved changes since the snapshot will be reverted.')) {
      const res = restoreRecoverySnapshot();
      if (res.success) {
        this.showToast(`Snapshot restored successfully! Restored ${res.count} pets.`);
        this.updateSnapshotStatus();
        this.closeCloudModal();
        if (this.onDataRestored) this.onDataRestored();
      } else {
        alert('Rollback failed: ' + res.error);
      }
    }
  }

  runConflictDiagnostics() {
    const diagEl = document.querySelector('#conflict-diag-result');
    if (!diagEl) return;

    const testIncoming = JSON.stringify({
      version: '2.2',
      exportedAt: new Date().toISOString(),
      pets: {
        milo: {
          id: 'milo',
          name: 'Milo (Device B Sync)',
          species: 'Dog',
          breed: 'golden-retriever',
          lastAnalysisDate: new Date(Date.now() + 1000).toISOString(),
          risk: 15,
          pain: 20,
          activity: 85
        }
      },
      weightLogs: [
        {
          id: 'w-diag-1',
          petId: 'milo',
          date: '2026-11-27',
          weight: 31.6,
          conditionScore: '5/9 (Ideal)',
          notes: 'Test sync entry'
        }
      ]
    });

    const res = mergeDataWithConflictResolution(testIncoming, 'smart-merge');
    diagEl.hidden = false;
    if (res.success) {
      diagEl.innerHTML = `
        <strong style="color: var(--green);">✓ Conflict Resolution Test: PASSED</strong><br />
        Snapshot taken: <code>${res.snapshotTaken}</code> | Strategy: <code>${res.strategy}</code><br />
        Conflicts resolved: <strong>${res.summary.conflictsResolved}</strong> | Records merged: <strong>${res.summary.recordsAdded}</strong>
      `;
      this.updateSnapshotStatus();
      if (this.onDataRestored) this.onDataRestored();
    } else {
      diagEl.innerHTML = `<strong style="color: red;">✗ Test Failed: ${res.error}</strong>`;
    }
  }

  copyShareableLink() {
    const linkInput = document.querySelector('#shareable-link-input');
    if (!linkInput || !linkInput.value) return;

    navigator.clipboard.writeText(linkInput.value).then(() => {
      this.showToast('Copied encrypted clinical consultation link!');
    }).catch(() => {
      linkInput.select();
      document.execCommand('copy');
      this.showToast('Copied clinical consultation link!');
    });
  }

  // Check if someone opened the app via a shared link (#vet-connect=...&k=... or legacy #vet-report=...)
  async checkUrlForShareableLink() {
    const hash = window.location.hash;
    if (!hash) return;

    // 1. Modern AES-GCM-256 Encrypted Zero-Knowledge Link
    const connectMatch = hash.match(/#vet-connect=([^&]+)&k=([^&]+)/);
    if (connectMatch && connectMatch[1] && connectMatch[2]) {
      const hashData = connectMatch[1];
      const keyB64 = connectMatch[2];

      try {
        const decryptedPayload = await decryptVetPayload(hashData, keyB64);
        this.renderSharedVetView(decryptedPayload, 'encrypted');
      } catch (err) {
        console.error('Decryption or link validation error:', err);
        this.renderAccessDeniedView(err.message);
      }
      return;
    }

    // 2. Backward Compatibility for Legacy Base64 Links (#vet-report=...)
    const legacyMatch = hash.match(/#vet-report=([A-Za-z0-9+/=]+)/);
    if (legacyMatch && legacyMatch[1]) {
      const payload = parseShareablePetPayload(legacyMatch[1]);
      if (payload && payload.pet) {
        this.renderSharedVetView(payload, 'legacy');
      }
    }
  }

  renderAccessDeniedView(errorMessage) {
    if (!this.vetViewModal) return;
    this.vetViewModal.hidden = false;
    document.body.style.overflow = 'hidden';

    const header = this.vetViewModal.querySelector('.vet-view-header');
    if (header) {
      header.innerHTML = `
        <div style="background: var(--paper-soft); border: 2px solid var(--red); padding: 18px; width: 100%;">
          <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
            <span style="font-size: 24px;">🚫</span>
            <div>
              <h3 style="margin: 0; color: var(--red); font-size: 16px;">Clinical Record Access Denied</h3>
              <small style="color: var(--ink-soft); font-size: 11px;">Zero-Knowledge Cryptographic Verification Failed</small>
            </div>
          </div>
          <p style="font-size: 12px; color: var(--ink); line-height: 1.5; margin: 8px 0 0 0;">
            ${escapeHTML(errorMessage || 'This consultation link is invalid, expired, or was revoked by the pet owner.')}
          </p>
          <div style="margin-top: 14px;">
            <button class="retro-btn" type="button" data-close-vet-modal>Return to PawHealth</button>
          </div>
        </div>
      `;
      header.querySelector('[data-close-vet-modal]')?.addEventListener('click', () => this.closeVetModal());
    }

    // Hide inner details
    const bodySections = this.vetViewModal.querySelectorAll('.vet-view-section, .vet-view-grid');
    bodySections.forEach((el) => (el.hidden = true));
  }

  renderSharedVetView(data, securityMode = 'encrypted') {
    if (!this.vetViewModal) return;
    this.vetViewModal.hidden = false;
    document.body.style.overflow = 'hidden';

    // Show inner details if previously hidden
    const bodySections = this.vetViewModal.querySelectorAll('.vet-view-section, .vet-view-grid');
    bodySections.forEach((el) => (el.hidden = false));

    const pet = data.pet;
    const vName = document.querySelector('#vet-view-name');
    if (vName) vName.textContent = pet.name.toUpperCase();
    const vMeta = document.querySelector('#vet-view-meta');
    if (vMeta) vMeta.textContent = `${pet.species} · ${pet.breedDisplay || pet.breed} · ${pet.age} yrs · ${pet.weight} kg`;
    const vDate = document.querySelector('#vet-view-date');
    if (vDate) {
      const modeLabel = securityMode === 'encrypted'
        ? '🔒 AES-GCM-256 Encrypted Consultation Link (Zero-Knowledge)'
        : '⚠️ Legacy Unencrypted Link (Please request a modern encrypted link)';
      const expireStr = data.expiresAt ? ` · Expires: ${new Date(data.expiresAt).toLocaleString()}` : '';
      vDate.textContent = `Report generated: ${new Date(data.generatedAt).toLocaleString()} · ${modeLabel}${expireStr}`;
      vDate.style.color = securityMode === 'encrypted' ? 'var(--green)' : 'var(--orange)';
    }

    const vRisk = document.querySelector('#vet-view-risk');
    if (vRisk) vRisk.textContent = `${pet.risk}%`;
    const vPain = document.querySelector('#vet-view-pain');
    if (vPain) vPain.textContent = `${pet.pain}%`;
    const vAct = document.querySelector('#vet-view-act');
    if (vAct) vAct.textContent = `${pet.activity}%`;

    const vPost = document.querySelector('#vet-view-posture');
    if (vPost) vPost.textContent = `${pet.posture} (${pet.observationAge})`;

    // Weight history
    const vWeightList = document.querySelector('#vet-view-weights');
    if (vWeightList) {
      vWeightList.textContent = '';
      (data.weightLogs || []).forEach((w) => {
        const li = document.createElement('li');
        li.textContent = `${w.date}: ${w.weight} kg (${w.conditionScore}) ${w.notes ? '- ' + w.notes : ''}`;
        vWeightList.appendChild(li);
      });
      if (!data.weightLogs || !data.weightLogs.length) {
        const li = document.createElement('li');
        li.textContent = `Current weight: ${pet.weight} kg`;
        vWeightList.appendChild(li);
      }
    }

    // Appetite history
    const vAppList = document.querySelector('#vet-view-appetite');
    if (vAppList) {
      vAppList.textContent = '';
      (data.appetiteLogs || []).forEach((a) => {
        const li = document.createElement('li');
        li.textContent = `[${a.date.slice(0, 10)}] ${a.mealType}: ${a.level} (${a.foodType || 'Standard'})`;
        vAppList.appendChild(li);
      });
      if (!data.appetiteLogs || !data.appetiteLogs.length) {
        const li = document.createElement('li');
        li.textContent = 'Standard diet, normal daily appetite reported.';
        vAppList.appendChild(li);
      }
    }

    // Active meds
    const vMedsList = document.querySelector('#vet-view-meds');
    if (vMedsList) {
      vMedsList.textContent = '';
      const meds = data.reminders?.medications || [];
      meds.forEach((m) => {
        const li = document.createElement('li');
        li.textContent = `${m.name}: ${m.dosage} (${m.frequency})`;
        vMedsList.appendChild(li);
      });
      if (!meds.length) {
        const li = document.createElement('li');
        li.textContent = 'None logged.';
        vMedsList.appendChild(li);
      }
    }

    // Vaccines & Deworming
    const vVacList = document.querySelector('#vet-view-vaccines');
    if (vVacList) {
      vVacList.textContent = '';
      const vacs = data.reminders?.vaccinations || [];
      const dews = data.reminders?.deworming || [];

      vacs.forEach((v) => {
        const li = document.createElement('li');
        li.textContent = `[Vaccine] ${v.name} (Next Due: ${v.nextDue} [${v.status}])`;
        vVacList.appendChild(li);
      });

      dews.forEach((d) => {
        const li = document.createElement('li');
        li.textContent = `[Dewormer] ${d.name} (${d.type} - Due: ${d.nextDue})`;
        vVacList.appendChild(li);
      });

      if (!vacs.length && !dews.length) {
        const li = document.createElement('li');
        li.textContent = 'None logged.';
        vVacList.appendChild(li);
      }
    }

    // Recent symptoms
    const vSymList = document.querySelector('#vet-view-symptoms');
    if (vSymList) {
      vSymList.textContent = '';
      const symptoms = data.symptoms || [];
      symptoms.forEach((s) => {
        const li = document.createElement('li');
        li.textContent = `[${s.date.slice(0, 10)}] ${s.type} (${s.severity}) - ${s.notes}`;
        vSymList.appendChild(li);
      });
      if (!symptoms.length) {
        const li = document.createElement('li');
        li.textContent = 'No acute symptoms logged in this period.';
        vSymList.appendChild(li);
      }
    }
  }
}
