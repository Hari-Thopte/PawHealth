// Emergency Vet & Clinical Triage Manager
import { loadPets, escapeHTML } from './storage.js';

export class EmergencyManager {
  constructor(state, showToast) {
    this.state = state;
    this.showToast = showToast;

    this.modal = document.querySelector('#emergency-modal');
    this.erFinderBtn = document.querySelector('#btn-find-er-vet');
    this.erPassportContainer = document.querySelector('#er-passport-details');

    this.initEventListeners();
  }

  initEventListeners() {
    document.querySelectorAll('[data-open-emergency]').forEach((btn) => {
      btn.addEventListener('click', () => this.openEmergencyModal());
    });

    document.querySelectorAll('[data-close-emergency-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeEmergencyModal());
    });

    if (this.erFinderBtn) {
      this.erFinderBtn.addEventListener('click', () => this.findNearestEmergencyClinic());
    }
  }

  openEmergencyModal() {
    if (!this.modal) return;
    this.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    this.renderPetEmergencyPassport();
  }

  closeEmergencyModal() {
    if (this.modal) this.modal.hidden = true;
    document.body.style.overflow = '';
  }

  findNearestEmergencyClinic() {
    this.showToast('Locating 24/7 emergency veterinary hospitals…');
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const mapUrl = `https://www.google.com/maps/search/24+hour+emergency+vet+hospital/@${lat},${lon},13z`;
          window.open(mapUrl, '_blank', 'noopener,noreferrer');
        },
        () => {
          // Fallback if permission denied
          window.open('https://www.google.com/maps/search/24+hour+emergency+vet+hospital+near+me', '_blank', 'noopener,noreferrer');
        },
        { timeout: 6000 }
      );
    } else {
      window.open('https://www.google.com/maps/search/24+hour+emergency+vet+hospital+near+me', '_blank', 'noopener,noreferrer');
    }
  }

  renderPetEmergencyPassport() {
    if (!this.erPassportContainer) return;
    const pets = loadPets();
    const pet = pets[this.state.activePet];
    if (!pet) return;

    const em = pet.emergency || {
      microchip: 'Not registered',
      bloodType: 'Not tested',
      allergies: 'None recorded',
      primaryVet: 'Contact local clinic',
      emergencyVet: 'Search nearest 24/7 ER'
    };

    this.erPassportContainer.innerHTML = `
      <div class="er-passport-grid">
        <div class="er-passport-field">
          <small>PATIENT NAME</small>
          <strong>${escapeHTML(pet.name)} (${escapeHTML(pet.species)})</strong>
        </div>
        <div class="er-passport-field">
          <small>BREED & AGE</small>
          <strong>${escapeHTML(pet.breedDisplay || pet.breed)} · ${escapeHTML(pet.age)} yrs</strong>
        </div>
        <div class="er-passport-field">
          <small>RECORDED WEIGHT</small>
          <strong style="color: var(--pink-deep);">${escapeHTML(pet.weight)} kg</strong>
        </div>
        <div class="er-passport-field">
          <small>MICROCHIP ID</small>
          <code>${escapeHTML(em.microchip)}</code>
        </div>
        <div class="er-passport-field">
          <small>BLOOD TYPE</small>
          <strong>${escapeHTML(em.bloodType)}</strong>
        </div>
        <div class="er-passport-field">
          <small>KNOWN ALLERGIES</small>
          <strong style="color: #c92a2a;">${escapeHTML(em.allergies)}</strong>
        </div>
        <div class="er-passport-field full-width">
          <small>PRIMARY CLINIC</small>
          <strong>${escapeHTML(em.primaryVet)}</strong>
        </div>
        <div class="er-passport-field full-width">
          <small>PREFERRED 24/7 EMERGENCY HOSPITAL</small>
          <strong style="color: #b91c1c;">${escapeHTML(em.emergencyVet)}</strong>
        </div>
      </div>
    `;
  }
}
