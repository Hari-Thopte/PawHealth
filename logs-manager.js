// Logs Management Module: Symptoms, Vet Visits & Bookings, Weight & Growth, Appetite Logs
import {
  loadSymptoms, addSymptom, deleteSymptom,
  loadVetVisits, addVetVisit, deleteVetVisit,
  loadAppointments, addAppointment, deleteAppointment, generateAppointmentICS,
  loadWeightLogs, addWeightLog, deleteWeightLog,
  loadAppetiteLogs, addAppetiteLog, deleteAppetiteLog,
  loadPets,
  getLocalDateString,
  escapeHTML
} from './storage.js';
import { getBreedData } from './breeds.js';
import { assertCanPerform } from './household.js';

export class LogsManager {
  constructor(state, showToast, onLogAdded) {
    this.state = state;
    this.showToast = showToast;
    this.onLogAdded = onLogAdded;

    this.logsModal = document.querySelector('#logs-modal');
    this.symptomsListContainer = document.querySelector('#symptoms-list-container');
    this.vetVisitsListContainer = document.querySelector('#vet-visits-list-container');
    this.appointmentsListContainer = document.querySelector('#appointments-list-container');
    this.weightListContainer = document.querySelector('#weight-list-container');
    this.weightBreedTargetContainer = document.querySelector('#weight-breed-target-box');
    this.appetiteListContainer = document.querySelector('#appetite-list-container');

    this.addSymptomForm = document.querySelector('#add-symptom-form');
    this.addVetForm = document.querySelector('#add-vet-form');
    this.addAptForm = document.querySelector('#add-apt-form');
    this.addWeightForm = document.querySelector('#add-weight-form');
    this.addAppetiteForm = document.querySelector('#add-appetite-form');

    this.logsSymptomsView = document.querySelector('#logs-symptoms-view');
    this.logsVetView = document.querySelector('#logs-vet-view');
    this.logsWeightView = document.querySelector('#logs-weight-view');
    this.logsAppetiteView = document.querySelector('#logs-appetite-view');
    this.symptomFilter = 'All';

    this.initEventListeners();
  }

  initEventListeners() {
    document.querySelectorAll('[data-log-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.switchLogTab(btn.dataset.logTab));
    });

    document.querySelectorAll('[data-open-logs]').forEach((el) => {
      el.addEventListener('click', () => this.openLogsModal('symptoms'));
    });

    document.querySelectorAll('[data-close-logs-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeLogsModal());
    });

    document.querySelectorAll('[data-sym-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-sym-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.symptomFilter = btn.dataset.symFilter || 'All';
        this.renderLogsView();
      });
    });

    // Add Symptom
    if (this.addSymptomForm) {
      this.addSymptomForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!assertCanPerform('canLog', this.showToast)) return;
        const cat = document.querySelector('#sym-category')?.value;
        const sev = document.querySelector('#sym-severity')?.value;
        const notes = document.querySelector('#sym-notes')?.value;
        if (!notes) return;

        addSymptom({
          petId: this.state.activePet,
          date: new Date().toISOString(),
          type: cat,
          severity: sev,
          notes: notes.trim(),
          status: 'Logged'
        });

        document.querySelector('#sym-notes').value = '';
        this.renderLogsView();
        this.showToast('Recorded symptom observation');
        if (this.onLogAdded) this.onLogAdded();
      });
    }

    // Add Vet Visit
    if (this.addVetForm) {
      this.addVetForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!assertCanPerform('canLog', this.showToast)) return;
        const clinic = document.querySelector('#vet-clinic')?.value;
        const doctor = document.querySelector('#vet-doctor')?.value;
        const reason = document.querySelector('#vet-reason')?.value;
        const weight = Number(document.querySelector('#vet-weight')?.value) || 0;
        const diagnosis = document.querySelector('#vet-diagnosis')?.value;

        addVetVisit({
          petId: this.state.activePet,
          date: getLocalDateString(),
          clinic: (clinic || 'Clinic').trim(),
          doctor: (doctor || 'Veterinarian').trim(),
          reason: (reason || 'Routine Checkup').trim(),
          weight,
          diagnosis: (diagnosis || 'Normal exam.').trim()
        });

        this.addVetForm.reset();
        this.renderLogsView();
        this.showToast('Logged clinic visit');
        if (this.onLogAdded) this.onLogAdded();
      });
    }

    // Book Upcoming Vet Appointment
    if (this.addAptForm) {
      this.addAptForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!assertCanPerform('canLog', this.showToast)) return;
        const date = document.querySelector('#apt-date')?.value;
        const time = document.querySelector('#apt-time')?.value;
        const clinic = document.querySelector('#apt-clinic')?.value;
        const doctor = document.querySelector('#apt-doctor')?.value;
        const reason = document.querySelector('#apt-reason')?.value;
        const type = document.querySelector('#apt-type')?.value;
        const notes = document.querySelector('#apt-notes')?.value;

        if (!date || !clinic || !reason) return;

        addAppointment({
          petId: this.state.activePet,
          date,
          time: time || '10:00',
          clinic: clinic.trim(),
          doctor: (doctor || 'Attending DVM').trim(),
          reason: reason.trim(),
          type: type || 'Annual Exam',
          notes: (notes || '').trim()
        });

        this.addAptForm.reset();
        this.renderLogsView();
        this.showToast('Scheduled upcoming vet appointment');
        if (this.onLogAdded) this.onLogAdded();
      });
    }

    // Add Weight Log
    if (this.addWeightForm) {
      this.addWeightForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!assertCanPerform('canLog', this.showToast)) return;
        const weightVal = Number(document.querySelector('#weight-val')?.value);
        const conditionScore = document.querySelector('#weight-condition')?.value;
        const dateVal = document.querySelector('#weight-date')?.value || getLocalDateString();
        const notes = document.querySelector('#weight-notes')?.value;

        if (!weightVal) return;

        addWeightLog({
          petId: this.state.activePet,
          date: dateVal,
          weight: weightVal,
          conditionScore: conditionScore || '5/9 (Ideal)',
          notes: (notes || '').trim()
        });

        this.addWeightForm.reset();
        this.renderLogsView();
        this.showToast(`Logged weight: ${weightVal} kg`);
        if (this.onLogAdded) this.onLogAdded();
      });
    }

    // Add Appetite Log
    if (this.addAppetiteForm) {
      this.addAppetiteForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!assertCanPerform('canLog', this.showToast)) return;
        const level = document.querySelector('#app-level')?.value;
        const mealType = document.querySelector('#app-meal')?.value;
        const foodType = document.querySelector('#app-food')?.value;
        const notes = document.querySelector('#app-notes')?.value;

        addAppetiteLog({
          petId: this.state.activePet,
          date: new Date().toISOString(),
          level,
          mealType,
          foodType: (foodType || '').trim(),
          notes: (notes || '').trim()
        });

        this.addAppetiteForm.reset();
        this.renderLogsView();
        this.showToast('Recorded meal appetite entry');
        if (this.onLogAdded) this.onLogAdded();
      });
    }
  }

  openLogsModal(tab = 'symptoms') {
    if (!this.logsModal) return;
    this.logsModal.hidden = false;
    document.body.style.overflow = 'hidden';
    this.switchLogTab(tab);
    this.renderLogsView();
  }

  closeLogsModal() {
    if (this.logsModal) this.logsModal.hidden = true;
    document.body.style.overflow = '';
  }

  switchLogTab(tab) {
    document.querySelectorAll('[data-log-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.logTab === tab);
    });
    if (this.logsSymptomsView) this.logsSymptomsView.hidden = tab !== 'symptoms';
    if (this.logsVetView) this.logsVetView.hidden = tab !== 'vet-visits';
    if (this.logsWeightView) this.logsWeightView.hidden = tab !== 'weight';
    if (this.logsAppetiteView) this.logsAppetiteView.hidden = tab !== 'appetite';
  }

  renderLogsView() {
    const currentPetId = this.state.activePet;
    const pets = loadPets();
    const pet = pets[currentPetId];
    const symptoms = loadSymptoms(currentPetId);
    const visits = loadVetVisits(currentPetId);
    const appointments = loadAppointments(currentPetId);
    const weights = loadWeightLogs(currentPetId);
    const appetites = loadAppetiteLogs(currentPetId);

    // 1. Symptom History Timeline
    const summaryEl = document.querySelector('#symptom-severity-summary');
    if (summaryEl) {
      const counts = { Mild: 0, Moderate: 0, Severe: 0 };
      symptoms.forEach((s) => {
        if (counts[s.severity] !== undefined) counts[s.severity]++;
      });
      summaryEl.innerHTML = `
        <span class="badge-pill badge-mild">${counts.Mild} Mild</span>
        <span class="badge-pill badge-moderate">${counts.Moderate} Moderate</span>
        <span class="badge-pill badge-severe">${counts.Severe} Severe</span>
      `;
    }

    if (this.symptomsListContainer) {
      this.symptomsListContainer.textContent = '';
      const sortedSymptoms = [...symptoms]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .filter((s) => this.symptomFilter === 'All' || s.severity === this.symptomFilter);

      if (sortedSymptoms.length === 0) {
        const p = document.createElement('p');
        p.style.color = 'var(--ink-soft)';
        p.style.fontSize = '12px';
        p.textContent = this.symptomFilter === 'All'
          ? 'No symptoms recorded yet for this pet.'
          : `No ${this.symptomFilter.toLowerCase()} symptoms recorded.`;
        this.symptomsListContainer.appendChild(p);
      } else {
        sortedSymptoms.forEach((s) => {
          const item = document.createElement('div');
          const sevKey = (s.severity || 'Mild').toLowerCase();
          item.className = `sym-tl-item sev-${sevKey}`;

          const dot = document.createElement('span');
          dot.className = `sym-tl-dot sev-${sevKey}`;
          item.appendChild(dot);

          const card = document.createElement('div');
          card.className = 'sym-tl-card';

          const content = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'item-card-title';
          title.textContent = s.type;

          const badge = document.createElement('span');
          badge.className = `badge-pill ${s.severity === 'Severe' ? 'badge-severe' : s.severity === 'Moderate' ? 'badge-moderate' : 'badge-mild'}`;
          badge.textContent = s.severity;
          title.appendChild(badge);

          const dateLabel = document.createElement('div');
          dateLabel.className = 'sym-tl-date';
          dateLabel.textContent = new Date(s.date).toLocaleDateString('en-US', {
            year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
          });

          const meta = document.createElement('div');
          meta.className = 'item-card-meta';
          meta.textContent = s.notes;

          content.appendChild(title);
          content.appendChild(dateLabel);
          content.appendChild(meta);
          card.appendChild(content);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'dash-action-btn';
          delBtn.style.fontSize = '9px';
          delBtn.style.padding = '4px 6px';
          delBtn.textContent = '🗑️';
          delBtn.title = 'Remove symptom observation';
          delBtn.addEventListener('click', () => {
            if (confirm(`Remove symptom "${s.type}"?`)) {
              deleteSymptom(s.id);
              this.renderLogsView();
              this.showToast('Removed symptom observation');
              if (this.onLogAdded) this.onLogAdded();
            }
          });
          card.appendChild(delBtn);

          item.appendChild(card);
          this.symptomsListContainer.appendChild(item);
        });
      }
    }

    // 2. Upcoming Appointments
    if (this.appointmentsListContainer) {
      this.appointmentsListContainer.textContent = '';
      if (appointments.length === 0) {
        const p = document.createElement('p');
        p.style.color = 'var(--ink-soft)';
        p.style.fontSize = '11.5px';
        p.textContent = 'No upcoming vet appointments scheduled.';
        this.appointmentsListContainer.appendChild(p);
      } else {
        appointments.forEach((apt) => {
          const item = document.createElement('div');
          item.className = 'item-card';

          const content = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'item-card-title';
          title.textContent = `📅 ${apt.date} (${apt.time || '10:00'}) - ${apt.reason}`;

          const badge = document.createElement('span');
          badge.className = 'badge-pill badge-moderate';
          badge.textContent = apt.type || 'Appointment';
          title.appendChild(badge);

          const meta = document.createElement('div');
          meta.className = 'item-card-meta';
          meta.textContent = `${apt.clinic} · Dr. ${apt.doctor || 'Staff DVM'} ${apt.notes ? '· Note: ' + apt.notes : ''}`;

          content.appendChild(title);
          content.appendChild(meta);
          item.appendChild(content);

          const actionWrap = document.createElement('div');
          actionWrap.style.display = 'flex';
          actionWrap.style.gap = '6px';
          actionWrap.style.alignItems = 'center';

          const calBtn = document.createElement('button');
          calBtn.type = 'button';
          calBtn.className = 'dash-action-btn';
          calBtn.style.fontSize = '9px';
          calBtn.style.padding = '4px 8px';
          calBtn.textContent = '📅 .ics';
          calBtn.title = 'Download calendar invite';
          calBtn.addEventListener('click', () => {
            const ics = generateAppointmentICS(apt, pet);
            const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `appointment-${apt.date}.ics`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            this.showToast('Downloaded .ics calendar file');
          });
          actionWrap.appendChild(calBtn);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'dash-action-btn';
          delBtn.style.fontSize = '9px';
          delBtn.style.padding = '4px 6px';
          delBtn.textContent = '🗑️';
          delBtn.title = 'Cancel / delete appointment';
          delBtn.addEventListener('click', () => {
            if (confirm(`Cancel appointment on ${apt.date}?`)) {
              deleteAppointment(apt.id);
              this.renderLogsView();
              this.showToast('Cancelled appointment');
              if (this.onLogAdded) this.onLogAdded();
            }
          });
          actionWrap.appendChild(delBtn);

          item.appendChild(actionWrap);
          this.appointmentsListContainer.appendChild(item);
        });
      }
    }

    // 3. Past Vet Visits
    if (this.vetVisitsListContainer) {
      this.vetVisitsListContainer.textContent = '';
      if (visits.length === 0) {
        const p = document.createElement('p');
        p.style.color = 'var(--ink-soft)';
        p.style.fontSize = '12px';
        p.textContent = 'No past veterinary visits logged yet for this pet.';
        this.vetVisitsListContainer.appendChild(p);
      } else {
        visits.forEach((v) => {
          const item = document.createElement('div');
          item.className = 'item-card';

          const content = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'item-card-title';
          title.textContent = `${v.clinic} (${v.reason})`;

          const meta = document.createElement('div');
          meta.className = 'item-card-meta';
          meta.textContent = `${v.date} · Doctor: ${v.doctor || 'Unspecified'} | Weight: ${v.weight ? v.weight + 'kg' : 'N/A'}\n${v.diagnosis || ''}`;

          content.appendChild(title);
          content.appendChild(meta);
          item.appendChild(content);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'dash-action-btn';
          delBtn.style.fontSize = '9px';
          delBtn.style.padding = '4px 6px';
          delBtn.textContent = '🗑️';
          delBtn.title = 'Remove visit record';
          delBtn.addEventListener('click', () => {
            if (confirm(`Remove visit on ${v.date}?`)) {
              deleteVetVisit(v.id);
              this.renderLogsView();
              this.showToast('Removed visit record');
              if (this.onLogAdded) this.onLogAdded();
            }
          });
          item.appendChild(delBtn);

          this.vetVisitsListContainer.appendChild(item);
        });
      }
    }

    // 4. Weight & Growth Targets
    if (this.weightBreedTargetContainer && pet) {
      const breedInfo = getBreedData(pet.species, pet.breed);
      const minW = breedInfo.weightKg.min;
      const maxW = breedInfo.weightKg.max;
      const currW = pet.weight;
      let statusColor = 'var(--green)';
      let statusText = 'Optimal Healthy Range';

      if (currW < minW) {
        statusColor = 'var(--orange)';
        statusText = `Below typical breed target (${(minW - currW).toFixed(1)}kg under)`;
      } else if (currW > maxW) {
        statusColor = 'var(--orange)';
        statusText = `Above typical breed target (${(currW - maxW).toFixed(1)}kg over)`;
      }

      this.weightBreedTargetContainer.innerHTML = `
        <div style="background: var(--paper-soft); border: 2px solid var(--line); padding: 12px; margin-bottom: 14px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <strong style="font-size: 11px; text-transform: uppercase;">✦ ${escapeHTML(pet.breedDisplay || pet.breed)} Weight & Growth Target</strong>
            <span style="font-size: 10px; font-weight: 700; color: ${statusColor};">${statusText}</span>
          </div>
          <div style="font-size: 11px; color: var(--ink-soft); line-height: 1.5;">
            Expected breed standard: <strong>${minW} – ${maxW} kg</strong> · Current recorded: <strong>${currW} kg</strong>
          </div>
        </div>
      `;
    }

    if (this.weightListContainer) {
      this.weightListContainer.textContent = '';
      if (weights.length === 0) {
        const p = document.createElement('p');
        p.style.color = 'var(--ink-soft)';
        p.style.fontSize = '12px';
        p.textContent = 'No weight measurements logged yet.';
        this.weightListContainer.appendChild(p);
      } else {
        weights.forEach((w, idx) => {
          const item = document.createElement('div');
          item.className = 'item-card';

          const content = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'item-card-title';
          title.textContent = `${w.weight} kg`;

          const badge = document.createElement('span');
          badge.className = 'badge-pill badge-mild';
          badge.textContent = w.conditionScore || 'BCS 5/9';
          title.appendChild(badge);

          // Delta calculation if previous weight exists
          if (idx < weights.length - 1) {
            const diff = (w.weight - weights[idx + 1].weight).toFixed(1);
            const deltaSpan = document.createElement('span');
            deltaSpan.style.fontSize = '10px';
            deltaSpan.style.marginLeft = '8px';
            deltaSpan.style.color = Math.abs(diff) < 0.3 ? 'var(--green)' : 'var(--orange)';
            deltaSpan.textContent = `${Number(diff) > 0 ? '+' : ''}${diff}kg`;
            title.appendChild(deltaSpan);
          }

          const meta = document.createElement('div');
          meta.className = 'item-card-meta';
          meta.textContent = `${w.date} ${w.notes ? '· ' + w.notes : ''}`;

          content.appendChild(title);
          content.appendChild(meta);
          item.appendChild(content);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'dash-action-btn';
          delBtn.style.fontSize = '9px';
          delBtn.style.padding = '4px 6px';
          delBtn.textContent = '🗑️';
          delBtn.title = 'Remove weight log';
          delBtn.addEventListener('click', () => {
            if (confirm(`Remove weight entry ${w.weight}kg on ${w.date}?`)) {
              deleteWeightLog(w.id);
              this.renderLogsView();
              this.showToast('Removed weight entry');
              if (this.onLogAdded) this.onLogAdded();
            }
          });
          item.appendChild(delBtn);

          this.weightListContainer.appendChild(item);
        });
      }
    }

    // 5. Appetite Logs
    if (this.appetiteListContainer) {
      this.appetiteListContainer.textContent = '';
      if (appetites.length === 0) {
        const p = document.createElement('p');
        p.style.color = 'var(--ink-soft)';
        p.style.fontSize = '12px';
        p.textContent = 'No appetite logs recorded yet.';
        this.appetiteListContainer.appendChild(p);
      } else {
        appetites.forEach((a) => {
          const item = document.createElement('div');
          item.className = 'item-card';

          const content = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'item-card-title';
          title.textContent = `${a.mealType}: ${a.level}`;

          const isRefused = a.level.includes('Refused') || a.level.includes('Zero');
          const isPartial = a.level.includes('Partial') || a.level.includes('Picky');
          const badge = document.createElement('span');
          badge.className = `badge-pill ${isRefused ? 'badge-severe' : isPartial ? 'badge-moderate' : 'badge-mild'}`;
          badge.textContent = isRefused ? 'Warning' : isPartial ? 'Monitor' : 'Good';
          title.appendChild(badge);

          const meta = document.createElement('div');
          meta.className = 'item-card-meta';
          const dateStr = new Date(a.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
          meta.textContent = `${dateStr} · Food: ${a.foodType || 'Standard diet'} ${a.notes ? '· ' + a.notes : ''}`;

          content.appendChild(title);
          content.appendChild(meta);
          item.appendChild(content);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'dash-action-btn';
          delBtn.style.fontSize = '9px';
          delBtn.style.padding = '4px 6px';
          delBtn.textContent = '🗑️';
          delBtn.title = 'Remove appetite log';
          delBtn.addEventListener('click', () => {
            if (confirm(`Remove appetite log on ${dateStr}?`)) {
              deleteAppetiteLog(a.id);
              this.renderLogsView();
              this.showToast('Removed appetite log');
              if (this.onLogAdded) this.onLogAdded();
            }
          });
          item.appendChild(delBtn);

          this.appetiteListContainer.appendChild(item);
        });
      }
    }
  }
}
