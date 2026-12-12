// Photo Timeline & Side-by-Side Comparison Manager
import { loadPhotoTimeline, addPhotoSnapshot, deletePhotoSnapshot, loadPets, escapeHTML } from './storage.js';

export class PhotoTimelineManager {
  constructor(state, showToast) {
    this.state = state;
    this.showToast = showToast;
    this.modal = document.querySelector('#photo-compare-modal');
    this.compareWrap = document.querySelector('#photo-compare-grid');
    this.leftSelect = document.querySelector('#photo-select-left');
    this.rightSelect = document.querySelector('#photo-select-right');
    this.uploadInput = document.querySelector('#photo-timeline-upload');
    this.initEventListeners();
  }

  initEventListeners() {
    document.querySelectorAll('[data-open-photo-compare]').forEach((btn) => {
      btn.addEventListener('click', () => this.openModal());
    });
    document.querySelectorAll('[data-close-photo-compare]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModal());
    });
    this.leftSelect?.addEventListener('change', () => this.renderComparison());
    this.rightSelect?.addEventListener('change', () => this.renderComparison());

    if (this.uploadInput) {
      this.uploadInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 280 / Math.max(img.width, img.height));
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
            const pets = loadPets();
            const pet = pets[this.state.activePet];
            addPhotoSnapshot({
              petId: this.state.activePet,
              dataUrl,
              posture: 'Manual Check-in',
              risk: pet?.risk ?? 0,
              pain: pet?.pain ?? 0
            });
            this.uploadInput.value = '';
            this.render();
            this.showToast('Added photo snapshot to timeline');
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });
    }
  }

  openModal() {
    if (!this.modal) return;
    this.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    this.render();
  }

  closeModal() {
    if (this.modal) this.modal.hidden = true;
    document.body.style.overflow = '';
  }

  render() {
    const petId = this.state.activePet;
    const pets = loadPets();
    const pet = pets[petId];
    const titleEl = document.querySelector('[data-photo-compare-pet]');
    if (titleEl && pet) titleEl.textContent = pet.name;

    const photos = loadPhotoTimeline(petId);
    if (this.leftSelect && this.rightSelect) {
      this.leftSelect.textContent = '';
      this.rightSelect.textContent = '';
      photos.forEach((p, idx) => {
        const label = `${p.date} — ${p.posture || 'Check-in'} (Pain ${p.pain ?? 0}%)`;
        const optL = document.createElement('option');
        optL.value = p.id;
        optL.textContent = label;
        const optR = optL.cloneNode(true);
        this.leftSelect.appendChild(optL);
        this.rightSelect.appendChild(optR);
        if (idx === photos.length - 1) optL.selected = true;
        if (idx === 0) optR.selected = true;
      });
    }

    this.renderComparison();
  }

  renderComparison() {
    if (!this.compareWrap) return;
    const photos = loadPhotoTimeline(this.state.activePet);
    this.compareWrap.textContent = '';

    if (photos.length === 0) {
      const empty = document.createElement('div');
      empty.style.gridColumn = '1 / -1';
      empty.style.padding = '18px';
      empty.style.border = '1.5px dashed var(--line)';
      empty.style.fontSize = '11.5px';
      empty.style.color = 'var(--ink-soft)';
      empty.textContent = 'No saved check-in photos yet. Run a Vision Check or click "+ Add Photo Snapshot" above to compare before & after photos side-by-side.';
      this.compareWrap.appendChild(empty);
      return;
    }

    const leftPhoto = photos.find((p) => p.id === this.leftSelect?.value) || photos[photos.length - 1];
    const rightPhoto = photos.find((p) => p.id === this.rightSelect?.value) || photos[0];

    [
      { label: 'EARLIER / BASELINE', photo: leftPhoto },
      { label: 'LATEST / COMPARISON', photo: rightPhoto }
    ].forEach((slot) => {
      const box = document.createElement('div');
      box.className = 'photo-compare-slot';
      box.innerHTML = `
        <div class="photo-compare-tag">${escapeHTML(slot.label)} · ${escapeHTML(slot.photo.date)}</div>
        <img src="${escapeHTML(slot.photo.dataUrl)}" alt="${escapeHTML(slot.label)}" style="width: 100%; max-height: 220px; object-fit: cover; border: 1.5px solid var(--line);" />
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 10px; margin-top: 6px; color: var(--ink-soft);">
          <span><strong>${escapeHTML(slot.photo.posture || 'Check-in')}</strong> · Risk ${Number(slot.photo.risk ?? 0)}% · Pain ${Number(slot.photo.pain ?? 0)}%</span>
        </div>
      `;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'dash-action-btn';
      del.style.fontSize = '9px';
      del.style.padding = '2px 6px';
      del.style.marginTop = '6px';
      del.textContent = '🗑️ Remove';
      del.addEventListener('click', () => {
        deletePhotoSnapshot(slot.photo.id);
        this.render();
        this.showToast('Removed photo snapshot');
      });
      box.appendChild(del);
      this.compareWrap.appendChild(box);
    });
  }
}
