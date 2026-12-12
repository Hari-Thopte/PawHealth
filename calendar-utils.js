// Local Date & RFC 5545 iCalendar (.ics) Utilities

// Local YYYY-MM-DD formatter (avoids UTC shift between 00:00 and 05:30 IST etc.)
export function getLocalDateString(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Escape RFC 5545 TEXT values (\, ;, ,, and newlines) to prevent property/line injection
export function escapeICSText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

// Fold RFC 5545 content lines to <= 75 UTF-8 octets per line
export function foldICSLine(line) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const chunks = [];
  let current = '';
  const maxBytes = 75;

  for (const ch of line) {
    const candidate = current + ch;
    if (encoder.encode(candidate).length > maxBytes) {
      chunks.push(current);
      current = ' ' + ch;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks.join('\r\n');
}

function formatICSUtc(date) {
  return date.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
}

// Generate RFC 5545 iCalendar (.ics) format file for vet appointment
export function generateAppointmentICS(apt, pet) {
  const dateStr = apt.date || getLocalDateString();
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (apt.time || '09:00').split(':').map(Number);

  const startLocal = new Date(
    Number.isFinite(y) ? y : new Date().getFullYear(),
    Number.isFinite(m) ? m - 1 : new Date().getMonth(),
    Number.isFinite(d) ? d : new Date().getDate(),
    Number.isFinite(hh) ? hh : 9,
    Number.isFinite(mm) ? mm : 0,
    0
  );
  const endLocal = new Date(startLocal.getTime() + 45 * 60 * 1000);

  const startStamp = formatICSUtc(startLocal);
  const endStamp = formatICSUtc(endLocal);
  const nowStamp = formatICSUtc(new Date());

  const petName = escapeICSText(pet ? pet.name : 'Pet');
  const reason = escapeICSText(apt.reason || 'Clinical Visit');
  const doctor = escapeICSText(apt.doctor || 'Attending DVM');
  const clinic = escapeICSText(apt.clinic || 'Vet Clinic');
  const notes = escapeICSText(apt.notes || 'None');
  const summaryTitle = escapeICSText(apt.reason || 'Checkup');

  const rawLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PawHealth//Pet Health Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeICSText(apt.id || Date.now())}@pawhealth.local`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${startStamp}`,
    `DTEND:${endStamp}`,
    `SUMMARY:🐾 Vet Visit: ${petName} - ${summaryTitle}`,
    `DESCRIPTION:Pet: ${petName}\\nReason: ${reason}\\nDoctor: ${doctor}\\nClinic: ${clinic}\\nNotes: ${notes}`,
    `LOCATION:${escapeICSText(apt.clinic || 'Veterinary Hospital')}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT24H',
    'ACTION:DISPLAY',
    `DESCRIPTION:Reminder: ${petName} vet visit tomorrow at ${clinic}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];

  return rawLines.map(foldICSLine).join('\r\n');
}

// Generate RFC 5545 iCalendar (.ics) file for a vaccine or preventive due date
export function generateVaccineICS(item, pet, categoryLabel = 'Vaccine Due') {
  const dueDt = (item.nextDue || getLocalDateString()).replace(/-/g, '');
  const nowStamp = formatICSUtc(new Date());
  const petName = escapeICSText(pet ? pet.name : 'Pet');
  const itemName = escapeICSText(item.name || 'Vaccine');
  const catLabel = escapeICSText(categoryLabel);
  const dateGiven = escapeICSText(item.dateGiven || 'N/A');
  const nextDue = escapeICSText(item.nextDue || 'N/A');

  const rawLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PawHealth//Pet Health Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeICSText(item.id || Date.now())}-vac@pawhealth.local`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;VALUE=DATE:${dueDt}`,
    `SUMMARY:💉 ${catLabel}: ${petName} - ${itemName}`,
    `DESCRIPTION:Pet: ${petName}\\nItem: ${itemName}\\nLast Administered: ${dateGiven}\\nNext Due: ${nextDue}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-P3D',
    'ACTION:DISPLAY',
    `DESCRIPTION:Reminder: ${petName} ${itemName} is due in 3 days`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];

  return rawLines.map(foldICSLine).join('\r\n');
}
