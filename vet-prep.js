// Simple "Vet Visit Prep" Checklist Generator
import {
  loadPets,
  loadReminders,
  loadSymptoms,
  loadAppointments,
  getDueAlerts,
  escapeHTML
} from './storage.js';
import { getBreedData } from './breeds.js';

export function buildVetPrepChecklist(petId) {
  const pets = loadPets();
  const pet = pets[petId];
  if (!pet) return { petName: 'Pet', items: [] };

  const reminders = loadReminders(petId);
  const symptoms = loadSymptoms(petId);
  const alerts = getDueAlerts(petId);
  const appointments = loadAppointments(petId);
  const breed = getBreedData(pet.breed, pet.species);

  const items = [];

  const nextApt = appointments.find((a) => a.status !== 'Completed');
  if (nextApt) {
    items.push({
      id: 'prep-apt',
      group: 'Appointment',
      text: `Confirm ${nextApt.date} (${nextApt.time || 'Scheduled'}) at ${nextApt.clinic} — ${nextApt.reason}`,
      priority: 'high'
    });
  }

  if (alerts.length > 0) {
    alerts.slice(0, 3).forEach((al, idx) => {
      items.push({
        id: `prep-alert-${idx}`,
        group: 'Preventive Care',
        text: `Ask about ${al.title} (${al.label})`,
        priority: al.daysRemaining <= 0 ? 'high' : 'normal'
      });
    });
  }

  if (symptoms.length > 0) {
    symptoms.slice(0, 3).forEach((s, idx) => {
      items.push({
        id: `prep-sym-${idx}`,
        group: 'Symptoms to Discuss',
        text: `Mention [${s.severity}] ${s.type} (${String(s.date || '').slice(0, 10)}): ${s.notes}`,
        priority: s.severity === 'Severe' ? 'high' : 'normal'
      });
    });
  } else {
    items.push({
      id: 'prep-sym-none',
      group: 'Symptoms to Discuss',
      text: 'No recent abnormal symptoms logged — mention any new subtle changes',
      priority: 'normal'
    });
  }

  const meds = reminders.medications || [];
  if (meds.length > 0) {
    items.push({
      id: 'prep-meds',
      group: 'Medications',
      text: `Verify active doses: ${meds.map((m) => `${m.name} (${m.dosage})`).join(', ')}`,
      priority: 'normal'
    });
  }

  items.push(
    { id: 'prep-weight', group: 'Vitals & Breed', text: `Check weight (${pet.weight} kg vs ${breed.weightRange} ${breed.name} range)`, priority: 'normal' },
    { id: 'prep-fast', group: 'Before Leaving', text: 'Ask clinic if fasting is needed (bloodwork / sedation)', priority: 'normal' },
    { id: 'prep-samples', group: 'Before Leaving', text: 'Bring fresh stool sample (if GI/deworming check) & photos/videos of any limping', priority: 'normal' },
    { id: 'prep-carrier', group: 'Before Leaving', text: 'Secure leash/harness or carrier, plus exported PawHealth PDF', priority: 'normal' }
  );

  return { petName: pet.name, breedName: breed.name, items };
}

export class VetPrepManager {
  constructor(state, showToast) {
    this.state = state;
    this.showToast = showToast;
    this.modal = document.querySelector('#vet-prep-modal');
    this.listEl = document.querySelector('#vet-prep-list');
    this.initEventListeners();
  }

  initEventListeners() {
    document.querySelectorAll('[data-open-vet-prep]').forEach((btn) => {
      btn.addEventListener('click', () => this.openModal());
    });
    document.querySelectorAll('[data-close-vet-prep], [data-close-vet-prep-modal]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModal());
    });
    document.querySelector('#btn-copy-vet-prep')?.addEventListener('click', () => {
      const data = buildVetPrepChecklist(this.state.activePet);
      const text = [
        `Vet Visit Prep Checklist — ${data.petName} (${data.breedName})`,
        ...data.items.map((it) => `[ ] (${it.group}) ${it.text}`)
      ].join('\n');
      navigator.clipboard?.writeText(text).then(() => {
        this.showToast('Copied Vet Visit Prep checklist');
      }).catch(() => {
        this.showToast('Checklist ready to print or review');
      });
    });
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
    if (!this.listEl) return;
    const data = buildVetPrepChecklist(this.state.activePet);
    const titleEl = document.querySelector('[data-vet-prep-pet-name], [data-vet-prep-pet]');
    if (titleEl) titleEl.textContent = data.petName;

    this.listEl.textContent = '';
    data.items.forEach((it) => {
      const label = document.createElement('label');
      label.className = `vet-prep-row ${it.priority === 'high' ? 'is-high' : ''}`;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      const span = document.createElement('span');
      span.innerHTML = `<strong style="font-size: 9.5px; color: var(--pink-deep); text-transform: uppercase;">${escapeHTML(it.group)}:</strong> ${escapeHTML(it.text)}`;
      label.appendChild(cb);
      label.appendChild(span);
      this.listEl.appendChild(label);
    });
  }
}
