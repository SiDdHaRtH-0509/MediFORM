/**
 * Clinical Decision Support (CDS) & Screening Classification Service
 *
 * Implements deterministic Royal College of Physicians (RCP) NEWS2 parameter scoring,
 * explicit missing/invalid observation tracking, and word-boundary drug-allergy conflict checks.
 *
 * IMPORTANT: Outputs are informational decision-support indicators ONLY and require
 * qualified clinician review. Do not treat incomplete scores as normal clinical status.
 */

const escapeRegex = require('../utils/escapeRegex');

/**
 * Normalizes a temperature reading to Celsius using the exact formula (F - 32) * 5 / 9.
 * Distinguishes Celsius, Fahrenheit, and invalid out-of-range measurements.
 */
function normalizeTemperatureCelsius(rawTemp, tempUnit = null) {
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

  // Auto-detect only unambiguous physiological Fahrenheit range (77–113°F) matching payloadValidator.js
  if (num >= 77 && num <= 113) {
    const c = Math.round(((num - 32) * 5) / 9 * 10) / 10;
    return { status: 'valid', celsius: c, convertedFromFahrenheit: true, originalValue: num, originalUnit: 'F' };
  }
  if (num >= 25 && num <= 45) {
    return { status: 'valid', celsius: num, convertedFromFahrenheit: false, originalValue: num, originalUnit: 'C' };
  }
  return { status: 'invalid', celsius: null, convertedFromFahrenheit: false };
}

/**
 * Calculates NEWS2 score per RCP NEWS2 Chart.
 * Explicitly tracks missing, invalid, and undocumented observations (Air/O2, SpO2 Scale 2).
 */
function calculateNEWS2(vitals = {}) {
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

  // 2. Air or Oxygen (RCP NEWS2: Air = 0, Supplemental Oxygen = +2)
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

  // 3. SpO2 (%) — Scale 1 (default) or Scale 2 (hypercapnic respiratory failure, requires Air/O2 status)
  const spo2Scale = Number(vitals.spo2Scale) === 2 ? 2 : 1;
  if (!hasVal(vitals.spo2)) {
    missingParameters.push('SpO2');
  } else {
    const spo2 = Number(vitals.spo2);
    if (isNaN(spo2) || spo2 < 30 || spo2 > 100) {
      invalidParameters.push('SpO2');
    } else if (spo2Scale === 2) {
      if (onOxygen === null) {
        notDocumentedParameters.push('Air/Oxygen (required for SpO2 Scale 2)');
        invalidParameters.push('SpO2 (Scale 2 requires Air/O2)');
      } else {
        let s = 0;
        if (spo2 <= 83) s = 3;
        else if (spo2 <= 85) s = 2;
        else if (spo2 <= 87) s = 1;
        else if (spo2 <= 92) s = 0;
        else if (!onOxygen) s = 0; // ≥93% on room air scores 0 on Scale 2
        else if (spo2 <= 94) s = 1;
        else if (spo2 <= 96) s = 2;
        else s = 3;
        score += s;
        observedCount++;
        if (s === 3) singleScore3 = true;
        breakdown.push({ metric: 'SpO2 (Scale 2)', value: `${spo2}% (${onOxygen ? 'O2' : 'Air'})`, score: s });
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
      breakdown.push({ metric: 'SpO2', value: `${spo2}%`, score: s });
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

  // 6. Consciousness / GCS (ACVPU)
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

  // 7. Temperature (normalized to °C from explicit or unambiguous °F)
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
      value: tempNorm.convertedFromFahrenheit ? `${t}°C (converted from ${tempNorm.originalValue}°F)` : `${t}°C`,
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

/**
 * Matches a term on drug/word boundaries so short terms (e.g. "ace") never falsely match
 * unrelated drugs containing the substring (e.g. "paracetamol").
 */
function matchesWholeDrugTerm(haystack, needle) {
  if (!haystack || !needle) return false;
  const cleanNeedle = String(needle).trim().toLowerCase();
  if (cleanNeedle.length < 3) return false;
  const pattern = new RegExp(`(?:^|[\\s,;/\\-+()]+)${escapeRegex(cleanNeedle)}(?=$|[\\s,;/\\-+()]+)`, 'i');
  return pattern.test(String(haystack));
}

function checkDrugAllergyConflicts(allergies = [], medications = []) {
  const warnings = [];
  const algList = Array.isArray(allergies) ? allergies : [];
  const medList = Array.isArray(medications) ? medications : [];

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
      const medName = (typeof medItem === 'string' ? medItem : (medItem.name || medItem.n || '')).trim().toLowerCase();
      if (!medName) return;

      // Exact word-boundary match (prevents "ace" matching "paracetamol")
      if (matchesWholeDrugTerm(medName, algName) || matchesWholeDrugTerm(algName, medName)) {
        warnings.push({
          allergy: algName,
          medication: medName,
          severity: 'CRITICAL',
          message: `Direct Allergy Match: Patient allergic to "${algName.toUpperCase()}" prescribed "${medName.toUpperCase()}".`
        });
        return;
      }

      // Cross-reactivity check using whole-word drug boundaries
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

function evaluateScreening(screeningData = {}) {
  const vitals = screeningData.vitals || {};
  const investigations = screeningData.investigations || [];
  const allergies = screeningData.allergies || [];
  const medications = screeningData.medications || [];

  const news2 = calculateNEWS2(vitals);
  const conflicts = checkDrugAllergyConflicts(allergies, medications);

  const abnormalInvestigations = [];
  investigations.forEach((inv) => {
    if (typeof inv === 'string') {
      if (inv.toLowerCase().includes('[abnormal]') || inv.toLowerCase().includes('abnormal')) {
        abnormalInvestigations.push(inv);
      }
    } else if (inv && inv.status === 'Abnormal') {
      abnormalInvestigations.push(`${inv.name}: ${inv.notes || 'Abnormal result'}`);
    }
  });

  const flagReasons = [];

  if (news2.riskLevel === 'HIGH') {
    flagReasons.push(`NEWS2 Aggregate Score: ${news2.score} — HIGH RISK (ICU/Emergency Alert)`);
  } else if (news2.riskLevel === 'MEDIUM') {
    flagReasons.push(`NEWS2 Aggregate Score: ${news2.score} — ${news2.label}`);
  } else if (news2.riskLevel === 'INCOMPLETE') {
    flagReasons.push('Incomplete vital signs: no valid physiological observations recorded.');
  }

  if (news2.invalidParameters.length > 0) {
    flagReasons.push(`Invalid physiological measurement(s): ${news2.invalidParameters.join(', ')}`);
  }

  abnormalInvestigations.forEach((invText) => {
    flagReasons.push(`Abnormal Investigation: ${invText}`);
  });

  conflicts.forEach((c) => {
    flagReasons.push(`Allergy Alert (${c.severity}): ${c.message}`);
  });

  const isFlagged = flagReasons.length > 0 && news2.riskLevel !== 'INCOMPLETE'
    ? true
    : (abnormalInvestigations.length > 0 || conflicts.length > 0 || news2.invalidParameters.length > 0);
  const requiresClinicalAttention = isFlagged || news2.requiresClinicalReview;

  let recommendedPriority = 'Routine';
  if (news2.riskLevel === 'HIGH' || conflicts.some((c) => c.severity === 'CRITICAL')) {
    recommendedPriority = 'Emergency';
  } else if (news2.riskLevel === 'MEDIUM' || abnormalInvestigations.length > 0 || conflicts.length > 0) {
    recommendedPriority = 'Urgent';
  }

  let summary = 'Normal physiological vitals and findings. Routine monitoring advised.';
  if (news2.riskLevel === 'INCOMPLETE') {
    summary = 'INCOMPLETE OBSERVATIONS: No valid vital signs entered. Score cannot be interpreted as normal; clinician review required.';
  } else if (news2.riskLevel === 'HIGH') {
    summary = `CRITICAL ALERT: Patient exhibits physiological deterioration with NEWS2 score of ${news2.score}. Immediate clinical referral recommended.`;
  } else if (news2.riskLevel === 'MEDIUM') {
    summary = `URGENT ALERT: Physiological score or single vital trigger indicates elevated risk (NEWS2 ${news2.score}). Clinical review recommended.`;
  } else if (abnormalInvestigations.length > 0) {
    summary = `ABNORMAL FINDINGS: ${abnormalInvestigations.length} abnormal investigation(s) detected requiring specialist review.`;
  }

  return {
    isFlagged,
    requiresClinicalAttention,
    riskLevel: news2.riskLevel,
    news2Score: news2.score,
    news2Details: news2,
    flagReasons,
    recommendedPriority,
    conflicts,
    abnormalInvestigations,
    summary
  };
}

module.exports = {
  normalizeTemperatureCelsius,
  calculateNEWS2,
  matchesWholeDrugTerm,
  checkDrugAllergyConflicts,
  evaluateScreening
};
