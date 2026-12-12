// Health Records Aggregation Service: Due Alerts & Unified Clinical Timeline
import {
  loadPets,
  loadReminders,
  loadAppointments,
  loadVetVisits,
  loadWeightLogs,
  loadSymptoms
} from './storage.js';

// Aggregate due/overdue/upcoming alerts (within 14 days) for vaccines, deworming, and vet appointments
export function getDueAlerts(petId, referenceDate = new Date()) {
  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);
  const alerts = [];

  const diffDaysFromToday = (dateStr) => {
    if (!dateStr) return null;
    const d = new Date(dateStr + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return null;
    return Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  };

  const rem = loadReminders(petId);
  (rem.vaccinations || []).forEach((v) => {
    const days = diffDaysFromToday(v.nextDue);
    if (days !== null && days <= 14) {
      alerts.push({
        id: `vac-${v.id}`,
        kind: 'vaccine',
        icon: '💉',
        title: v.name,
        date: v.nextDue,
        daysRemaining: days,
        severity: days < 0 ? 'overdue' : days <= 3 ? 'urgent' : 'upcoming',
        label: days < 0 ? `Overdue by ${Math.abs(days)}d` : days === 0 ? 'Due Today' : `Due in ${days}d`,
        raw: v
      });
    }
  });

  (rem.deworming || []).forEach((d) => {
    const days = diffDaysFromToday(d.nextDue);
    if (days !== null && days <= 14) {
      alerts.push({
        id: `dew-${d.id}`,
        kind: 'deworming',
        icon: '🐛',
        title: d.name,
        date: d.nextDue,
        daysRemaining: days,
        severity: days < 0 ? 'overdue' : days <= 3 ? 'urgent' : 'upcoming',
        label: days < 0 ? `Overdue by ${Math.abs(days)}d` : days === 0 ? 'Due Today' : `Due in ${days}d`,
        raw: d
      });
    }
  });

  const apts = loadAppointments(petId);
  apts.filter((a) => a.status !== 'Completed').forEach((a) => {
    const days = diffDaysFromToday(a.date);
    if (days !== null && days >= -1 && days <= 14) {
      alerts.push({
        id: `apt-${a.id}`,
        kind: 'appointment',
        icon: '🩺',
        title: `${a.reason} (${a.clinic})`,
        date: a.date,
        daysRemaining: days,
        severity: days < 0 ? 'overdue' : days <= 2 ? 'urgent' : 'upcoming',
        label: days < 0 ? 'Missed / Past' : days === 0 ? `Today at ${a.time || 'Scheduled'}` : `In ${days}d (${a.time || ''})`.trim(),
        raw: a
      });
    }
  });

  return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

// Unified Pet Health Timeline Aggregator
export function getPetTimeline(petId) {
  const events = [];
  const pets = loadPets();
  const pet = pets[petId];
  if (!pet) return [];

  // 1. Vaccinations
  const reminders = loadReminders(petId);
  (reminders.vaccinations || []).forEach((v) => {
    events.push({
      id: v.id,
      category: 'vaccine',
      date: v.dateGiven || v.nextDue,
      sortDate: new Date(v.dateGiven || v.nextDue || Date.now()).getTime(),
      title: `Vaccination: ${v.name}`,
      subtitle: `Status: ${v.status} · Next Due: ${v.nextDue || 'N/A'}`,
      badge: 'VACCINE',
      badgeClass: v.status === 'Current' ? 'green' : 'orange',
      icon: '💉',
      details: `Administered on ${v.dateGiven || 'N/A'}. Protection valid until ${v.nextDue || 'N/A'}.`,
      status: v.status
    });
  });

  // 2. Deworming & Parasite Prevention
  (reminders.deworming || []).forEach((d) => {
    events.push({
      id: d.id,
      category: 'deworming',
      date: d.dateGiven || d.nextDue,
      sortDate: new Date(d.dateGiven || d.nextDue || Date.now()).getTime(),
      title: `Deworming: ${d.name}`,
      subtitle: `${d.type} (${d.frequency}) · Next due: ${d.nextDue}`,
      badge: 'DEWORMING',
      badgeClass: d.status === 'Current' ? 'green' : 'orange',
      icon: '🛡️',
      details: d.notes || 'Routine parasite prevention.',
      status: d.status
    });
  });

  // 3. Active Medications
  (reminders.medications || []).forEach((m) => {
    events.push({
      id: m.id,
      category: 'medication',
      date: m.lastGiven ? m.lastGiven.slice(0, 10) : 'Active',
      sortDate: m.lastGiven ? new Date(m.lastGiven).getTime() : Date.now() - 86400000,
      title: `Medication: ${m.name}`,
      subtitle: `${m.dosage} (${m.frequency})`,
      badge: 'MEDICATION',
      badgeClass: 'pink',
      icon: '💊',
      details: m.lastGiven ? `Last administered: ${new Date(m.lastGiven).toLocaleString()}` : 'Currently prescribed daily regimen.',
      status: m.active ? 'Active' : 'Completed'
    });
  });

  // 4. Vet Visits
  loadVetVisits(petId).forEach((v) => {
    events.push({
      id: v.id,
      category: 'vet',
      date: v.date,
      sortDate: new Date(v.date).getTime(),
      title: `Clinic Exam: ${v.reason}`,
      subtitle: `${v.clinic} (${v.doctor}) · Weight: ${v.weight} kg`,
      badge: 'VET VISIT',
      badgeClass: 'green',
      icon: '🩺',
      details: `Diagnosis: ${v.diagnosis}. Recommendations: ${v.recommendations || 'Continue routine care.'}`,
      status: 'Completed'
    });
  });

  // 5. Scheduled Appointments
  loadAppointments(petId).forEach((a) => {
    const isFuture = new Date(`${a.date}T${a.time || '00:00'}`) > new Date();
    events.push({
      id: a.id,
      category: 'appointment',
      date: a.date,
      sortDate: new Date(`${a.date}T${a.time || '00:00'}`).getTime(),
      title: `${isFuture ? 'Upcoming' : 'Past'} Appointment: ${a.reason}`,
      subtitle: `${a.clinic} · Dr. ${a.doctor} at ${a.time || 'TBD'}`,
      badge: isFuture ? 'SCHEDULED' : 'APPOINTMENT',
      badgeClass: isFuture ? 'orange' : 'green',
      icon: '📅',
      details: `Type: ${a.type}. Pre-visit notes: ${a.notes || 'None recorded'}.`,
      status: a.status || (isFuture ? 'Scheduled' : 'Completed'),
      isUpcoming: isFuture,
      rawAppointment: a
    });
  });

  // 6. Weight Logs
  loadWeightLogs(petId).forEach((w) => {
    events.push({
      id: w.id,
      category: 'weight',
      date: w.date,
      sortDate: new Date(w.date).getTime(),
      title: `Weight Logged: ${w.weight} kg`,
      subtitle: `Body Condition: ${w.conditionScore}`,
      badge: 'WEIGHT',
      badgeClass: 'green',
      icon: '⚖️',
      details: w.notes ? `Observation: ${w.notes}` : 'Weight recorded.',
      status: 'Recorded'
    });
  });

  // 7. Symptoms
  loadSymptoms(petId).forEach((s) => {
    events.push({
      id: s.id,
      category: 'symptom',
      date: s.date ? s.date.slice(0, 10) : 'Recent',
      sortDate: new Date(s.date || Date.now()).getTime(),
      title: `Symptom: ${s.type}`,
      subtitle: `Severity: ${s.severity} · Status: ${s.status}`,
      badge: 'SYMPTOM',
      badgeClass: s.severity === 'Severe' ? 'pink' : 'orange',
      icon: '⚠️',
      details: s.notes || 'Symptom noted by owner.',
      status: s.status
    });
  });

  // 8. Vision AI Biomechanics Scan
  if (pet.lastAnalysisDate) {
    events.push({
      id: `scan-${pet.id}-${pet.lastAnalysisDate}`,
      category: 'scan',
      date: pet.lastAnalysisDate.slice(0, 10),
      sortDate: new Date(pet.lastAnalysisDate).getTime(),
      title: 'Vision AI Biomechanics Scan',
      subtitle: `Posture: ${pet.posture || 'Analyzed'} · Discomfort: ${pet.pain}%, Risk: ${pet.risk}%`,
      badge: 'VISION SCAN',
      badgeClass: pet.pain >= 40 ? 'orange' : 'green',
      icon: '👁️',
      details: `Biomechanical analysis: Activity score ${pet.activity}%, ${pet.posture || 'Balanced posture'}. Checked: ${pet.observationAge || 'Recently'}.`,
      status: 'Analyzed'
    });
  }

  // Sort descending (newest first)
  return events.sort((a, b) => b.sortDate - a.sortDate);
}
