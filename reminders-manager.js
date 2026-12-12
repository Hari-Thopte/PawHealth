// Reminders Management Module: Calendar, Notifications, Medications, Vaccinations & Deworming
import {
  loadReminders,
  loadAppointments,
  loadPets,
  getLocalDateString,
  getDueAlerts,
  generateAppointmentICS,
  generateVaccineICS,
  addMedication,
  toggleMedicationGiven,
  deleteMedication,
  addVaccination,
  deleteVaccination,
  addDeworming,
  deleteDeworming
} from './storage.js';
import { assertCanPerform } from './household.js';

export const ADVISORY_DOSE_PRESETS = {
  glucosamine: { label: 'Glucosamine HCl', minMgPerKg: 20, maxMgPerKg: 20, freq: 'once daily' },
  omega3: { label: 'Omega-3 (EPA+DHA)', minMgPerKg: 50, maxMgPerKg: 50, freq: 'once daily' },
  diphenhydramine: { label: 'Diphenhydramine (Vet Check)', minMgPerKg: 1, maxMgPerKg: 2, freq: 'every 8–12h (confirm with vet)' },
  meloxicam: { label: 'Meloxicam (Rx Only)', minMgPerKg: 0.1, maxMgPerKg: 0.1, freq: 'once daily maintenance (vet Rx required)' }
};

export function calculateAdvisoryDose(weightKg, presetKey) {
  const w = Number(weightKg);
  const preset = ADVISORY_DOSE_PRESETS[presetKey];
  if (!Number.isFinite(w) || w <= 0 || !preset) return null;
  const minMg = Number((w * preset.minMgPerKg).toFixed(1));
  const maxMg = Number((w * preset.maxMgPerKg).toFixed(1));
  const rangeText = minMg === maxMg ? `${minMg} mg` : `${minMg} – ${maxMg} mg`;
  return {
    label: preset.label,
    weightKg: w,
    minMg,
    maxMg,
    rangeText,
    freq: preset.freq,
    summary: `Advisory estimate for ${w} kg: ~${rangeText} (${preset.freq}). Confirm with your veterinarian.`
  };
}

export class RemindersManager {
  constructor(state, showToast, createPixelBurst, onReminderUpdated = null) {
    this.state = state;
    this.showToast = showToast;
    this.createPixelBurst = createPixelBurst;
    this.onReminderUpdated = onReminderUpdated;

    this.remindersModal = document.querySelector('#reminders-modal');
    this.medicationsListContainer = document.querySelector('#medications-list-container');
    this.vaccinesListContainer = document.querySelector('#vaccines-list-container');
    this.dewormingListContainer = document.querySelector('#deworming-list-container');

    this.addMedForm = document.querySelector('#add-med-form');
    this.addVacForm = document.querySelector('#add-vac-form');
    this.addDewForm = document.querySelector('#add-dew-form');

    this.remCalendarView = document.querySelector('#rem-calendar-view');
    this.remMedsView = document.querySelector('#rem-meds-view');
    this.remVaccinesView = document.querySelector('#rem-vaccines-view');
    this.remDewormingView = document.querySelector('#rem-deworming-view');

    this.calGrid = document.querySelector('#rem-cal-grid');
    this.calMonthLabel = document.querySelector('#rem-cal-month-label');
    this.calAgenda = document.querySelector('#rem-cal-agenda');
    this.alertsBanner = document.querySelector('#reminders-alerts-banner');
    this.alertsSummary = document.querySelector('#reminders-alerts-summary');
    this.alertsList = document.querySelector('#reminders-alerts-list');

    const now = new Date();
    this.calYear = now.getFullYear();
    this.calMonth = now.getMonth();
    this.selectedDateStr = getLocalDateString(now);

    this.initEventListeners();
    this.checkAndNotifyDueAlerts(false);

    // Re-check every 15 minutes while the app tab remains open
    if (typeof window !== 'undefined') {
      window.setInterval(() => this.checkAndNotifyDueAlerts(false), 15 * 60 * 1000);
    }
  }

  initEventListeners() {
    document.querySelectorAll('[data-rem-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.switchRemTab(btn.dataset.remTab));
    });

    document.querySelectorAll('[data-open-reminders]').forEach((el) => {
      el.addEventListener('click', () => this.openRemindersModal('calendar'));
    });

    document.querySelectorAll('[data-close-reminders-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeRemindersModal());
    });

    document.querySelector('#btn-cal-prev')?.addEventListener('click', () => {
      this.calMonth--;
      if (this.calMonth < 0) {
        this.calMonth = 11;
        this.calYear--;
      }
      this.renderCalendarView();
    });

    document.querySelector('#btn-cal-next')?.addEventListener('click', () => {
      this.calMonth++;
      if (this.calMonth > 11) {
        this.calMonth = 0;
        this.calYear++;
      }
      this.renderCalendarView();
    });

    document.querySelector('#btn-cal-today')?.addEventListener('click', () => {
      const now = new Date();
      this.calYear = now.getFullYear();
      this.calMonth = now.getMonth();
      this.selectedDateStr = getLocalDateString(now);
      this.renderCalendarView();
    });

    document.querySelector('#btn-enable-browser-notifs')?.addEventListener('click', () => {
      this.requestNotificationPermission();
    });

    document.querySelector('#btn-calc-dose')?.addEventListener('click', () => {
      const preset = document.querySelector('#dose-calc-preset')?.value;
      const weightVal = document.querySelector('#dose-calc-weight')?.value;
      const outEl = document.querySelector('#dose-calc-output');
      const res = calculateAdvisoryDose(weightVal, preset);
      if (outEl) {
        outEl.hidden = false;
        outEl.textContent = res ? res.summary : 'Please enter a valid positive weight in kg.';
      }
    });

    document.querySelector('#btn-calc-dose')?.addEventListener('click', () => {
      const preset = document.querySelector('#dose-calc-preset')?.value || 'glucosamine';
      const weight = document.querySelector('#dose-calc-weight')?.value;
      const outEl = document.querySelector('#dose-calc-output');
      const res = calculateAdvisoryDose(weight, preset);
      if (!outEl) return;
      if (!res) {
        outEl.hidden = false;
        outEl.textContent = 'Enter a valid pet weight (> 0 kg).';
        return;
      }
      outEl.hidden = false;
      outEl.textContent = `Advisory estimate for ${res.weightKg} kg (${res.preset}): ${res.rangeText} — ${res.note}`;
    });

    if (this.addMedForm) {
      this.addMedForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!assertCanPerform('canLog', this.showToast)) return;
        const name = document.querySelector('#med-name')?.value;
        const dosage = document.querySelector('#med-dosage')?.value;
        const freq = document.querySelector('#med-frequency')?.value;
        if (!name || !dosage) return;

        addMedication({
          petId: this.state.activePet,
          name: name.trim(),
          dosage: dosage.trim(),
          frequency: freq
        });

        this.addMedForm.reset();
        this.renderRemindersView();
        this.showToast('Saved medication reminder');
        if (this.onReminderUpdated) this.onReminderUpdated();
      });
    }

    if (this.addVacForm) {
      this.addVacForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!assertCanPerform('canLog', this.showToast)) return;
        const name = document.querySelector('#vac-name')?.value;
        const given = document.querySelector('#vac-date-given')?.value;
        const due = document.querySelector('#vac-next-due')?.value;
        if (!name || !given || !due) return;

        const todayStr = getLocalDateString();
        addVaccination({
          petId: this.state.activePet,
          name: name.trim(),
          dateGiven: given,
          nextDue: due,
          status: due < todayStr ? 'Overdue' : 'Current'
        });

        this.addVacForm.reset();
        this.renderRemindersView();
        this.showToast('Saved vaccine record');
        if (this.onReminderUpdated) this.onReminderUpdated();
      });
    }

    if (this.addDewForm) {
      this.addDewForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!assertCanPerform('canLog', this.showToast)) return;
        const name = document.querySelector('#dew-name')?.value;
        const type = document.querySelector('#dew-type')?.value;
        const freq = document.querySelector('#dew-freq')?.value;
        const given = document.querySelector('#dew-date-given')?.value;
        const due = document.querySelector('#dew-next-due')?.value;
        const notes = document.querySelector('#dew-notes')?.value;
        if (!name || !given || !due) return;

        const todayStr = getLocalDateString();
        addDeworming({
          petId: this.state.activePet,
          name: name.trim(),
          type: type || 'Broad-Spectrum Dewormer',
          frequency: freq || 'Monthly',
          dateGiven: given,
          nextDue: due,
          notes: (notes || '').trim(),
          status: due < todayStr ? 'Overdue' : 'Current'
        });

        this.addDewForm.reset();
        this.renderRemindersView();
        this.showToast('Saved deworming & parasite record');
        if (this.onReminderUpdated) this.onReminderUpdated();
      });
    }
  }

  openRemindersModal(tab = 'calendar') {
    if (!this.remindersModal) return;
    this.remindersModal.hidden = false;
    document.body.style.overflow = 'hidden';
    this.switchRemTab(tab);
    this.renderRemindersView();
  }

  closeRemindersModal() {
    if (this.remindersModal) this.remindersModal.hidden = true;
    document.body.style.overflow = '';
  }

  switchRemTab(tab) {
    document.querySelectorAll('[data-rem-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.remTab === tab);
    });
    if (this.remCalendarView) this.remCalendarView.hidden = tab !== 'calendar';
    if (this.remMedsView) this.remMedsView.hidden = tab !== 'meds';
    if (this.remVaccinesView) this.remVaccinesView.hidden = tab !== 'vaccines';
    if (this.remDewormingView) this.remDewormingView.hidden = tab !== 'deworming';
  }

  requestNotificationPermission() {
    if (typeof Notification === 'undefined') {
      this.showToast('Browser notifications are not supported in this environment.');
      return;
    }
    if (Notification.permission === 'granted') {
      this.checkAndNotifyDueAlerts(true);
      return;
    }
    Notification.requestPermission().then((perm) => {
      this.updateNotificationButtonState();
      if (perm === 'granted') {
        this.showToast('Browser alerts enabled for vaccines & vet visits!');
        this.checkAndNotifyDueAlerts(true);
      } else {
        this.showToast('Notification permission declined. In-app alerts remain active.');
      }
    });
  }

  updateNotificationButtonState() {
    const btn = document.querySelector('#btn-enable-browser-notifs');
    if (!btn) return;
    if (typeof Notification === 'undefined') {
      btn.textContent = '🔔 In-App Alerts Active';
      return;
    }
    if (Notification.permission === 'granted') {
      btn.textContent = '🔔 Open-Tab Alerts ON (Test)';
      btn.title = 'Fires browser alerts while PawHealth is open. Export .ics for phone/OS reminders.';
    } else if (Notification.permission === 'denied') {
      btn.textContent = '🔕 Alerts Blocked by Browser';
    } else {
      btn.textContent = '🔔 Enable Open-Tab Alerts';
      btn.title = 'Fires browser alerts while PawHealth is open. Export .ics for phone/OS reminders.';
    }
  }

  checkAndNotifyDueAlerts(forceTest = false) {
    const petId = this.state.activePet;
    const alerts = getDueAlerts(petId);
    const pets = loadPets();
    const petName = pets[petId]?.name || 'Your pet';

    // Update badge on Reminders button(s)
    document.querySelectorAll('[data-open-reminders]').forEach((btn) => {
      let badge = btn.querySelector('.rem-alert-count');
      if (alerts.length > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'rem-alert-count';
          btn.appendChild(badge);
        }
        badge.textContent = String(alerts.length);
      } else if (badge) {
        badge.remove();
      }
    });

    this.updateNotificationButtonState();

    // Sync upcoming alerts to Service Worker cache for Periodic Background Sync (where supported)
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then((reg) => {
        if (reg.active) {
          reg.active.postMessage({
            type: 'SYNC_ALERTS',
            payload: {
              petId,
              petName,
              items: alerts.map((a) => ({ icon: a.icon, title: a.title, date: a.date }))
            }
          });
        }
      }).catch(() => {});
    }

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const todayKey = `pawhealth-notified-${petId}-${getLocalDateString()}`;
      const alreadySent = !forceTest && localStorage.getItem(todayKey) === '1';
      if (!alreadySent && (alerts.length > 0 || forceTest)) {
        const urgent = alerts.filter((a) => a.daysRemaining <= 3);
        const bodyText = alerts.length > 0
          ? alerts.slice(0, 3).map((a) => `${a.icon} ${a.title} (${a.label})`).join(' · ')
          : `All vaccines, deworming & vet visits for ${petName} are up to date!`;
        const notifTitle = `PawHealth Alert: ${petName}`;
        const notifOpts = { body: bodyText, tag: `pawhealth-${petId}` };

        const markNotified = () => {
          if (!forceTest && urgent.length > 0) {
            localStorage.setItem(todayKey, '1');
          }
        };

        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          navigator.serviceWorker.ready.then((reg) => {
            if (reg && typeof reg.showNotification === 'function') {
              return reg.showNotification(notifTitle, notifOpts).then(markNotified);
            }
            new Notification(notifTitle, notifOpts);
            markNotified();
          }).catch(() => {
            try {
              new Notification(notifTitle, notifOpts);
              markNotified();
            } catch {
              // Ignore restricted notification environments
            }
          });
        } else {
          try {
            new Notification(notifTitle, notifOpts);
            markNotified();
          } catch {
            // Ignore restricted notification environments
          }
        }
      }
    }
  }

  downloadICSFile(icsText, filename) {
    const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    this.showToast(`Exported ${filename} to calendar`);
  }

  renderAlertsBanner() {
    if (!this.alertsBanner || !this.alertsSummary || !this.alertsList) return;
    const alerts = getDueAlerts(this.state.activePet);
    this.updateNotificationButtonState();

    if (alerts.length === 0) {
      this.alertsBanner.hidden = false;
      this.alertsBanner.classList.remove('has-urgent');
      this.alertsSummary.textContent = '✓ No overdue or upcoming (14-day) vaccines or vet visits.';
      this.alertsList.textContent = '';
      return;
    }

    const hasUrgent = alerts.some((a) => a.daysRemaining <= 0);
    this.alertsBanner.hidden = false;
    this.alertsBanner.classList.toggle('has-urgent', hasUrgent);
    this.alertsSummary.textContent = `🔔 ${alerts.length} Due / Upcoming Alert${alerts.length === 1 ? '' : 's'} (Next 14 Days):`;
    this.alertsList.textContent = '';

    alerts.slice(0, 5).forEach((al) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `alert-chip ${al.severity}`;
      chip.textContent = `${al.icon} ${al.title} — ${al.label}`;
      chip.title = 'Jump to this date on the calendar';
      chip.addEventListener('click', () => {
        if (al.date) {
          const d = new Date(al.date + 'T00:00:00');
          if (!Number.isNaN(d.getTime())) {
            this.calYear = d.getFullYear();
            this.calMonth = d.getMonth();
            this.selectedDateStr = al.date;
            this.switchRemTab('calendar');
            this.renderCalendarView();
          }
        }
      });
      this.alertsList.appendChild(chip);
    });
  }

  getEventsForPet(petId) {
    const rem = loadReminders(petId);
    const apts = loadAppointments(petId);
    const events = [];

    const todayStr = getLocalDateString();

    (rem.vaccinations || []).forEach((v) => {
      if (v.nextDue) {
        const isOverdue = v.nextDue < todayStr;
        events.push({
          date: v.nextDue,
          kind: isOverdue ? 'overdue' : 'vac',
          icon: '💉',
          title: `${v.name} (Due)`,
          subtitle: `Last given: ${v.dateGiven || 'N/A'} · Status: ${isOverdue ? 'Overdue' : (v.status || 'Scheduled')}`,
          rawVaccine: v
        });
      }
    });

    (rem.deworming || []).forEach((d) => {
      if (d.nextDue) {
        const isOverdue = d.nextDue < todayStr;
        events.push({
          date: d.nextDue,
          kind: isOverdue ? 'overdue' : 'dew',
          icon: '🐛',
          title: `${d.name} (${d.frequency || 'Preventive'})`,
          subtitle: `${d.type || 'Deworming'} · Due: ${d.nextDue}${isOverdue ? ' (Overdue)' : ''}`,
          rawDeworming: d
        });
      }
    });

    apts.forEach((a) => {
      if (a.date) {
        events.push({
          date: a.date,
          kind: 'apt',
          icon: '🩺',
          title: `Vet: ${a.reason}`,
          subtitle: `${a.clinic} · ${a.time || 'Scheduled'} (${a.doctor || 'DVM'})`,
          rawAppointment: a
        });
      }
    });

    return events;
  }

  renderCalendarView() {
    if (!this.calGrid || !this.calMonthLabel) return;
    const petId = this.state.activePet;
    const pets = loadPets();
    const pet = pets[petId];
    const events = this.getEventsForPet(petId);

    const monthDate = new Date(this.calYear, this.calMonth, 1);
    this.calMonthLabel.textContent = monthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const firstDay = monthDate.getDay();
    const daysInMonth = new Date(this.calYear, this.calMonth + 1, 0).getDate();
    const todayStr = getLocalDateString();

    // Map date -> events
    const byDate = {};
    events.forEach((ev) => {
      if (!byDate[ev.date]) byDate[ev.date] = [];
      byDate[ev.date].push(ev);
    });

    this.calGrid.textContent = '';

    // Leading empty cells
    for (let i = 0; i < firstDay; i++) {
      const empty = document.createElement('div');
      empty.className = 'rem-cal-cell is-empty';
      this.calGrid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const mm = String(this.calMonth + 1).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      const dateStr = `${this.calYear}-${mm}-${dd}`;
      const dayEvents = byDate[dateStr] || [];

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'rem-cal-cell';
      if (dateStr === todayStr) cell.classList.add('is-today');
      if (dateStr === this.selectedDateStr) cell.classList.add('is-selected');
      if (dayEvents.length > 0) cell.classList.add('has-events');

      const num = document.createElement('span');
      num.className = 'rem-cal-day-num';
      num.textContent = String(day);
      cell.appendChild(num);

      if (dayEvents.length > 0) {
        const dots = document.createElement('div');
        dots.className = 'rem-cal-dots';
        dayEvents.slice(0, 4).forEach((ev) => {
          const dot = document.createElement('span');
          dot.className = `cal-dot ${ev.kind}`;
          dot.title = ev.title;
          dots.appendChild(dot);
        });
        cell.appendChild(dots);
      }

      cell.addEventListener('click', () => {
        this.selectedDateStr = dateStr;
        this.renderCalendarView();
      });

      this.calGrid.appendChild(cell);
    }

    // Render Agenda for selectedDateStr (plus upcoming if none)
    if (this.calAgenda) {
      this.calAgenda.textContent = '';
      const selectedEvents = byDate[this.selectedDateStr] || [];
      const header = document.createElement('div');
      header.className = 'rem-cal-agenda-header';
      header.innerHTML = `<strong>📅 Schedule for ${this.selectedDateStr}</strong>`;
      this.calAgenda.appendChild(header);

      if (selectedEvents.length === 0) {
        const p = document.createElement('p');
        p.style.fontSize = '11px';
        p.style.color = 'var(--ink-soft)';
        p.style.margin = '6px 0 0';
        p.textContent = 'No vaccines, deworming, or vet visits scheduled on this date.';
        this.calAgenda.appendChild(p);
      } else {
        selectedEvents.forEach((ev) => {
          const row = document.createElement('div');
          row.className = 'item-card';
          row.style.marginTop = '8px';

          const info = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'item-card-title';
          title.textContent = `${ev.icon} ${ev.title}`;
          const meta = document.createElement('div');
          meta.className = 'item-card-meta';
          meta.textContent = ev.subtitle;
          info.appendChild(title);
          info.appendChild(meta);
          row.appendChild(info);

          if (ev.rawAppointment || ev.rawVaccine || ev.rawDeworming) {
            const icsBtn = document.createElement('button');
            icsBtn.type = 'button';
            icsBtn.className = 'dash-action-btn';
            icsBtn.style.fontSize = '9px';
            icsBtn.style.padding = '4px 8px';
            icsBtn.textContent = '📅 Export .ics';
            icsBtn.addEventListener('click', () => {
              if (ev.rawAppointment) {
                const ics = generateAppointmentICS(ev.rawAppointment, pet);
                this.downloadICSFile(ics, `${pet?.name || 'pet'}-vet-visit-${ev.date}.ics`);
              } else {
                const item = ev.rawVaccine || ev.rawDeworming;
                const label = ev.rawVaccine ? 'Vaccine Due' : 'Deworming Due';
                const ics = generateVaccineICS(item, pet, label);
                this.downloadICSFile(ics, `${pet?.name || 'pet'}-${item.name.toLowerCase().replace(/\s+/g, '-')}-${ev.date}.ics`);
              }
            });
            row.appendChild(icsBtn);
          }

          this.calAgenda.appendChild(row);
        });
      }
    }
  }

  renderRemindersView() {
    this.renderAlertsBanner();
    this.renderCalendarView();
    this.checkAndNotifyDueAlerts(false);

    const currentPetId = this.state.activePet;
    const pets = loadPets();
    const weightInput = document.querySelector('#dose-calc-weight');
    if (weightInput && !weightInput.value && pets[currentPetId]?.weight) {
      weightInput.value = pets[currentPetId].weight;
    }
    const data = loadReminders(currentPetId);

    // 1. Medications
    if (this.medicationsListContainer) {
      this.medicationsListContainer.textContent = '';
      if (data.medications.length === 0) {
        const p = document.createElement('p');
        p.style.color = 'var(--ink-soft)';
        p.style.fontSize = '12px';
        p.textContent = 'No active medications logged for this pet.';
        this.medicationsListContainer.appendChild(p);
      } else {
        data.medications.forEach((med) => {
          const item = document.createElement('div');
          item.className = 'item-card';

          const content = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'item-card-title';
          title.textContent = med.name;

          const meta = document.createElement('div');
          meta.className = 'item-card-meta';
          const lastGivenStr = med.lastGiven
            ? `Last given: ${new Date(med.lastGiven).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
            : 'Not recorded yet today';
          meta.textContent = `${med.dosage} (${med.frequency}) · ${lastGivenStr}`;

          content.appendChild(title);
          content.appendChild(meta);
          item.appendChild(content);

          const actionsDiv = document.createElement('div');
          actionsDiv.style.display = 'flex';
          actionsDiv.style.gap = '6px';
          actionsDiv.style.alignItems = 'center';

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'dash-action-btn';
          btn.style.fontSize = '9px';
          btn.style.padding = '4px 8px';
          btn.textContent = '✓ Mark Given';
          btn.addEventListener('click', () => {
            toggleMedicationGiven(med.id);
            this.renderRemindersView();
            this.createPixelBurst(btn);
            this.showToast(`Marked ${med.name} given today`);
            if (this.onReminderUpdated) this.onReminderUpdated();
          });
          actionsDiv.appendChild(btn);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'dash-action-btn';
          delBtn.style.fontSize = '9px';
          delBtn.style.padding = '4px 6px';
          delBtn.textContent = '🗑️';
          delBtn.title = 'Remove medication';
          delBtn.addEventListener('click', () => {
            if (confirm(`Remove ${med.name}?`)) {
              deleteMedication(med.id);
              this.renderRemindersView();
              this.showToast('Removed medication');
              if (this.onReminderUpdated) this.onReminderUpdated();
            }
          });
          actionsDiv.appendChild(delBtn);

          item.appendChild(actionsDiv);
          this.medicationsListContainer.appendChild(item);
        });
      }
    }

    // 2. Vaccines
    if (this.vaccinesListContainer) {
      this.vaccinesListContainer.textContent = '';
      if (data.vaccinations.length === 0) {
        const p = document.createElement('p');
        p.style.color = 'var(--ink-soft)';
        p.style.fontSize = '12px';
        p.textContent = 'No vaccination schedule recorded for this pet.';
        this.vaccinesListContainer.appendChild(p);
      } else {
        data.vaccinations.forEach((vac) => {
          const item = document.createElement('div');
          item.className = 'item-card';

          const content = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'item-card-title';
          title.textContent = vac.name;

          const badge = document.createElement('span');
          badge.className = `badge-pill ${vac.status === 'Overdue' ? 'badge-severe' : vac.status === 'Due Soon' ? 'badge-moderate' : 'badge-mild'}`;
          badge.textContent = vac.status;
          title.appendChild(badge);

          const meta = document.createElement('div');
          meta.className = 'item-card-meta';
          meta.textContent = `Given: ${vac.dateGiven} | Next Due: ${vac.nextDue}`;

          content.appendChild(title);
          content.appendChild(meta);
          item.appendChild(content);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'dash-action-btn';
          delBtn.style.fontSize = '9px';
          delBtn.style.padding = '4px 6px';
          delBtn.textContent = '🗑️';
          delBtn.title = 'Remove vaccine record';
          delBtn.addEventListener('click', () => {
            if (confirm(`Remove ${vac.name}?`)) {
              deleteVaccination(vac.id);
              this.renderRemindersView();
              this.showToast('Removed vaccine record');
              if (this.onReminderUpdated) this.onReminderUpdated();
            }
          });
          item.appendChild(delBtn);

          this.vaccinesListContainer.appendChild(item);
        });
      }
    }

    // 3. Deworming & Parasite Prevention
    if (this.dewormingListContainer) {
      this.dewormingListContainer.textContent = '';
      const dewormingList = data.deworming || [];
      if (dewormingList.length === 0) {
        const p = document.createElement('p');
        p.style.color = 'var(--ink-soft)';
        p.style.fontSize = '12px';
        p.textContent = 'No deworming or parasite treatments logged yet.';
        this.dewormingListContainer.appendChild(p);
      } else {
        dewormingList.forEach((dew) => {
          const item = document.createElement('div');
          item.className = 'item-card';

          const content = document.createElement('div');
          const title = document.createElement('div');
          title.className = 'item-card-title';
          title.textContent = dew.name;

          const badge = document.createElement('span');
          badge.className = `badge-pill ${dew.status === 'Overdue' ? 'badge-severe' : dew.status === 'Due Soon' ? 'badge-moderate' : 'badge-mild'}`;
          badge.textContent = dew.status || 'Current';
          title.appendChild(badge);

          const meta = document.createElement('div');
          meta.className = 'item-card-meta';
          meta.textContent = `${dew.type} (${dew.frequency}) · Given: ${dew.dateGiven} · Due: ${dew.nextDue}`;

          content.appendChild(title);
          content.appendChild(meta);
          item.appendChild(content);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'dash-action-btn';
          delBtn.style.fontSize = '9px';
          delBtn.style.padding = '4px 6px';
          delBtn.textContent = '🗑️';
          delBtn.title = 'Remove deworming entry';
          delBtn.addEventListener('click', () => {
            if (confirm(`Remove ${dew.name}?`)) {
              deleteDeworming(dew.id);
              this.renderRemindersView();
              this.showToast('Removed deworming entry');
              if (this.onReminderUpdated) this.onReminderUpdated();
            }
          });
          item.appendChild(delBtn);

          this.dewormingListContainer.appendChild(item);
        });
      }
    }
  }
}
