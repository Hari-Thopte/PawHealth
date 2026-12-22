// PawHealth — Main Application Orchestrator
import { getBreedData } from './breeds.js';
import {
  loadPets,
  getActivePetId,
  loadSymptoms,
  loadReminders,
  loadAppointments,
  loadWeightLogs,
  loadAppetiteLogs,
  resetDemoData
} from './storage.js';
import { generateBinaryVetPDF } from './pdf.js';
import { PetManager } from './pet-manager.js';
import { LogsManager } from './logs-manager.js';
import { RemindersManager } from './reminders-manager.js';
import { ScanController } from './scan-controller.js';
import { CloudSyncManager } from './cloud-sync.js';
import { TimelineManager } from './timeline-manager.js';
import { EmergencyManager } from './emergency-manager.js';
import { SymptomTriageManager } from './symptom-triage.js';
import { GrowthAnalyticsManager } from './growth-analytics.js';
import { VetPrepManager } from './vet-prep.js';
import { PhotoTimelineManager } from './photo-timeline.js';
import { HouseholdManager, resetHousehold } from './household.js';
import { AccountManager } from './auth-db.js';

// DOM Elements
const root = document.documentElement;
const themeToggle = document.querySelector('.theme-toggle');
const themeColor = document.querySelector('meta[name="theme-color"]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Pixel burst animation
export function createPixelBurst(target, symbols = ['♥', '✦', '▪', '+']) {
  if (reducedMotion.matches || !target) return;
  const rect = target.getBoundingClientRect();
  const burst = document.createElement('span');
  burst.className = 'pixel-burst';
  burst.style.left = `${rect.left + rect.width / 2}px`;
  burst.style.top = `${rect.top + rect.height / 2}px`;
  for (let index = 0; index < 10; index += 1) {
    const particle = document.createElement('span');
    const angle = (Math.PI * 2 * index) / 10;
    const distance = 28 + (index % 3) * 11;
    particle.textContent = symbols[index % symbols.length];
    particle.style.setProperty('--burst-x', `${Math.cos(angle) * distance}px`);
    particle.style.setProperty('--burst-y', `${Math.sin(angle) * distance}px`);
    particle.style.setProperty('--burst-rotate', `${index * 37}deg`);
    burst.appendChild(particle);
  }
  document.body.appendChild(burst);
  window.setTimeout(() => burst.remove(), 900);
}

// Theme handling
function setTheme(theme) {
  root.dataset.theme = theme;
  const dark = theme === 'dark';
  themeToggle?.setAttribute('aria-pressed', String(dark));
  themeToggle?.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
  if (themeColor) themeColor.setAttribute('content', dark ? '#160f1d' : '#fff8f5');
  localStorage.setItem('pawhealth-theme', theme);
}

const savedTheme = localStorage.getItem('pawhealth-theme');
const preferredTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
setTheme(savedTheme || preferredTheme);
themeToggle?.addEventListener('click', () => {
  setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  createPixelBurst(themeToggle, ['✦', '▪', '+']);
});

// App State
let pets = loadPets();
const state = {
  activePet: getActivePetId(),
  range: '7D',
  lastUpdated: Date.now(),
  scanning: false,
  showVisionHud: true,
  latestVisionResult: null
};

if (!pets[state.activePet]) {
  state.activePet = Object.keys(pets)[0] || 'milo';
}

const formatNumber = new Intl.NumberFormat('en-US');
const metricTargets = Object.fromEntries(
  [...document.querySelectorAll('[data-metric]')].map((el) => [el.dataset.metric, el])
);

// Helpers
function activityChange(pet) {
  if (!pet.usual) return 0;
  return Math.round(((pet.today - pet.usual) / pet.usual) * 100);
}

function statusFor(type, value) {
  if (type === 'risk') return value <= 25 ? 'Low risk' : value <= 50 ? 'Moderate' : 'Attention';
  if (type === 'pain') return value <= 20 ? 'Few signs' : value <= 45 ? 'Monitor' : 'Review';
  return value >= 75 ? 'Good' : value >= 55 ? 'Fair' : 'Below baseline';
}

function updateValue(target, value, suffix = '') {
  if (!target) return;
  const next = `${value}${suffix}`;
  if (target.dataset.value === next) return;
  target.dataset.value = next;
  target.textContent = '';
  target.appendChild(document.createTextNode(String(value)));
  if (suffix) {
    const span = document.createElement('span');
    span.textContent = suffix;
    target.appendChild(span);
  }
  target.animate(
    [{ opacity: 0.35, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
    { duration: 300, easing: 'steps(5)' }
  );
}

function updateMetricBars() {
  pets = loadPets();
  const pet = pets[state.activePet];
  if (!pet) return;
  const values = { pink: pet.risk, orange: pet.pain, green: pet.activity };
  Object.entries(values).forEach(([className, value]) => {
    document.querySelectorAll(`.metric-card.${className} .pixel-bars span`).forEach((bar, index) => {
      const scale = 0.46 + index * 0.14;
      bar.style.height = `${Math.max(5, Math.round((value / 100) * 34 * scale))}px`;
    });
  });
}

function insightFor(pet) {
  const change = activityChange(pet);
  if (pet.pain >= 38 || change <= -20) {
    return {
      title: 'Possible discomfort indicators',
      level: 'MONITOR',
      copy: `${pet.name} is moving a little less than usual, with a slight posture shift. Monitor for the next 24–48 hours.`,
      reasons: [`↘ Activity ${change}%`, `⌁ ${pet.posture || 'Posture shift'}`, `◷ ${pet.observationAge || 'Recent check'}`]
    };
  }
  return {
    title: 'Behavior looks consistent',
    level: 'STABLE',
    copy: `${pet.name} is staying close to their personal baseline. No significant observable posture changes are showing right now.`,
    reasons: [`↗ Activity ${change >= 0 ? '+' : ''}${change}%`, `✓ ${pet.posture || 'Balanced posture'}`, `◷ ${pet.observationAge || 'Checked today'}`]
  };
}

function renderChart(animate = true) {
  pets = loadPets();
  const pet = pets[state.activePet];
  if (!pet || !pet.trends) return;
  const values = pet.trends[state.range] || [50, 60, 70, 65, 80, 75, 76];
  const labels = state.range === '7D'
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['12a', '4a', '8a', '12p', '4p', '8p', 'Now'];

  const points = values.map((val, index) => ({
    x: (520 / Math.max(1, values.length - 1)) * index,
    y: 172 - (val / 100) * 152,
    value: val
  }));

  const path = points.map((p, index) => `${index ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const line = document.querySelector('.chart-path');
  const area = document.querySelector('.chart-area');
  if (line) line.setAttribute('d', path);
  if (area) area.setAttribute('d', `${path} L520 190 L0 190Z`);

  const pointsContainer = document.querySelector('.chart-points');
  if (pointsContainer) {
    pointsContainer.textContent = '';
    points.forEach((p, idx) => {
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', p.x.toFixed(1));
      circle.setAttribute('cy', p.y.toFixed(1));
      circle.setAttribute('r', '5');
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = `${labels[idx]}: ${p.value}%`;
      circle.appendChild(title);
      pointsContainer.appendChild(circle);
    });
  }

  const xContainer = document.querySelector('.chart-x');
  if (xContainer) {
    xContainer.textContent = '';
    labels.forEach((label) => {
      const span = document.createElement('span');
      span.textContent = label;
      xContainer.appendChild(span);
    });
  }

  const chartTitle = document.querySelector('[data-chart-title]');
  if (chartTitle) chartTitle.textContent = state.range === '7D' ? 'Weekly activity' : 'Today’s activity';

  if (animate && line) {
    line.animate(
      [{ opacity: 0.15, strokeDasharray: '6 8' }, { opacity: 1, strokeDasharray: '0 0' }],
      { duration: 450, easing: 'steps(8)' }
    );
  }
}

function renderBreedBaseline(pet) {
  const breedInfo = getBreedData(pet.breed);
  const breedTitleEl = document.querySelector('[data-breed-name-display]');
  if (breedTitleEl) breedTitleEl.textContent = breedInfo.name;

  const tagsContainer = document.querySelector('[data-breed-tags]');
  if (tagsContainer) {
    tagsContainer.textContent = '';
    const tags = [
      `Weight: ${breedInfo.weightRange}`,
      `Resting RR: ${breedInfo.restRespiratoryRate}`,
      `Target: ${breedInfo.usualActivity} units`
    ];
    tags.forEach((t) => {
      const span = document.createElement('span');
      span.className = 'breed-tag';
      span.textContent = t;
      tagsContainer.appendChild(span);
    });
  }

  const watchpointsContainer = document.querySelector('[data-breed-watchpoints]');
  if (watchpointsContainer) {
    watchpointsContainer.textContent = '';
    (breedInfo.vulnerabilities || []).forEach((vuln) => {
      const li = document.createElement('li');
      li.textContent = vuln;
      watchpointsContainer.appendChild(li);
    });
  }
}

export function renderDashboard(animate = true) {
  pets = loadPets();
  const pet = pets[state.activePet];
  if (!pet) return;

  const change = activityChange(pet);
  document.querySelectorAll('[data-pet-name]').forEach((el) => { el.textContent = pet.name; });
  document.querySelectorAll('[data-active-pet-label]').forEach((el) => { el.textContent = pet.name; });

  const petArt = document.querySelector('[data-pet-art]');
  if (petArt) {
    petArt.textContent = pet.art || '🐕';
    petArt.setAttribute('aria-label', `${pet.name} the ${pet.species.toLowerCase()}`);
  }

  updateValue(metricTargets.risk, pet.risk, '%');
  updateValue(metricTargets.pain, pet.pain, '%');
  updateValue(metricTargets.activity, pet.activity, '%');
  updateValue(metricTargets.steps, formatNumber.format(pet.today));
  updateValue(metricTargets.usual, formatNumber.format(pet.usual));
  updateValue(metricTargets.today, formatNumber.format(pet.today));
  updateValue(metricTargets.change, `${change > 0 ? '+' : ''}${change}`, '%');

  if (metricTargets.change) {
    metricTargets.change.classList.toggle('positive-text', change >= 0);
  }

  const statusRisk = document.querySelector('[data-status="risk"]');
  if (statusRisk) statusRisk.textContent = statusFor('risk', pet.risk);
  const statusPain = document.querySelector('[data-status="pain"]');
  if (statusPain) statusPain.textContent = statusFor('pain', pet.pain);
  const statusActivity = document.querySelector('[data-status="activity"]');
  if (statusActivity) statusActivity.textContent = statusFor('activity', pet.activity);

  updateMetricBars();

  const insight = insightFor(pet);
  const insTitle = document.querySelector('[data-insight-title]');
  if (insTitle) insTitle.textContent = insight.title;
  const insLevel = document.querySelector('[data-insight-level]');
  if (insLevel) insLevel.textContent = insight.level;

  const dashConfBadge = document.querySelector('[data-dashboard-confidence-badge]');
  if (dashConfBadge) {
    if (typeof pet.lastScanConfidence === 'number') {
      const isLLM = pet.lastScanMode === 'vision-llm';
      const lvl = pet.lastScanLevel || (pet.lastScanConfidence >= 78 ? 'HIGH' : pet.lastScanConfidence >= 55 ? 'MODERATE' : 'LOW');
      dashConfBadge.hidden = false;
      dashConfBadge.textContent = `Last Scan: ${pet.lastScanConfidence}% ${lvl} (${isLLM ? 'Gemini AI' : 'Rough Heuristic'})`;
      dashConfBadge.className = `badge-pill ${isLLM && lvl === 'HIGH' ? 'badge-mild' : 'badge-moderate'}`;
    } else {
      dashConfBadge.hidden = true;
    }
  }

  const insCopy = document.querySelector('[data-insight-copy]');
  if (insCopy) {
    insCopy.textContent = '';
    const em = document.createElement('em');
    em.textContent = pet.name;
    insCopy.appendChild(em);
    insCopy.appendChild(document.createTextNode(` ${insight.copy.slice(pet.name.length + 1)}`));
  }

  const reasonsContainer = document.querySelector('[data-reasons]');
  if (reasonsContainer) {
    reasonsContainer.textContent = '';
    insight.reasons.forEach((r) => {
      const span = document.createElement('span');
      span.textContent = r;
      reasonsContainer.appendChild(span);
    });
  }

  renderChart(animate);
  renderBreedBaseline(pet);
  if (typeof timelineManager !== 'undefined' && timelineManager) {
    timelineManager.renderTimeline();
  }
  if (typeof growthAnalyticsManager !== 'undefined' && growthAnalyticsManager) {
    growthAnalyticsManager.renderGrowthAnalytics();
  }
  if (typeof remindersManager !== 'undefined' && remindersManager) {
    remindersManager.checkAndNotifyDueAlerts(false);
  }
}

function renderTimestamp() {
  const seconds = Math.floor((Date.now() - state.lastUpdated) / 1000);
  const label = seconds < 10 ? 'Updated just now' : seconds < 60 ? `Updated ${seconds}s ago` : `Updated ${Math.floor(seconds / 60)}m ago`;
  const el = document.querySelector('[data-last-updated]');
  if (el) el.textContent = label;
}

const curDateEl = document.querySelector('[data-current-date]');
if (curDateEl) {
  curDateEl.textContent = new Intl.DateTimeFormat('en-US', {
    weekday: 'long', day: 'numeric', month: 'long'
  }).format(new Date());
}

export function showToast(message) {
  const toast = document.querySelector('.app-toast');
  if (!toast) return;
  const small = toast.querySelector('small');
  if (small) small.textContent = message;
  toast.hidden = false;
  toast.animate(
    [{ opacity: 0, transform: 'translate(0, 12px)' }, { opacity: 1, transform: 'translate(0, 0)' }],
    { duration: 300, easing: 'steps(5)' }
  );
  window.setTimeout(() => { toast.hidden = true; }, 4000);
}

// Instantiate Submodules
let timelineManager;
let growthAnalyticsManager;
let remindersManager;

const petManager = new PetManager(state, () => {
  state.lastUpdated = Date.now();
  renderDashboard();
  renderTimestamp();
}, showToast, createPixelBurst);

const logsManager = new LogsManager(state, showToast, () => {
  renderDashboard();
});

remindersManager = new RemindersManager(state, showToast, createPixelBurst, () => {
  renderDashboard();
});

const scanController = new ScanController(state, showToast, () => {
  renderDashboard();
  renderTimestamp();
});

const cloudSyncManager = new CloudSyncManager(state, showToast, () => {
  petManager.renderPetTabs();
  renderDashboard();
  renderTimestamp();
});

timelineManager = new TimelineManager(state, showToast, createPixelBurst);
const emergencyManager = new EmergencyManager(state, showToast);
const symptomTriageManager = new SymptomTriageManager(state, showToast);
growthAnalyticsManager = new GrowthAnalyticsManager(state, showToast, () => {
  renderDashboard();
  timelineManager.renderTimeline();
});
const vetPrepManager = new VetPrepManager(state, showToast);
const photoTimelineManager = new PhotoTimelineManager(state, showToast);
const householdManager = new HouseholdManager(
  state,
  showToast,
  (petId) => {
    petManager.selectPet(petId);
  },
  () => {
    renderDashboard(false);
  }
);
const accountManager = new AccountManager(showToast, () => {
  pets = loadPets();
  state.activePet = getActivePetId();
  petManager.renderPetTabs();
  renderDashboard(true);
  renderTimestamp();
});

// Range toggle (7D vs 24H)
document.querySelectorAll('.range-toggle button').forEach((button) => {
  button.addEventListener('click', () => {
    state.range = button.textContent.trim();
    document.querySelectorAll('.range-toggle button').forEach((item) => item.classList.toggle('active', item === button));
    renderChart();
  });
});

// Sidebar Navigation
document.querySelectorAll('.app-sidebar nav button').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.app-sidebar nav button').forEach((item) => item.classList.toggle('active', item === button));
    const nav = button.dataset.nav;
    if (nav === 'pets') petManager.openAddEditPetModal();
    else if (nav === 'analysis') scanController.openModal();
    else if (nav === 'growth') growthAnalyticsManager.openGrowthModal();
    else if (nav === 'logs') logsManager.openLogsModal();
    else if (nav === 'reminders') remindersManager.openRemindersModal();
    else if (nav === 'reports') triggerVetReportDownload();
    else if (nav === 'cloud') cloudSyncManager.openCloudModal();
    else {
      const dash = document.querySelector('#dashboard');
      if (dash) dash.scrollIntoView({ behavior: 'smooth' });
    }
  });
});

// Disclaimer Banner Dismissal
const disclaimerBanner = document.querySelector('.disclaimer-banner');
const disclaimerDismiss = document.querySelector('.disclaimer-dismiss');
if (disclaimerBanner && disclaimerDismiss) {
  if (localStorage.getItem('pawhealth-disclaimer-dismissed') === 'true') {
    disclaimerBanner.style.display = 'none';
  }
  disclaimerDismiss.addEventListener('click', () => {
    disclaimerBanner.style.display = 'none';
    localStorage.setItem('pawhealth-disclaimer-dismissed', 'true');
  });
}

// Vet Clinical PDF Report Generation
export function triggerVetReportDownload() {
  pets = loadPets();
  const currentPet = pets[state.activePet];
  if (!currentPet) return;

  const breedInfo = getBreedData(currentPet.breed, currentPet.species);
  const symptoms = loadSymptoms(currentPet.id);
  const reminders = loadReminders(currentPet.id);
  const appointments = loadAppointments(currentPet.id);
  const weightLogs = loadWeightLogs(currentPet.id);
  const appetiteLogs = loadAppetiteLogs(currentPet.id);
  const insight = insightFor(currentPet);

  generateBinaryVetPDF(currentPet, breedInfo, symptoms, reminders, insight, weightLogs, appetiteLogs, appointments);
  showToast(`Downloaded ${currentPet.name}’s Clinical PDF Report`);
}

document.querySelectorAll('[data-download-report]').forEach((el) => {
  el.addEventListener('click', triggerVetReportDownload);
});

document.querySelectorAll('[data-print-summary]').forEach((el) => {
  el.addEventListener('click', () => window.print());
});

document.querySelectorAll('[data-reset-demo]').forEach((el) => {
  el.addEventListener('click', () => {
    if (!window.confirm('Reset all demo data to factory defaults? Any local edits will be cleared.')) return;
    pets = resetDemoData();
    resetHousehold();
    state.activePet = getActivePetId();
    petManager.renderPetTabs();
    householdManager.applyRolePermissionsToUI();
    renderDashboard(true);
    showToast('Demo data restored to factory defaults');
  });
});

// Register Service Worker for mobile/PWA notification support & background periodic sync
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(async (reg) => {
      if ('periodicSync' in reg) {
        try {
          await reg.periodicSync.register('pawhealth-due-check', { minInterval: 12 * 60 * 60 * 1000 });
        } catch {
          // Periodic background sync requires PWA install / permission in Chromium
        }
      }
    }).catch(() => {});
  });
}

// Periodic update of timestamp (every second)
window.setInterval(renderTimestamp, 1000);
// NOTE: All fake Math.random timers removed completely.

// Motion Initialization
function initializeMotion() {
  document.body.classList.add('motion-ready');
  const revealItems = [...document.querySelectorAll(
    '.step-card, .metric-card, .chart-card, .baseline-card, .insight-card, .safety-card'
  )];
  revealItems.forEach((item, index) => {
    item.classList.add('motion-reveal');
    item.style.setProperty('--reveal-delay', `${(index % 4) * 55}ms`);
  });
  if (reducedMotion.matches || !('IntersectionObserver' in window)) {
    revealItems.forEach((item) => item.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.15 });
  revealItems.forEach((item) => observer.observe(item));
}

// Initial Boot & 2-Page Navigation (Page 1: Landing Hero + How it Works, Page 2: Accounts + Dashboard)
const pageLanding = document.querySelector('#page-landing');
const pageApp = document.querySelector('#page-app');

function showLandingPage() {
  if (pageLanding) pageLanding.hidden = false;
  if (pageApp) pageApp.hidden = true;
}

function showAppPage(openAccountGate = false) {
  if (pageLanding) pageLanding.hidden = true;
  if (pageApp) pageApp.hidden = false;
  if (openAccountGate) {
    accountManager.openModal();
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

document.querySelectorAll('[data-enter-app]').forEach((el) => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    showAppPage(true);
  });
});

document.querySelectorAll('[data-enter-landing]').forEach((el) => {
  el.addEventListener('click', () => {
    showLandingPage();
  });
});

petManager.renderPetTabs();
renderDashboard(false);
renderTimestamp();
window.requestAnimationFrame(initializeMotion);

// Optional modal deep-link support (#dashboard | #modal=calendar | #modal=growth | #modal=symptoms)
const modalHash = window.location.hash;
if (modalHash === '#dashboard' || modalHash === '#baseline' || modalHash.startsWith('#modal=')) {
  showAppPage(false);
}
if (modalHash === '#modal=calendar') remindersManager.openRemindersModal('calendar');
else if (modalHash === '#modal=growth') growthAnalyticsManager.openGrowthModal();
else if (modalHash === '#modal=symptoms') logsManager.openLogsModal('symptoms');
