// Growth Analytics Module: Weight Trajectories & Breed Corridors
import { loadWeightLogs, addWeightLog, loadPets, savePet, getLocalDateString, escapeHTML } from './storage.js';
import { getBreedData, getAllBreeds } from './breeds.js';
import { assertCanPerform } from './household.js';

export class GrowthAnalyticsManager {
  constructor(state, showToast, onWeightLogged) {
    this.state = state;
    this.showToast = showToast;
    this.onWeightLogged = onWeightLogged;

    this.modal = document.querySelector('#growth-modal');
    this.chartContainer = document.querySelector('#growth-chart-svg-container');
    this.summaryContainer = document.querySelector('#growth-summary-cards');
    this.quickAddForm = document.querySelector('#growth-quick-add-form');
    this.breedSelect = document.querySelector('#growth-breed-select');
    this.modeButtons = document.querySelectorAll('[data-growth-mode]');

    this.chartMode = 'history'; // 'history' | 'breed-curve'
    this.selectedBreedKey = null;

    this.populateBreedSelect();
    this.initEventListeners();
  }

  populateBreedSelect() {
    if (!this.breedSelect) return;
    this.breedSelect.textContent = '';
    const all = getAllBreeds();
    all.forEach(([key, info]) => {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = `${info.species}: ${info.name} (${info.weightRange})`;
      this.breedSelect.appendChild(opt);
    });
  }

  initEventListeners() {
    // Open modal triggers
    document.querySelectorAll('[data-open-growth]').forEach((el) => {
      el.addEventListener('click', () => this.openGrowthModal());
    });
    document.querySelectorAll('[data-close-growth-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeGrowthModal());
    });

    if (this.breedSelect) {
      this.breedSelect.addEventListener('change', () => {
        this.selectedBreedKey = this.breedSelect.value;
        this.renderGrowthAnalytics(false);
      });
    }

    this.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.modeButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.chartMode = btn.dataset.growthMode || 'history';
        this.renderGrowthAnalytics(false);
      });
    });

    // Quick add weigh-in from growth modal
    if (this.quickAddForm) {
      this.quickAddForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!assertCanPerform('canLog', this.showToast)) return;
        const weightInput = this.quickAddForm.querySelector('#growth-add-weight');
        const bcsInput = this.quickAddForm.querySelector('#growth-add-bcs');
        const notesInput = this.quickAddForm.querySelector('#growth-add-notes');

        const weightVal = parseFloat(weightInput?.value);
        if (isNaN(weightVal) || weightVal <= 0) {
          alert('Please enter a valid weight in kg.');
          return;
        }

        const currentPetId = this.state.activePet;
        addWeightLog({
          petId: currentPetId,
          date: getLocalDateString(),
          weight: weightVal,
          conditionScore: bcsInput?.value || '5/9 (Ideal)',
          notes: notesInput?.value ? notesInput.value.trim() : 'Logged from Growth Analytics'
        });

        // Update active pet profile weight
        const pets = loadPets();
        if (pets[currentPetId]) {
          pets[currentPetId].weight = weightVal;
          savePet(pets[currentPetId]);
        }

        this.quickAddForm.reset();
        this.showToast(`Logged weigh-in of ${weightVal} kg`);
        this.renderGrowthAnalytics();
        if (this.onWeightLogged) this.onWeightLogged();
      });
    }
  }

  openGrowthModal() {
    if (!this.modal) return;
    this.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    this.renderGrowthAnalytics();
  }

  closeGrowthModal() {
    if (this.modal) this.modal.hidden = true;
    document.body.style.overflow = '';
  }

  // Parse breed weight range like "25 - 34 kg" or "3.5 - 5.5 kg"
  parseBreedRange(weightRangeStr) {
    if (!weightRangeStr) return { min: 4, max: 8, mid: 6 };
    const match = weightRangeStr.match(/([\d.]+)\s*-\s*([\d.]+)/);
    if (match) {
      const min = parseFloat(match[1]);
      const max = parseFloat(match[2]);
      return { min, max, mid: Number(((min + max) / 2).toFixed(1)) };
    }
    const single = parseFloat(weightRangeStr);
    if (!isNaN(single)) {
      return { min: Number((single * 0.85).toFixed(1)), max: Number((single * 1.15).toFixed(1)), mid: single };
    }
    return { min: 5, max: 10, mid: 7.5 };
  }

  renderGrowthAnalytics(resetBreedToPet = true) {
    const currentPetId = this.state.activePet;
    const pets = loadPets();
    const pet = pets[currentPetId];
    if (!pet) return;

    if (resetBreedToPet || !this.selectedBreedKey) {
      const defaultFallback = String(pet.species || '').toLowerCase() === 'cat' ? 'mixed-cat' : 'mixed-dog';
      const candidate = (pet.breed || defaultFallback).toLowerCase().replace(/[\s_]+/g, '-');
      this.selectedBreedKey = (this.breedSelect && [...this.breedSelect.options].some((o) => o.value === candidate))
        ? candidate
        : defaultFallback;
      if (this.breedSelect) {
        this.breedSelect.value = this.selectedBreedKey;
      }
    }

    // Set pet name & metadata
    const petNameEl = document.querySelector('[data-growth-pet-name]');
    if (petNameEl) petNameEl.textContent = pet.name;
    const petMetaEl = document.querySelector('[data-growth-pet-meta]');
    if (petMetaEl) {
      petMetaEl.textContent = `${pet.species} · ${pet.breedDisplay || pet.breed || 'Mixed Breed'} · ${pet.age} yrs`;
    }

    const breedInfo = getBreedData(this.selectedBreedKey, pet.species);
    const breedRange = this.parseBreedRange(breedInfo.weightRange);
    const weights = loadWeightLogs(currentPetId);

    // Sort chronologically ascending for time-series charting
    const sortedWeights = [...weights].sort((a, b) => new Date(a.date) - new Date(b.date));

    // Current weight assessment
    const currentWeight = sortedWeights.length > 0
      ? sortedWeights[sortedWeights.length - 1].weight
      : pet.weight;

    let statusText = 'Ideal Weight Corridor';
    let statusClass = 'corridor-ideal';
    let statusDiff = '';

    if (currentWeight < breedRange.min) {
      const diff = (breedRange.min - currentWeight).toFixed(1);
      statusText = `Underweight (${diff} kg below breed min)`;
      statusClass = 'corridor-under';
      statusDiff = `-${diff} kg`;
    } else if (currentWeight > breedRange.max) {
      const diff = (currentWeight - breedRange.max).toFixed(1);
      statusText = `Above Breed Target (+${diff} kg over breed max)`;
      statusClass = 'corridor-over';
      statusDiff = `+${diff} kg`;
    } else {
      statusText = 'Within Healthy Breed Corridor';
      statusClass = 'corridor-ideal';
      statusDiff = 'Optimal';
    }

    // 30-Day Growth Delta
    let delta30 = '0.0 kg';
    if (sortedWeights.length >= 2) {
      const latest = sortedWeights[sortedWeights.length - 1].weight;
      const prev = sortedWeights[0].weight;
      const diff = (latest - prev).toFixed(1);
      delta30 = `${Number(diff) > 0 ? '+' : ''}${diff} kg`;
    }

    // Render Summary Cards
    if (this.summaryContainer) {
      this.summaryContainer.innerHTML = `
        <div class="growth-card">
          <small>CURRENT WEIGHT</small>
          <strong class="growth-val">${currentWeight} <span style="font-size: 14px;">kg</span></strong>
          <span class="growth-status ${statusClass}">${statusText}</span>
        </div>

        <div class="growth-card">
          <small>BREED REFERENCE RANGE</small>
          <strong class="growth-val" style="color: var(--teal);">${breedRange.min} - ${breedRange.max} <span style="font-size: 14px;">kg</span></strong>
          <span style="font-size: 10px; color: var(--ink-soft);">${escapeHTML(breedInfo.name)} standard</span>
        </div>

        <div class="growth-card">
          <small>30-DAY WEIGHT DELTA</small>
          <strong class="growth-val" style="color: ${delta30.startsWith('+') ? 'var(--pink-deep)' : 'var(--green)'};">${delta30}</strong>
          <span style="font-size: 10px; color: var(--ink-soft);">${sortedWeights.length} weigh-in checkpoints</span>
        </div>

        <div class="growth-card">
          <small>BODY CONDITION (BCS)</small>
          <strong class="growth-val" style="color: var(--yellow);">
            ${escapeHTML(sortedWeights.length > 0 ? (sortedWeights[sortedWeights.length - 1].conditionScore || '5/9 (Ideal)') : '5/9 (Ideal)')}
          </strong>
          <span style="font-size: 10px; color: var(--ink-soft);">Rib cage palpation score</span>
        </div>
      `;
    }

    // Render Visual SVG Chart
    if (this.chartMode === 'breed-curve') {
      this.renderBreedGrowthCurve(breedInfo, breedRange, currentWeight, pet);
    } else {
      this.renderSVGChart(sortedWeights, breedRange, currentWeight, pet);
    }
  }

  renderBreedGrowthCurve(breedInfo, breedRange, currentWeight, pet) {
    if (!this.chartContainer) return;

    // Standard mammalian sigmoidal growth fractions by age in months
    // Large/medium dogs mature ~14-18m; small dogs & cats mature ~10-12m
    const isLarge = breedRange.max >= 20;
    const milestones = isLarge
      ? [
          { month: 2, label: '2m', frac: 0.20 },
          { month: 4, label: '4m', frac: 0.44 },
          { month: 6, label: '6m', frac: 0.66 },
          { month: 9, label: '9m', frac: 0.82 },
          { month: 12, label: '12m', frac: 0.92 },
          { month: 18, label: '18m', frac: 0.98 },
          { month: 24, label: '24m+', frac: 1.00 }
        ]
      : [
          { month: 2, label: '2m', frac: 0.25 },
          { month: 4, label: '4m', frac: 0.52 },
          { month: 6, label: '6m', frac: 0.76 },
          { month: 9, label: '9m', frac: 0.90 },
          { month: 12, label: '12m', frac: 0.98 },
          { month: 18, label: '18m', frac: 1.00 },
          { month: 24, label: '24m+', frac: 1.00 }
        ];

    const svgWidth = 620;
    const svgHeight = 260;
    const padX = 50;
    const padY = 40;
    const drawWidth = svgWidth - padX * 2;
    const drawHeight = svgHeight - padY * 2;

    const maxW = Math.ceil(Math.max(breedRange.max, currentWeight) + 2);
    const minW = 0;
    const span = maxW - minW || 1;

    const getXByMonth = (month) => padX + ((Math.min(24, Math.max(2, month)) - 2) / 22) * drawWidth;
    const getY = (val) => padY + drawHeight - ((val - minW) / span) * drawHeight;

    const upperPts = milestones.map((m) => `${getXByMonth(m.month)},${getY(breedRange.max * m.frac)}`);
    const lowerPts = [...milestones].reverse().map((m) => `${getXByMonth(m.month)},${getY(breedRange.min * m.frac)}`);
    const corridorPoly = [...upperPts, ...lowerPts].join(' ');
    const midLine = milestones.map((m) => `${getXByMonth(m.month)},${getY(breedRange.mid * m.frac)}`).join(' ');

    // Plot active pet's current age (in months, clamped to 24m+) and weight on the same proportional month scale
    const petMonths = Math.min(24, Math.max(2, Math.round((Number(pet.age) || 1) * 12)));
    const petX = getXByMonth(petMonths);
    const petY = getY(currentWeight);

    this.chartContainer.innerHTML = `
      <div style="font-size: 9.5px; color: var(--ink-soft); margin-bottom: 6px;">
        Approximate breed growth band (generalized size-class estimate for ${escapeHTML(breedInfo.name)}; consult your vet for individual growth targets).
      </div>
      <svg viewBox="0 0 ${svgWidth} ${svgHeight}" class="growth-chart-svg" style="width: 100%; height: auto; display: block; overflow: visible;">
        <defs>
          <linearGradient id="breedCurveGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--teal)" stop-opacity="0.32" />
            <stop offset="100%" stop-color="var(--green)" stop-opacity="0.10" />
          </linearGradient>
        </defs>

        <line x1="${padX}" y1="${getY(0)}" x2="${svgWidth - padX}" y2="${getY(0)}" stroke="var(--line)" stroke-dasharray="3,3" />
        <text x="${padX - 8}" y="${getY(0) + 4}" font-size="9" text-anchor="end" fill="var(--ink-soft)">0kg</text>

        <line x1="${padX}" y1="${getY(maxW / 2)}" x2="${svgWidth - padX}" y2="${getY(maxW / 2)}" stroke="var(--line)" stroke-dasharray="3,3" />
        <text x="${padX - 8}" y="${getY(maxW / 2) + 4}" font-size="9" text-anchor="end" fill="var(--ink-soft)">${(maxW / 2).toFixed(0)}kg</text>

        <line x1="${padX}" y1="${getY(maxW)}" x2="${svgWidth - padX}" y2="${getY(maxW)}" stroke="var(--line)" stroke-dasharray="3,3" />
        <text x="${padX - 8}" y="${getY(maxW) + 4}" font-size="9" text-anchor="end" fill="var(--ink-soft)">${maxW}kg</text>

        <!-- Breed Growth Corridor Polygon -->
        <polygon points="${corridorPoly}" fill="url(#breedCurveGrad)" stroke="var(--teal)" stroke-width="1.2" stroke-dasharray="4,3" />
        <polyline fill="none" stroke="var(--teal)" stroke-width="2" points="${midLine}" />

        ${milestones.map((m) => `
          <text x="${getXByMonth(m.month)}" y="${svgHeight - 12}" font-size="9" text-anchor="middle" fill="var(--ink-soft)">${m.label}</text>
          <circle cx="${getXByMonth(m.month)}" cy="${getY(breedRange.mid * m.frac)}" r="3" fill="var(--teal)" />
        `).join('')}

        <!-- Active Pet Marker -->
        <circle cx="${petX}" cy="${petY}" r="9" fill="var(--pink-deep)" opacity="0.22" />
        <circle cx="${petX}" cy="${petY}" r="5.5" fill="var(--pink-deep)" stroke="#fff" stroke-width="2" />
        <text x="${petX}" y="${petY - 11}" font-size="10" font-weight="bold" text-anchor="middle" fill="var(--pink-deep)">${escapeHTML(pet.name)}: ${Number(currentWeight)}kg (${escapeHTML(pet.age)}y)</text>
      </svg>
    `;
  }

  renderSVGChart(weights, breedRange, currentWeight, pet) {
    if (!this.chartContainer) return;

    // Minimum 2 points for a curve; if only 1 or 0, generate reasonable prior baseline
    let chartData = weights.map((w) => ({
      date: w.date,
      weight: w.weight,
      bcs: w.conditionScore || '5/9'
    }));

    if (chartData.length === 0) {
      chartData = [
        { date: 'Previous', weight: breedRange.mid, bcs: '5/9' },
        { date: 'Current', weight: currentWeight, bcs: '5/9' }
      ];
    } else if (chartData.length === 1) {
      chartData.unshift({
        date: 'Initial',
        weight: Number((chartData[0].weight * 0.98).toFixed(1)),
        bcs: '5/9'
      });
    }

    const svgWidth = 620;
    const svgHeight = 260;
    const padX = 50;
    const padY = 40;
    const drawWidth = svgWidth - padX * 2;
    const drawHeight = svgHeight - padY * 2;

    // Determine scale min/max with padding
    const allWeights = chartData.map((d) => d.weight).concat([breedRange.min, breedRange.max]);
    const minW = Math.max(0, Math.floor(Math.min(...allWeights) - 2));
    const maxW = Math.ceil(Math.max(...allWeights) + 2);
    const weightSpan = maxW - minW || 1;

    const getY = (val) => padY + drawHeight - ((val - minW) / weightSpan) * drawHeight;
    const getX = (idx, total) => padX + (idx / Math.max(1, total - 1)) * drawWidth;

    const breedMinY = getY(breedRange.min);
    const breedMaxY = getY(breedRange.max);

    // Build data points
    const points = chartData.map((d, i) => ({
      x: getX(i, chartData.length),
      y: getY(d.weight),
      date: d.date,
      weight: d.weight,
      bcs: d.bcs
    }));

    const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');

    // SVG Template
    this.chartContainer.innerHTML = `
      <svg viewBox="0 0 ${svgWidth} ${svgHeight}" class="growth-chart-svg" style="width: 100%; height: auto; display: block; overflow: visible;">
        <defs>
          <linearGradient id="corridorGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--teal)" stop-opacity="0.18" />
            <stop offset="100%" stop-color="var(--green)" stop-opacity="0.08" />
          </linearGradient>
          <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="var(--pink-deep)" />
            <stop offset="100%" stop-color="var(--yellow)" />
          </linearGradient>
        </defs>

        <!-- Grid lines & Y-Axis values -->
        <line x1="${padX}" y1="${getY(minW)}" x2="${svgWidth - padX}" y2="${getY(minW)}" stroke="var(--line)" stroke-dasharray="3,3" />
        <text x="${padX - 8}" y="${getY(minW) + 4}" font-size="9" text-anchor="end" fill="var(--ink-soft)">${minW}kg</text>

        <line x1="${padX}" y1="${getY((minW + maxW) / 2)}" x2="${svgWidth - padX}" y2="${getY((minW + maxW) / 2)}" stroke="var(--line)" stroke-dasharray="3,3" />
        <text x="${padX - 8}" y="${getY((minW + maxW) / 2) + 4}" font-size="9" text-anchor="end" fill="var(--ink-soft)">${((minW + maxW) / 2).toFixed(1)}kg</text>

        <line x1="${padX}" y1="${getY(maxW)}" x2="${svgWidth - padX}" y2="${getY(maxW)}" stroke="var(--line)" stroke-dasharray="3,3" />
        <text x="${padX - 8}" y="${getY(maxW) + 4}" font-size="9" text-anchor="end" fill="var(--ink-soft)">${maxW}kg</text>

        <!-- Breed Standard Reference Corridor (Shaded Rect & Target Lines) -->
        <rect x="${padX}" y="${breedMaxY}" width="${drawWidth}" height="${breedMinY - breedMaxY}" fill="url(#corridorGrad)" />
        <line x1="${padX}" y1="${breedMaxY}" x2="${svgWidth - padX}" y2="${breedMaxY}" stroke="var(--teal)" stroke-width="1.5" stroke-dasharray="4,4" />
        <text x="${svgWidth - padX + 6}" y="${breedMaxY + 3}" font-size="8.5" fill="var(--teal)" font-weight="bold">Breed Max (${breedRange.max}kg)</text>

        <line x1="${padX}" y1="${breedMinY}" x2="${svgWidth - padX}" y2="${breedMinY}" stroke="var(--teal)" stroke-width="1.5" stroke-dasharray="4,4" />
        <text x="${svgWidth - padX + 6}" y="${breedMinY + 3}" font-size="8.5" fill="var(--teal)" font-weight="bold">Breed Min (${breedRange.min}kg)</text>

        <!-- Pet Actual Weight Polyline -->
        <polyline fill="none" stroke="url(#lineGrad)" stroke-width="3" points="${polylineStr}" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Data Point Nodes -->
        ${points.map((p, idx) => `
          <g class="chart-point" tabindex="0">
            <circle cx="${p.x}" cy="${p.y}" r="5" fill="var(--pink-deep)" stroke="#fff" stroke-width="2" />
            <circle cx="${p.x}" cy="${p.y}" r="8" fill="var(--pink-deep)" opacity="0.2" />
            <text x="${p.x}" y="${p.y - 10}" font-size="10" font-weight="bold" text-anchor="middle" fill="var(--ink)">${p.weight}kg</text>
            <text x="${p.x}" y="${svgHeight - 12}" font-size="9" text-anchor="middle" fill="var(--ink-soft)">${p.date.slice(5)}</text>
          </g>
        `).join('')}
      </svg>
    `;
  }
}
