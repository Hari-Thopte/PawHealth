// Pet Health Timeline Manager
import { getPetTimeline, loadPets, generateAppointmentICS } from './storage.js';

export class TimelineManager {
  constructor(state, showToast, createPixelBurst) {
    this.state = state;
    this.showToast = showToast;
    this.createPixelBurst = createPixelBurst;

    this.container = document.querySelector('#timeline-feed-container');
    this.filterButtons = document.querySelectorAll('[data-timeline-filter]');
    this.searchInput = document.querySelector('#timeline-search-input');
    this.eventCountEl = document.querySelector('[data-timeline-count]');
    this.currentFilter = 'all';
    this.searchQuery = '';

    this.detailModal = document.querySelector('#timeline-detail-modal');

    this.initEventListeners();
  }

  initEventListeners() {
    this.filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filterButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentFilter = btn.dataset.timelineFilter || 'all';
        this.renderTimeline();
      });
    });

    if (this.searchInput) {
      this.searchInput.addEventListener('input', (e) => {
        this.searchQuery = (e.target.value || '').toLowerCase().trim();
        this.renderTimeline();
      });
    }

    document.querySelectorAll('[data-close-timeline-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeDetailModal());
    });
  }

  renderTimeline() {
    if (!this.container) return;
    const petId = this.state.activePet;
    const allEvents = getPetTimeline(petId);

    // Apply category filter
    let filtered = allEvents.filter((ev) => {
      if (this.currentFilter === 'all') return true;
      if (this.currentFilter === 'preventive') return ev.category === 'vaccine' || ev.category === 'deworming';
      if (this.currentFilter === 'meds') return ev.category === 'medication';
      if (this.currentFilter === 'vet') return ev.category === 'vet' || ev.category === 'appointment';
      if (this.currentFilter === 'weight') return ev.category === 'weight';
      if (this.currentFilter === 'symptoms') return ev.category === 'symptom' || ev.category === 'scan';
      return true;
    });

    // Apply search filter
    if (this.searchQuery) {
      filtered = filtered.filter((ev) => {
        const text = `${ev.title} ${ev.subtitle} ${ev.details || ''} ${ev.badge}`.toLowerCase();
        return text.includes(this.searchQuery);
      });
    }

    if (this.eventCountEl) {
      this.eventCountEl.textContent = `${filtered.length} event${filtered.length === 1 ? '' : 's'}`;
    }

    this.container.textContent = '';

    if (filtered.length === 0) {
      const emptyCard = document.createElement('div');
      emptyCard.className = 'timeline-empty-card';
      emptyCard.innerHTML = `
        <span style="font-size: 24px;">🐾</span>
        <strong>No events match this filter</strong>
        <p>Record a vaccination, weight check, medication, or clinical log to see it here.</p>
      `;
      this.container.appendChild(emptyCard);
      return;
    }

    filtered.forEach((ev) => {
      const item = document.createElement('article');
      item.className = `timeline-item ${ev.isUpcoming ? 'is-upcoming' : ''}`;
      item.dataset.eventId = ev.id;

      // Icon & line connector
      const iconWrap = document.createElement('div');
      iconWrap.className = 'timeline-icon-wrap';
      iconWrap.innerHTML = `<span>${ev.icon}</span>`;

      // Content box
      const content = document.createElement('div');
      content.className = 'timeline-content';

      const headerRow = document.createElement('div');
      headerRow.className = 'timeline-header-row';

      const titleGroup = document.createElement('div');
      const title = document.createElement('h4');
      title.className = 'timeline-title';
      title.textContent = ev.title;

      const dateBadge = document.createElement('span');
      dateBadge.className = 'timeline-date-stamp';
      dateBadge.textContent = ev.date;

      titleGroup.appendChild(title);
      titleGroup.appendChild(dateBadge);

      const categoryBadge = document.createElement('span');
      categoryBadge.className = `timeline-badge ${ev.badgeClass || 'green'}`;
      categoryBadge.textContent = ev.badge;

      headerRow.appendChild(titleGroup);
      headerRow.appendChild(categoryBadge);

      const subtitle = document.createElement('p');
      subtitle.className = 'timeline-subtitle';
      subtitle.textContent = ev.subtitle;

      content.appendChild(headerRow);
      content.appendChild(subtitle);

      // Actions row (Details button & calendar export if appointment)
      const actionRow = document.createElement('div');
      actionRow.className = 'timeline-actions-row';

      const btnDetail = document.createElement('button');
      btnDetail.type = 'button';
      btnDetail.className = 'timeline-link-btn';
      btnDetail.textContent = 'View Details →';
      btnDetail.addEventListener('click', () => this.openDetailModal(ev));
      actionRow.appendChild(btnDetail);

      if (ev.rawAppointment && ev.isUpcoming) {
        const btnCal = document.createElement('button');
        btnCal.type = 'button';
        btnCal.className = 'timeline-link-btn pink';
        btnCal.textContent = '📅 Add to Calendar (.ics)';
        btnCal.addEventListener('click', (e) => {
          e.stopPropagation();
          const pets = loadPets();
          const icsData = generateAppointmentICS(ev.rawAppointment, pets[this.state.activePet]);
          const blob = new Blob([icsData], { type: 'text/calendar;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `vet-appointment-${ev.rawAppointment.date}.ics`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          this.showToast('Downloaded calendar appointment');
        });
        actionRow.appendChild(btnCal);
      }

      content.appendChild(actionRow);

      item.appendChild(iconWrap);
      item.appendChild(content);

      this.container.appendChild(item);
    });
  }

  openDetailModal(ev) {
    if (!this.detailModal) return;
    this.detailModal.hidden = false;
    document.body.style.overflow = 'hidden';

    const titleEl = this.detailModal.querySelector('#td-title');
    const badgeEl = this.detailModal.querySelector('#td-badge');
    const dateEl = this.detailModal.querySelector('#td-date');
    const subEl = this.detailModal.querySelector('#td-subtitle');
    const descEl = this.detailModal.querySelector('#td-details');
    const iconEl = this.detailModal.querySelector('#td-icon');

    if (titleEl) titleEl.textContent = ev.title;
    if (badgeEl) {
      badgeEl.textContent = ev.badge;
      badgeEl.className = `timeline-badge ${ev.badgeClass || 'green'}`;
    }
    if (dateEl) dateEl.textContent = ev.date;
    if (subEl) subEl.textContent = ev.subtitle;
    if (descEl) descEl.textContent = ev.details || 'No additional notes logged for this entry.';
    if (iconEl) iconEl.textContent = ev.icon;
  }

  closeDetailModal() {
    if (this.detailModal) this.detailModal.hidden = true;
    document.body.style.overflow = '';
  }
}
