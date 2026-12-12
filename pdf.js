// Clinical Veterinary PDF Report Generator
// Generates valid multi-page binary PDF-1.4 file downloads and handles printable clinical views

export function buildVetPDFBytes(pet, breedInfo = {}, symptoms = [], reminders = {}, latestInsight = null, weightLogs = [], appetiteLogs = [], appointments = []) {
  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  let hadNonLatinText = false;

  // Normalize accented Latin characters (e.g. José -> Jose) and detect non-Latin scripts
  const toAscii = (str, fallbackIfEmpty = '') => {
    const raw = String(str || '');
    const normalized = raw
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[✓✔]/g, '[OK]')
      .replace(/[✗✕✖]/g, '[X]')
      .replace(/⚠️|⚠/g, '[!]')
      .replace(/[✦•·]/g, '-')
      .replace(/[°]/g, ' deg')
      .replace(/[—–]/g, '-')
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"');

    const ascii = normalized.replace(/[^\x20-\x7E]/g, '').trim();
    if (raw.trim().length > 0 && ascii.length === 0) {
      hadNonLatinText = true;
      return fallbackIfEmpty || '[Non-Latin text: use Print to PDF]';
    }
    if (normalized.replace(/[\x20-\x7E]/g, '').length > 0) {
      hadNonLatinText = true;
    }
    return ascii || fallbackIfEmpty;
  };

  const esc = (str, fallback = '') => toAscii(str, fallback)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

  const wrapLines = (text, maxChars = 90) => {
    const clean = toAscii(text);
    if (!clean) return [''];
    const words = clean.split(/\s+/);
    const out = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > maxChars) {
        if (cur) out.push(cur);
        cur = w;
      } else {
        cur = cur ? `${cur} ${w}` : w;
      }
    }
    if (cur) out.push(cur);
    return out;
  };

  // Multi-page stream builder
  const pages = [];
  let stream = '';
  let y = 745;

  const startNewPage = () => {
    pages.push(stream);
    stream = '';
    y = 745;
    stream += `BT /F1 10 Tf 40 ${y} Td (PAWHEALTH CLINICAL WELLNESS SUMMARY - CONTINUED) Tj ET\n`;
    y -= 20;
  };

  const ensureSpace = (needed = 16) => {
    if (y - needed < 65) {
      startNewPage();
    }
  };

  const addTextLine = (font, size, x, text, lineHeight = 12, fallback = '') => {
    ensureSpace(lineHeight);
    stream += `BT /${font} ${size} Tf ${x} ${y} Td (${esc(text, fallback)}) Tj ET\n`;
    y -= lineHeight;
  };

  // Top Banner / Header
  stream += `BT /F1 18 Tf 40 745 Td (PAWHEALTH CLINICAL WELLNESS SUMMARY) Tj ET\n`;
  stream += `BT /F2 10 Tf 40 730 Td (Generated for Veterinary Consultation | ${esc(dateStr)}) Tj ET\n`;

  // Prominent Disclaimer Box
  stream += `0.85 0.15 0.15 rg\n`;
  stream += `40 680 532 38 re f\n`;
  stream += `0 g\n`;
  stream += `BT /F1 9 Tf 1 1 1 rg 48 702 Td (VETERINARY ADVICE DISCLAIMER: NOT A MEDICAL DIAGNOSIS) Tj ET\n`;
  stream += `BT /F2 8 Tf 1 1 1 rg 48 688 Td (PawHealth is an observational tool. This summary is intended to assist your veterinarian in clinical evaluation.) Tj ET\n`;

  // Patient / Pet Profile Box
  const safePetName = esc(pet.name || 'Pet', 'Pet [Non-Latin Name]');
  stream += `0.95 0.95 0.97 rg\n`;
  stream += `40 600 532 68 re f\n`;
  stream += `0.2 0.2 0.25 RG 1 w 40 600 532 68 re s\n`;
  stream += `0 g\n`;
  stream += `BT /F1 11 Tf 50 650 Td (PATIENT: ${safePetName.toUpperCase()}) Tj ET\n`;
  stream += `BT /F2 9 Tf 50 635 Td (Species: ${esc(pet.species)}   |   Breed: ${esc(pet.breedDisplay || pet.breed || 'Mixed')}   |   Age: ${esc(pet.age)} yrs   |   Current Weight: ${esc(pet.weight)} kg) Tj ET\n`;
  stream += `BT /F2 9 Tf 50 620 Td (Gender: ${esc(pet.gender || 'Unknown')}   |   Daily Activity Baseline: ${esc(pet.usual)} units) Tj ET\n`;
  stream += `BT /F2 9 Tf 50 607 Td (Breed Baseline Ref: ${esc(breedInfo.weightRange || 'N/A')} adult weight | Resting RR: ${esc(breedInfo.restRespiratoryRate || 'N/A')}) Tj ET\n`;

  y = 575;

  if (hadNonLatinText) {
    addTextLine('F1', 8.5, 40, 'NOTE: Non-Latin characters cannot be embedded in basic Type1 PDF; use Browser Print-to-PDF for full Unicode.', 16);
  }

  // Section 1: Objective Biometrics & Vision Findings
  addTextLine('F1', 11, 40, '1. AI BIOMECHANICAL & POSTURE OBSERVATIONS', 18);
  addTextLine('F2', 9, 40, `Illness Risk Score: ${pet.risk}%    |    Discomfort Indicator: ${pet.pain}%    |    Activity Level: ${pet.activity}%`, 14);
  addTextLine('F2', 9, 40, `Posture Finding: ${pet.posture || 'Normal'} (${pet.observationAge || 'Current'})`, 14);
  if (latestInsight && latestInsight.reasons) {
    const cueLines = wrapLines(`Clinical Cues: ${latestInsight.reasons.join(' | ')}`, 95);
    cueLines.forEach((line) => addTextLine('F2', 8.5, 40, line, 12));
  }

  // Section 2: Weight & Appetite Trajectory
  y -= 6;
  addTextLine('F1', 11, 40, '2. WEIGHT & APPETITE TRAJECTORY', 15);
  if (weightLogs && weightLogs.length) {
    const recentW = weightLogs.slice(0, 4).map((w) => `${w.date}: ${w.weight}kg (${w.conditionScore || '5/9'})`).join('  |  ');
    wrapLines(`Weight Trend: ${recentW}`, 90).forEach((line) => addTextLine('F2', 8.5, 50, line, 12));
  }
  if (appetiteLogs && appetiteLogs.length) {
    const recentA = appetiteLogs.slice(0, 3).map((a) => `[${String(a.date || '').slice(5, 10)}] ${a.mealType}: ${a.level}`).join('  |  ');
    wrapLines(`Recent Appetite: ${recentA}`, 90).forEach((line) => addTextLine('F2', 8.5, 50, line, 12));
  }

  // Section 3: Active Medications, Vaccinations & Deworming
  y -= 6;
  addTextLine('F1', 11, 40, '3. MEDICATIONS, VACCINATIONS & PREVENTIVES', 15);
  const meds = reminders.medications || [];
  if (meds.length) {
    meds.forEach((m) => {
      wrapLines(`- Med: ${m.name}: ${m.dosage} (${m.frequency})`, 90).forEach((line) => addTextLine('F2', 8.5, 50, line, 12));
    });
  } else {
    addTextLine('F2', 8.5, 50, 'No active medications logged.', 12);
  }

  (reminders.vaccinations || []).forEach((v) => {
    wrapLines(`- Vaccine: ${v.name} | Next Due: ${v.nextDue} [${v.status}]`, 90).forEach((line) => addTextLine('F2', 8.5, 50, line, 12));
  });

  (reminders.deworming || []).forEach((d) => {
    wrapLines(`- Dewormer: ${d.name} | Next Due: ${d.nextDue} [${d.status}]`, 90).forEach((line) => addTextLine('F2', 8.5, 50, line, 12));
  });

  if (appointments && appointments.length) {
    appointments.filter((a) => a.status === 'Scheduled').forEach((a) => {
      wrapLines(`- Scheduled Visit: ${a.date} at ${a.clinic} (${a.reason})`, 90).forEach((line) => addTextLine('F2', 8.5, 50, line, 12));
    });
  }

  // Section 4: Complete Symptom History (All entries & all wrapped lines, paginated)
  y -= 6;
  addTextLine('F1', 11, 40, '4. SYMPTOM HISTORY & EVENT LOGS', 15);
  if (symptoms && symptoms.length) {
    symptoms.forEach((s) => {
      const wrapped = wrapLines(`[${String(s.date || '').slice(0, 10)}] ${s.type} (${s.severity}) - ${s.notes}`, 88);
      wrapped.forEach((line) => addTextLine('F2', 8.5, 50, line, 11));
    });
  } else {
    addTextLine('F2', 8.5, 50, 'No abnormal symptoms logged in this period.', 12);
  }

  // Section 5: Attending Veterinarian Notes & Signature
  ensureSpace(95);
  y -= 12;
  stream += `0.2 0.2 0.25 RG 0.5 w 40 ${y + 10} 532 0.5 re s\n`;
  stream += `BT /F1 10 Tf 40 ${y} Td (ATTENDING VETERINARIAN EXAM & RECOMMENDATIONS:) Tj ET\n`;
  y -= 25;
  stream += `0.7 0.7 0.7 RG 0.5 w 40 ${y} 532 0.5 re s\n`;
  y -= 20;
  stream += `0.7 0.7 0.7 RG 0.5 w 40 ${y} 532 0.5 re s\n`;
  y -= 18;
  stream += `BT /F2 8 Tf 40 ${y} Td (Examining Clinician Signature: ____________________________________   Date: _______________) Tj ET\n`;

  pages.push(stream);

  // Assemble valid multi-page PDF-1.4 objects
  // Object layout:
  // 1: Catalog
  // 2: Pages
  // 3: Font F1 (Helvetica-Bold)
  // 4: Font F2 (Helvetica)
  // For each page i (0..N-1):
  //   pageObjId = 5 + i * 2
  //   contentObjId = 6 + i * 2
  const pageIds = pages.map((_, i) => 5 + i * 2);
  const kidsStr = pageIds.map((id) => `${id} 0 R`).join(' ');

  const objects = [
    `1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj`,
    `2 0 obj <</Type /Pages /Kids [${kidsStr}] /Count ${pages.length}>> endobj`,
    `3 0 obj <</Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold>> endobj`,
    `4 0 obj <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>> endobj`
  ];

  pages.forEach((pageStream, i) => {
    const pageId = 5 + i * 2;
    const contentId = 6 + i * 2;
    objects.push(`${pageId} 0 obj <</Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources <</Font <</F1 3 0 R /F2 4 0 R>>>> /Contents ${contentId} 0 R>> endobj`);
    objects.push(`${contentId} 0 obj <</Length ${pageStream.length}>> stream\n${pageStream}endstream\nendobj`);
  });

  const header = `%PDF-1.4\n`;
  let currentOffset = header.length;
  const offsets = [];
  const body = objects.map((obj) => {
    offsets.push(currentOffset);
    const line = obj + '\n';
    currentOffset += line.length;
    return line;
  }).join('');

  const xrefStart = currentOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((off) => {
    xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  });

  const trailer = `trailer <</Size ${objects.length + 1} /Root 1 0 R>>\nstartxref\n${xrefStart}\n%%EOF`;
  return header + body + xref + trailer;
}

export function generateBinaryVetPDF(pet, breedInfo, symptoms, reminders, latestInsight, weightLogs = [], appetiteLogs = [], appointments = []) {
  const pdfOutput = buildVetPDFBytes(pet, breedInfo, symptoms, reminders, latestInsight, weightLogs, appetiteLogs, appointments);
  const blob = new Blob([pdfOutput], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeFile = (pet.name || 'pet').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '') || 'pet';
  a.download = `PawHealth-${safeFile}-Vet-Report.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
