/**
 * Clinical Decision Support (CDS) Utilities — Mirror of backend/services/cdsService.js
 * Implements deterministic RCP NEWS2 parameter scoring, explicit missing/invalid observation tracking,
 * and word-boundary drug-allergy conflict checks. Informational ONLY — requires clinician review.
 */

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeTemperatureCelsius(rawTemp, tempUnit = null) {
  if (rawTemp === null || rawTemp === undefined || rawTemp === '') {
    return { status: 'missing', celsius: null, convertedFromFahrenheit: false };
  }
  const num = Number(rawTemp);
  if (isNaN(num)) {
    return { status: 'invalid', celsius: null, convertedFromFahrenheit: false };
  }

  const unit = tempUnit ? String(tempUnit).trim().toUpperCase() : null;
  if (unit === 'F') {
    if (num < 77 || num > 113) return { status: 'invalid', celsius: null, convertedFromFahrenheit: false };
    const c = Math.round(((num - 32) * 5) / 9 * 10) / 10;
    return { status: 'valid', celsius: c, convertedFromFahrenheit: true, originalValue: num, originalUnit: 'F' };
  }
  if (unit === 'C') {
    if (num < 25 || num > 45) return { status: 'invalid', celsius: null, convertedFromFahrenheit: false };
    return { status: 'valid', celsius: num, convertedFromFahrenheit: false, originalValue: num, originalUnit: 'C' };
  }

  if (num >= 77 && num <= 113) {
    const c = Math.round(((num - 32) * 5) / 9 * 10) / 10;
    return { status: 'valid', celsius: c, convertedFromFahrenheit: true, originalValue: num, originalUnit: 'F' };
  }
  if (num >= 25 && num <= 45) {
    return { status: 'valid', celsius: num, convertedFromFahrenheit: false, originalValue: num, originalUnit: 'C' };
  }
  return { status: 'invalid', celsius: null, convertedFromFahrenheit: false };
}

export function calculateNEWS2(vitals = {}) {
  let score = 0;
  let singleScore3 = false;
  let observedCount = 0;
  const breakdown = [];
  const missingParameters = [];
  const invalidParameters = [];
  const notDocumentedParameters = [];

  const hasVal = (v) => v !== null && v !== undefined && v !== '';

  // 1. Respiration Rate (rr)
  if (!hasVal(vitals.rr)) {
    missingParameters.push('Resp Rate');
  } else {
    const rr = Number(vitals.rr);
    if (isNaN(rr) || rr < 4 || rr > 80) {
      invalidParameters.push('Resp Rate');
    } else {
      let s = 0;
      if (rr <= 8) s = 3;
      else if (rr <= 11) s = 1;
      else if (rr <= 20) s = 0;
      else if (rr <= 24) s = 2;
      else s = 3;
      score += s;
      observedCount++;
      if (s === 3) singleScore3 = true;
      breakdown.push({ metric: 'Resp Rate', value: `${rr}/min`, score: s });
    }
  }

  // 2. Air or Oxygen (RCP NEWS2: Air = 0, Supplemental O2 = +2)
  const rawO2 = vitals.onOxygen !== undefined ? vitals.onOxygen : vitals.oxygenTherapy;
  let onOxygen = null;
  if (rawO2 === true || rawO2 === false) {
    onOxygen = rawO2;
    const s = onOxygen ? 2 : 0;
    score += s;
    breakdown.push({ metric: 'Air/Oxygen', value: onOxygen ? 'Supplemental O2' : 'Room Air', score: s });
  } else {
    notDocumentedParameters.push('Air/Oxygen');
  }

  // 3. SpO2 (%) — Scale 1 or Scale 2
  const spo2Scale = Number(vitals.spo2Scale) === 2 ? 2 : 1;
  if (!hasVal(vitals.spo2)) {
    missingParameters.push('SpO₂');
  } else {
    const spo2 = Number(vitals.spo2);
    if (isNaN(spo2) || spo2 < 30 || spo2 > 100) {
      invalidParameters.push('SpO₂');
    } else if (spo2Scale === 2) {
      if (onOxygen === null) {
        notDocumentedParameters.push('Air/Oxygen (required for SpO2 Scale 2)');
        invalidParameters.push('SpO₂ (Scale 2 requires Air/O2)');
      } else {
        let s = 0;
        if (spo2 <= 83) s = 3;
        else if (spo2 <= 85) s = 2;
        else if (spo2 <= 87) s = 1;
        else if (spo2 <= 92) s = 0;
        else if (!onOxygen) s = 0;
        else if (spo2 <= 94) s = 1;
        else if (spo2 <= 96) s = 2;
        else s = 3;
        score += s;
        observedCount++;
        if (s === 3) singleScore3 = true;
        breakdown.push({ metric: 'SpO₂ (Scale 2)', value: `${spo2}% (${onOxygen ? 'O2' : 'Air'})`, score: s });
      }
    } else {
      let s = 0;
      if (spo2 <= 91) s = 3;
      else if (spo2 <= 93) s = 2;
      else if (spo2 <= 95) s = 1;
      else s = 0;
      score += s;
      observedCount++;
      if (s === 3) singleScore3 = true;
      breakdown.push({ metric: 'SpO₂', value: `${spo2}%`, score: s });
    }
  }

  // 4. Systolic BP
  if (!hasVal(vitals.bp)) {
    missingParameters.push('Systolic BP');
  } else {
    const bpMatch = String(vitals.bp).trim().match(/^(\d{2,3})/);
    const sbp = bpMatch ? Number(bpMatch[1]) : NaN;
    if (isNaN(sbp) || sbp < 30 || sbp > 350) {
      invalidParameters.push('Systolic BP');
    } else {
      let s = 0;
      if (sbp <= 90) s = 3;
      else if (sbp <= 100) s = 2;
      else if (sbp <= 110) s = 1;
      else if (sbp <= 219) s = 0;
      else s = 3;
      score += s;
      observedCount++;
      if (s === 3) singleScore3 = true;
      breakdown.push({ metric: 'Systolic BP', value: `${sbp} mmHg`, score: s });
    }
  }

  // 5. Heart Rate (hr)
  if (!hasVal(vitals.hr)) {
    missingParameters.push('Heart Rate');
  } else {
    const hr = Number(vitals.hr);
    if (isNaN(hr) || hr < 20 || hr > 300) {
      invalidParameters.push('Heart Rate');
    } else {
      let s = 0;
      if (hr <= 40) s = 3;
      else if (hr <= 50) s = 1;
      else if (hr <= 90) s = 0;
      else if (hr <= 110) s = 1;
      else if (hr <= 130) s = 2;
      else s = 3;
      score += s;
      observedCount++;
      if (s === 3) singleScore3 = true;
      breakdown.push({ metric: 'Heart Rate', value: `${hr} bpm`, score: s });
    }
  }

  // 6. Consciousness / GCS
  if (hasVal(vitals.gcs)) {
    const gcs = Number(vitals.gcs);
    if (isNaN(gcs) || !Number.isInteger(gcs) || gcs < 3 || gcs > 15) {
      invalidParameters.push('GCS');
    } else {
      const s = gcs < 15 ? 3 : 0;
      score += s;
      observedCount++;
      if (s === 3) singleScore3 = true;
      breakdown.push({ metric: 'GCS', value: String(gcs), score: s });
    }
  } else if (vitals.consciousness || vitals.avpu) {
    const rawC = String(vitals.consciousness || vitals.avpu).trim();
    const upperC = rawC.toUpperCase();
    const s = (upperC === 'ALERT' || upperC === 'A') ? 0 : 3;
    score += s;
    observedCount++;
    if (s === 3) singleScore3 = true;
    breakdown.push({ metric: 'Consciousness', value: rawC, score: s });
  } else {
    missingParameters.push('GCS/Consciousness');
  }

  // 7. Temperature
  const tempNorm = normalizeTemperatureCelsius(vitals.temp, vitals.tempUnit);
  if (tempNorm.status === 'missing') {
    missingParameters.push('Temperature');
  } else if (tempNorm.status === 'invalid') {
    invalidParameters.push('Temperature');
  } else {
    const t = tempNorm.celsius;
    let s = 0;
    if (t <= 35.0) s = 3;
    else if (t <= 36.0) s = 1;
    else if (t <= 38.0) s = 0;
    else if (t <= 39.0) s = 1;
    else s = 2;
    score += s;
    observedCount++;
    if (s === 3) singleScore3 = true;
    breakdown.push({
      metric: 'Temp',
      value: tempNorm.convertedFromFahrenheit ? `${t}°C (from ${tempNorm.originalValue}°F)` : `${t}°C`,
      score: s
    });
  }

  const isIncomplete = observedCount < 6;
  const requiresClinicalReview = isIncomplete || invalidParameters.length > 0 || notDocumentedParameters.length > 0;

  let riskLevel = 'LOW';
  let color = '#10B981';
  let label = 'Low Risk (Routine monitoring)';

  if (observedCount === 0) {
    riskLevel = 'INCOMPLETE';
    color = '#64748B';
    label = 'Incomplete — No valid vital signs recorded (not a normal score)';
  } else if (score >= 7) {
    riskLevel = 'HIGH';
    color = '#EF4444';
    label = 'HIGH RISK (Emergency / ICU Alert)';
  } else if (score >= 5 || singleScore3) {
    riskLevel = 'MEDIUM';
    color = '#F59E0B';
    label = singleScore3 && score < 5
      ? 'Low-Medium Risk (Single parameter score of 3 — urgent clinician review)'
      : 'Medium Risk (Urgent Medical Review)';
  } else if (isIncomplete) {
    label = `Partial Low Score (${observedCount}/6 core vitals entered — clinician review needed)`;
  }

  return {
    score,
    riskLevel,
    color,
    label,
    breakdown,
    singleScore3,
    spo2Scale,
    observedCount,
    isIncomplete,
    missingParameters,
    invalidParameters,
    notDocumentedParameters,
    requiresClinicalReview
  };
}

export function matchesWholeDrugTerm(haystack, needle) {
  if (!haystack || !needle) return false;
  const cleanNeedle = String(needle).trim().toLowerCase();
  if (cleanNeedle.length < 3) return false;
  const pattern = new RegExp(`(?:^|[\\s,;/\\-+()]+)${escapeRegex(cleanNeedle)}(?=$|[\\s,;/\\-+()]+)`, 'i');
  return pattern.test(String(haystack));
}

export function checkDrugAllergyConflicts(allergies = [], medications = []) {
  const warnings = [];
  const algList = Array.isArray(allergies) ? allergies : (allergies.list || []);
  const medList = Array.isArray(medications) ? medications : (medications.list || []);

  const allergyCrossReactions = {
    penicillin: ['penicillin', 'amoxicillin', 'ampicillin', 'augmentin', 'piperacillin'],
    nsaid: ['nsaid', 'aspirin', 'ibuprofen', 'naproxen', 'ketorolac', 'diclofenac'],
    sulfa: ['sulfa', 'sulfamethoxazole', 'bactrim', 'septra', 'sulfasalazine'],
    opioid: ['opioid', 'morphine', 'codeine', 'fentanyl', 'oxycodone', 'tramadol']
  };

  algList.forEach((algItem) => {
    const algName = (typeof algItem === 'string' ? algItem : (algItem.agent || algItem.name || '')).trim().toLowerCase();
    if (!algName || algName.includes('no known') || algName === 'nkda') return;

    medList.forEach((medItem) => {
      const medName = (typeof medItem === 'string' ? medItem : (medItem.name || medItem.drug || medItem.n || '')).trim().toLowerCase();
      if (!medName) return;

      if (matchesWholeDrugTerm(medName, algName) || matchesWholeDrugTerm(algName, medName)) {
        warnings.push({
          allergy: algName,
          medication: medName,
          severity: 'CRITICAL',
          message: `Direct Allergy Match: Patient is allergic to "${algName.toUpperCase()}" and is currently prescribed "${medName.toUpperCase()}".`
        });
        return;
      }

      for (const [group, drugs] of Object.entries(allergyCrossReactions)) {
        const isAllergicToGroup = matchesWholeDrugTerm(algName, group) || drugs.some((d) => matchesWholeDrugTerm(algName, d));
        const isMedInGroup = drugs.some((d) => matchesWholeDrugTerm(medName, d));

        if (isAllergicToGroup && isMedInGroup) {
          warnings.push({
            allergy: algName,
            medication: medName,
            severity: 'HIGH',
            message: `Cross-Reactivity Alert: Patient allergy "${algName}" may cross-react with drug "${medName}".`
          });
        }
      }
    });
  });

  return warnings;
}

export function generateAIHandoverBrief(formData = {}) {
  const news2 = calculateNEWS2(formData.vit || {});
  const conflicts = checkDrugAllergyConflicts(formData.alg || [], formData.med || []);
  const patient = formData.id || {};
  const clinical = formData.clin || {};

  const name = formData.nam || patient.name || patient.fullName || 'Unknown Patient';
  const ageVal = formData.age !== undefined && formData.age !== null && formData.age !== '' ? formData.age : patient.age;
  const genderVal = formData.gender || patient.gender || '';
  const ageSex = `${ageVal !== undefined && ageVal !== null && ageVal !== '' ? ageVal + 'y' : ''} ${genderVal}`.trim() || 'Unspecified';
  const mrn = formData.pid || patient.mrn || patient.id || 'N/A';
  const diagnosis = formData.pd || clinical.chiefComplaint || clinical.primaryDiagnosis || 'No primary diagnosis documented.';
  const summary = formData.sum || clinical.summary || clinical.historyOfPresentIllness || 'Clinical summary pending attending evaluation.';

  return {
    title: `Clinical Handoff Brief — ${name}`,
    timestamp: new Date().toLocaleString(),
    patientOverview: `Patient: ${name} (${ageSex}) | UHID: ${mrn}${formData.fh && formData.th ? ` | ${formData.fh} → ${formData.th}` : ''}`,
    triageRisk: news2,
    drugAlerts: conflicts,
    chiefComplaint: diagnosis,
    summaryBullets: [
      `Vitals Score: NEWS2 ${news2.riskLevel === 'INCOMPLETE' ? 'INCOMPLETE' : `Aggregate ${news2.score}`} (${news2.label})`,
      news2.notDocumentedParameters?.length ? `Undocumented: ${news2.notDocumentedParameters.join(', ')}` : null,
      conflicts.length > 0 ? `CRITICAL ALERT: ${conflicts.length} Drug-Allergy conflict(s) detected!` : 'No immediate drug-allergy conflicts detected.',
      formData.rt ? `Transfer Reason: ${formData.rt}` : null,
      summary,
    ].filter(Boolean),
    recommendedActions: [
      'All decision-support outputs require review by a qualified clinician.',
      news2.riskLevel === 'HIGH' || news2.riskLevel === 'MEDIUM'
        ? 'Review physiological observations promptly according to institutional escalation protocol.'
        : 'Proceed with standard triage intake and verify undocumented observations.',
      conflicts.length > 0 ? 'Review prescribed medications against patient allergy profile prior to administration.' : 'Verify current medication & infusion list.'
    ]
  };
}
