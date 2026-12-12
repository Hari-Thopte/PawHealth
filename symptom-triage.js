// AI-Assisted Symptom Guide & Clinical Triage Module
import { loadPets, loadSettings } from './storage.js';

const TRIAGE_KNOWLEDGE_BASE = {
  mobility: {
    category: 'Mobility & Orthopedics',
    redFlags: [
      'Inability to bear weight on a limb after acute trauma (suspected fracture or cruciate tear)',
      'Sudden paralysis or dragging of both hind limbs (emergency IVDD / aortic thromboembolism in cats)',
      'Severe vocalization or agitation when touching the spine or hips'
    ],
    rules: [
      {
        triggers: ['paralysis', 'dragging', 'cannot walk', 'back legs'],
        urgency: 'EMERGENCY',
        urgencyColor: 'red',
        action: 'Immediate veterinary emergency hospital visit required. Sudden spinal cord compression or vascular event.',
        questions: ['When did the weakness start?', 'Are the paws cold to the touch?', 'Is your pet in vocal pain?']
      },
      {
        triggers: ['limping', 'stiff', 'holding paw up', 'slow to rise'],
        urgency: 'URGENT (24-48h)',
        urgencyColor: 'orange',
        action: 'Schedule veterinary appointment within 24–48 hours. Restrict running, stairs, and vigorous play.',
        questions: ['Did this happen after a jump or sprint?', 'Is there any swelling or heat in the joint?']
      }
    ]
  },
  digestive: {
    category: 'Gastrointestinal & Diet',
    redFlags: [
      'Distended, tight "drum-like" abdomen with unproductive retching (GDV / Bloat in dogs — fatal without immediate surgery)',
      'Ingestion of human medication, chocolate, xylitol, rodent poison, or lilies (lilies cause fatal feline kidney failure)',
      'Black tarry stool or coffee-ground vomit (indicates upper GI bleeding)'
    ],
    rules: [
      {
        triggers: ['bloat', 'distended', 'retching', 'lily', 'xylitol', 'chocolate', 'poison'],
        urgency: 'EMERGENCY',
        urgencyColor: 'red',
        action: 'CRITICAL EMERGENCY: Transport pet to the nearest 24/7 veterinary clinic immediately. Call clinic while en route.',
        questions: ['What substance was ingested and how much?', 'How many minutes ago did this occur?']
      },
      {
        triggers: ['vomit', 'diarrhea', 'not eating', 'refusing food'],
        urgency: 'URGENT (24-48h)',
        urgencyColor: 'orange',
        action: 'Withhold food for 2 hours, monitor hydration. If vomiting recurs more than twice or exceeds 24 hours, seek veterinary care.',
        questions: ['Are gums pink and moist?', 'Is your pet keeping water down?']
      }
    ]
  },
  respiratory: {
    category: 'Respiratory & Cardiac',
    redFlags: [
      'Open-mouth breathing or panting in cats (always a life-threatening medical emergency)',
      'Pale, white, blue, or purple gums / tongue (cyanosis / oxygen deprivation)',
      'Abdominal breathing effort (heaving flanks) or choking'
    ],
    rules: [
      {
        triggers: ['breathing', 'gasping', 'blue gums', 'open mouth cat', 'choking', 'wheezing'],
        urgency: 'EMERGENCY',
        urgencyColor: 'red',
        action: 'CRITICAL EMERGENCY: Minimize stress, do not handle aggressively, transport immediately to an emergency clinic with an oxygen cage.',
        questions: ['What color are the gums?', 'Is there a history of heart murmur or asthma?']
      }
    ]
  },
  urinary: {
    category: 'Urinary & Renal',
    redFlags: [
      'Male cat straining unproductively in the litterbox (feline urethral obstruction — emergency fatal in 24–48h)',
      'Crying in pain while attempting to urinate or passing blood'
    ],
    rules: [
      {
        triggers: ['straining to pee', 'litter box', 'cannot pee', 'crying peeing', 'urinary'],
        urgency: 'EMERGENCY',
        urgencyColor: 'red',
        action: 'CRITICAL EMERGENCY: Blocked urinary tract causes potassium buildup and cardiac arrest. Immediate emergency catheterization needed.',
        questions: ['Has urine actually been produced in the last 12 hours?', 'Is pet vomiting or lethargic?']
      }
    ]
  }
};

export class SymptomTriageManager {
  constructor(state, showToast) {
    this.state = state;
    this.showToast = showToast;

    this.modal = document.querySelector('#symptom-checker-modal');
    this.form = document.querySelector('#symptom-checker-form');
    this.resultsCard = document.querySelector('#symptom-triage-results');
    this.inputDesc = document.querySelector('#symptom-text-input');
    this.selectCategory = document.querySelector('#symptom-cat-select');

    this.initEventListeners();
  }

  initEventListeners() {
    document.querySelectorAll('[data-open-symptom-checker]').forEach((el) => {
      el.addEventListener('click', () => this.openModal());
    });

    document.querySelectorAll('[data-close-symptom-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeModal());
    });

    if (this.form) {
      this.form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.runTriageAnalysis();
      });
    }
  }

  openModal() {
    if (!this.modal) return;
    this.modal.hidden = false;
    document.body.style.overflow = 'hidden';
    const pets = loadPets();
    const pet = pets[this.state.activePet];
    const petNameEl = this.modal.querySelector('[data-triage-pet-name]');
    if (petNameEl && pet) petNameEl.textContent = pet.name;
    if (this.resultsCard) this.resultsCard.hidden = true;
  }

  closeModal() {
    if (this.modal) this.modal.hidden = true;
    document.body.style.overflow = '';
  }

  async runTriageAnalysis() {
    const text = (this.inputDesc?.value || '').toLowerCase().trim();
    const categoryKey = this.selectCategory?.value || 'mobility';
    const pets = loadPets();
    const pet = pets[this.state.activePet];

    if (!text) {
      this.showToast('Please describe what you are observing');
      return;
    }

    const catData = TRIAGE_KNOWLEDGE_BASE[categoryKey] || TRIAGE_KNOWLEDGE_BASE.mobility;

    // Check rules
    let matchedRule = null;
    for (const rule of catData.rules) {
      if (rule.triggers.some((trig) => text.includes(trig))) {
        matchedRule = rule;
        break;
      }
    }

    // Default assessment if no trigger hit
    if (!matchedRule) {
      matchedRule = {
        urgency: 'MONITOR (Home Care & Routine Check)',
        urgencyColor: 'green',
        action: `Observe ${pet ? pet.name : 'pet'} closely over the next 12–24 hours. Log food and water intake. Contact your veterinarian if symptoms persist or worsen.`,
        questions: ['Is your pet acting bright, alert, and responsive?', 'Has appetite or drinking changed?']
      };
    }

    this.renderTriageResult(matchedRule, catData, text, pet);
  }

  renderTriageResult(rule, catData, text, pet) {
    if (!this.resultsCard) return;
    this.resultsCard.hidden = false;

    const badgeEl = this.resultsCard.querySelector('#triage-urgency-badge');
    const actionEl = this.resultsCard.querySelector('#triage-action-text');
    const redFlagsList = this.resultsCard.querySelector('#triage-red-flags');
    const questionsList = this.resultsCard.querySelector('#triage-vet-questions');

    if (badgeEl) {
      badgeEl.textContent = rule.urgency;
      badgeEl.className = `triage-urgency-badge ${rule.urgencyColor}`;
    }

    if (actionEl) {
      actionEl.textContent = rule.action;
    }

    if (redFlagsList) {
      redFlagsList.innerHTML = '';
      (catData.redFlags || []).forEach((rf) => {
        const li = document.createElement('li');
        li.textContent = rf;
        redFlagsList.appendChild(li);
      });
    }

    if (questionsList) {
      questionsList.innerHTML = '';
      (rule.questions || []).forEach((q) => {
        const li = document.createElement('li');
        li.textContent = q;
        questionsList.appendChild(li);
      });
    }

    this.resultsCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    this.showToast('Clinical triage assessment generated');
  }
}
