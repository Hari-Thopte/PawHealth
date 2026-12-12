// Pet Management Module: Pet switcher, Pet tabs, Add & Edit Pet modal
import { getAllBreeds, getBreedData } from './breeds.js';
import { loadPets, savePet, deletePet, setActivePetId } from './storage.js';

export class PetManager {
  constructor(state, onPetChange, showToast, createPixelBurst) {
    this.state = state;
    this.onPetChange = onPetChange;
    this.showToast = showToast;
    this.createPixelBurst = createPixelBurst;

    this.petModal = document.querySelector('#pet-modal');
    this.petForm = document.querySelector('#pet-form');
    this.petModalTitle = document.querySelector('#pet-modal-title');
    this.petFormId = document.querySelector('#pet-form-id');
    this.petFormName = document.querySelector('#pet-form-name');
    this.petFormSpecies = document.querySelector('#pet-form-species');
    this.petFormBreed = document.querySelector('#pet-form-breed');
    this.petFormAge = document.querySelector('#pet-form-age');
    this.petFormWeight = document.querySelector('#pet-form-weight');
    this.petFormGender = document.querySelector('#pet-form-gender');
    this.petFormArt = document.querySelector('#pet-form-art');
    this.petFormUsual = document.querySelector('#pet-form-usual');
    this.petFormNotes = document.querySelector('#pet-form-notes');
    this.btnDeletePet = document.querySelector('#btn-delete-pet');

    this.initEventListeners();
  }

  initEventListeners() {
    if (this.petFormSpecies) {
      this.petFormSpecies.addEventListener('change', () => {
        this.populateBreedDropdown(this.petFormSpecies.value);
        const selectedBreed = getBreedData(this.petFormBreed?.value);
        if (selectedBreed && this.petFormUsual) {
          this.petFormUsual.value = String(selectedBreed.usualActivity);
        }
      });
    }

    if (this.petFormBreed) {
      this.petFormBreed.addEventListener('change', () => {
        const selectedBreed = getBreedData(this.petFormBreed.value);
        if (selectedBreed && this.petFormUsual) {
          this.petFormUsual.value = String(selectedBreed.usualActivity);
        }
      });
    }

    document.querySelectorAll('[data-open-add-pet]').forEach((el) => {
      el.addEventListener('click', () => this.openAddEditPetModal(null));
    });

    document.querySelectorAll('[data-open-edit-pet]').forEach((el) => {
      el.addEventListener('click', () => {
        const pets = loadPets();
        this.openAddEditPetModal(pets[this.state.activePet]);
      });
    });

    document.querySelectorAll('[data-close-pet-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closePetModal());
    });

    if (this.petForm) {
      this.petForm.addEventListener('submit', (e) => this.handlePetFormSubmit(e));
    }

    if (this.btnDeletePet) {
      this.btnDeletePet.addEventListener('click', () => this.handleDeletePet());
    }
  }

  populateBreedDropdown(species = 'Dog') {
    if (!this.petFormBreed) return;
    this.petFormBreed.textContent = '';
    const breeds = getAllBreeds(species);
    breeds.forEach(([key, info]) => {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = `${info.name} (Ref: ${info.usualActivity} units)`;
      this.petFormBreed.appendChild(opt);
    });
  }

  openAddEditPetModal(petToEdit = null) {
    if (!this.petModal) return;
    this.petModal.hidden = false;
    document.body.style.overflow = 'hidden';

    const pets = loadPets();

    if (petToEdit) {
      if (this.petModalTitle) this.petModalTitle.textContent = `Edit ${petToEdit.name}’s Profile`;
      if (this.petFormId) this.petFormId.value = petToEdit.id;
      if (this.petFormName) this.petFormName.value = petToEdit.name;
      if (this.petFormSpecies) this.petFormSpecies.value = petToEdit.species;
      this.populateBreedDropdown(petToEdit.species);
      if (this.petFormBreed) this.petFormBreed.value = petToEdit.breed;
      if (this.petFormAge) this.petFormAge.value = String(petToEdit.age);
      if (this.petFormWeight) this.petFormWeight.value = String(petToEdit.weight);
      if (this.petFormGender) this.petFormGender.value = petToEdit.gender || 'Neutered Male';
      if (this.petFormArt) this.petFormArt.value = petToEdit.art || '🐕';
      if (this.petFormUsual) this.petFormUsual.value = String(petToEdit.usual);
      if (this.petFormNotes) this.petFormNotes.value = petToEdit.notes || '';
      if (this.btnDeletePet) this.btnDeletePet.hidden = Object.keys(pets).length <= 1;
    } else {
      if (this.petModalTitle) this.petModalTitle.textContent = 'Add New Pet';
      if (this.petFormId) this.petFormId.value = '';
      if (this.petFormName) this.petFormName.value = '';
      if (this.petFormSpecies) this.petFormSpecies.value = 'Dog';
      this.populateBreedDropdown('Dog');
      if (this.petFormAge) this.petFormAge.value = '3';
      if (this.petFormWeight) this.petFormWeight.value = '15';
      if (this.petFormGender) this.petFormGender.value = 'Neutered Male';
      if (this.petFormArt) this.petFormArt.value = '🐕';
      if (this.petFormUsual) this.petFormUsual.value = '7500';
      if (this.petFormNotes) this.petFormNotes.value = '';
      if (this.btnDeletePet) this.btnDeletePet.hidden = true;
    }
  }

  closePetModal() {
    if (this.petModal) this.petModal.hidden = true;
    document.body.style.overflow = '';
  }

  handlePetFormSubmit(e) {
    e.preventDefault();
    const id = this.petFormId.value || `pet-${Date.now()}`;
    const breedKey = this.petFormBreed.value;
    const breedInfo = getBreedData(breedKey);
    const pets = loadPets();
    const isNew = !pets[id];
    const existing = pets[id] || {};

    const updatedPet = {
      ...existing,
      id,
      name: this.petFormName.value.trim(),
      species: this.petFormSpecies.value,
      breed: breedKey,
      breedDisplay: breedInfo.name,
      age: Number(this.petFormAge.value) || 3,
      weight: Number(this.petFormWeight.value) || 10,
      gender: this.petFormGender.value,
      art: this.petFormArt.value,
      usual: Number(this.petFormUsual.value) || 7000,
      today: isNew ? Math.round(Number(this.petFormUsual.value) * 0.85) : existing.today || 5000,
      risk: isNew ? 15 : existing.risk || 15,
      pain: isNew ? 20 : existing.pain || 20,
      activity: isNew ? 80 : existing.activity || 80,
      posture: existing.posture || 'Posture looks typical',
      observationAge: existing.observationAge || 'Checked today',
      trends: existing.trends || {
        '7D': [70, 75, 80, 72, 85, 78, 80],
        '24H': [30, 25, 45, 60, 75, 85, 80]
      },
      notes: this.petFormNotes.value.trim()
    };

    savePet(updatedPet);
    this.state.activePet = id;
    setActivePetId(id);
    this.closePetModal();
    this.renderPetTabs();
    this.onPetChange(id);
    this.showToast(`Saved ${updatedPet.name}’s profile`);
  }

  handleDeletePet() {
    const id = this.petFormId.value;
    const pets = loadPets();
    if (!id || Object.keys(pets).length <= 1) return;
    if (confirm(`Are you sure you want to delete ${pets[id]?.name}?`)) {
      deletePet(id);
      const remainingPets = loadPets();
      this.state.activePet = Object.keys(remainingPets)[0];
      setActivePetId(this.state.activePet);
      this.closePetModal();
      this.renderPetTabs();
      this.onPetChange(this.state.activePet);
      this.showToast(`Removed pet profile`);
    }
  }

  selectPet(petKey, source) {
    const pets = loadPets();
    if (!pets[petKey]) return;
    this.state.activePet = petKey;
    setActivePetId(this.state.activePet);
    this.renderPetTabs();
    this.onPetChange(petKey);

    const petArt = document.querySelector('[data-pet-art]');
    if (petArt) {
      petArt.classList.remove('pet-pop');
      void petArt.offsetWidth;
      petArt.classList.add('pet-pop');
      window.setTimeout(() => petArt.classList.remove('pet-pop'), 700);
    }

    const petSpace = document.querySelector('[data-pet-space]');
    if (petSpace) {
      petSpace.classList.remove('space-pop');
      void petSpace.offsetWidth;
      petSpace.classList.add('space-pop');
      window.setTimeout(() => petSpace.classList.remove('space-pop'), 550);
    }
    this.createPixelBurst(source || petSpace);
  }

  renderPetTabs() {
    const pets = loadPets();
    const switcher = document.querySelector('[data-species-switch]');
    const tabsContainer = document.querySelector('[data-pet-tabs-container]');
    if (!switcher || !tabsContainer) return;

    switcher.textContent = '';
    tabsContainer.textContent = '';

    Object.values(pets).forEach((pet) => {
      const isActive = pet.id === this.state.activePet;

      // Switcher tab
      const switchBtn = document.createElement('button');
      switchBtn.type = 'button';
      switchBtn.role = 'tab';
      switchBtn.className = isActive ? 'active' : '';
      switchBtn.setAttribute('aria-selected', String(isActive));
      switchBtn.dataset.petId = pet.id;

      const iconSpan = document.createElement('span');
      iconSpan.className = 'species-icon';
      iconSpan.textContent = pet.art || (pet.species === 'Dog' ? '🐕' : '🐈');

      const copySpan = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = `${pet.name} (${pet.species})`;
      const small = document.createElement('small');
      small.textContent = `${pet.breedDisplay || pet.breed} · ${pet.age}y`;
      copySpan.appendChild(strong);
      copySpan.appendChild(small);

      switchBtn.appendChild(iconSpan);
      switchBtn.appendChild(copySpan);
      switchBtn.appendChild(document.createElement('i'));

      switchBtn.addEventListener('click', () => this.selectPet(pet.id, switchBtn));
      switcher.appendChild(switchBtn);

      // Pet space card tab
      const tabBtn = document.createElement('button');
      tabBtn.type = 'button';
      tabBtn.className = `pet-tab ${isActive ? 'active' : ''}`;
      tabBtn.hidden = !isActive;
      tabBtn.dataset.pet = pet.id;

      const petPixel = document.createElement('span');
      petPixel.className = `pet-pixel ${pet.species.toLowerCase()}-face`;
      petPixel.textContent = pet.art || '◆';

      const petCopy = document.createElement('span');
      petCopy.className = 'pet-copy';
      const nameRow = document.createElement('span');
      nameRow.className = 'pet-name-row';
      const pName = document.createElement('strong');
      pName.textContent = pet.name;
      const pSpecies = document.createElement('em');
      pSpecies.textContent = pet.species;
      nameRow.appendChild(pName);
      nameRow.appendChild(pSpecies);

      const pMeta = document.createElement('small');
      pMeta.textContent = `${pet.breedDisplay || pet.breed} · ${pet.age} yrs · ${pet.weight}kg`;
      petCopy.appendChild(nameRow);
      petCopy.appendChild(pMeta);

      const statusI = document.createElement('i');
      statusI.appendChild(document.createElement('b'));
      statusI.appendChild(document.createTextNode(' Monitoring'));

      tabBtn.appendChild(petPixel);
      tabBtn.appendChild(petCopy);
      tabBtn.appendChild(statusI);

      tabBtn.addEventListener('click', () => this.selectPet(pet.id, tabBtn));
      tabsContainer.appendChild(tabBtn);
    });

    const activePetObj = pets[this.state.activePet];
    if (activePetObj) {
      const petSpace = document.querySelector('[data-pet-space]');
      if (petSpace) {
        petSpace.classList.toggle('dog-space', activePetObj.species === 'Dog');
        petSpace.classList.toggle('cat-space', activePetObj.species === 'Cat');
      }
      const spaceIcon = document.querySelector('[data-space-icon]');
      if (spaceIcon) spaceIcon.textContent = activePetObj.species === 'Dog' ? '✦' : '♥';
      const spaceLabel = document.querySelector('[data-space-label]');
      if (spaceLabel) spaceLabel.textContent = `${activePetObj.species} wellness space`;
      const spaceTitle = document.querySelector('[data-space-title]');
      if (spaceTitle) spaceTitle.textContent = `${activePetObj.name}’s daily view`;
    }

    const countBadge = document.querySelector('[data-pets-count]');
    if (countBadge) countBadge.textContent = String(Object.keys(pets).length);
  }
}
