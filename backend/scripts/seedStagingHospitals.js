/**
 * Idempotent Synthetic Multi-Hospital Seeder for ISOLATED STAGING ONLY.
 *
 * Safety guard: REFUSES to run when NODE_ENV === 'production'.
 * Seeds clearly synthetic accounts and hospital records for:
 *   1. Central General Hospital
 *   2. City Specialty Hospital
 *   3. Regional Medical Centre
 *
 * Usage (staging only, after explicit approval):
 *   NODE_ENV=staging MONGODB_URI=<staging_uri> STAGING_SEED_PASSWORD=<strong_password> node scripts/seedStagingHospitals.js
 */
const mongoose = require('mongoose');
const User = require('../models/User');
const Screening = require('../models/Screening');
const Referral = require('../models/Referral');
const Transfer = require('../models/Transfer');

const SYNTHETIC_HOSPITALS = [
  'Central General Hospital',
  'City Specialty Hospital',
  'Regional Medical Centre'
];

function assertSafeStagingEnv(env = process.env) {
  if (env.NODE_ENV === 'production') {
    throw new Error('REFUSED: seedStagingHospitals.js must never run in production.');
  }
  const uri = String(env.MONGODB_URI || '');
  if (!uri) {
    throw new Error('MONGODB_URI is required to seed staging database.');
  }
  if (/prod|production/i.test(uri) && !/staging/i.test(uri)) {
    throw new Error('REFUSED: MONGODB_URI appears to target a non-staging database.');
  }
  return true;
}

async function seedStagingHospitals(password = process.env.STAGING_SEED_PASSWORD) {
  if (!password || String(password).length < 12) {
    throw new Error('STAGING_SEED_PASSWORD (>=12 chars) is required; no hardcoded password allowed.');
  }

  const accounts = [
    { email: 'ed.doc@cgh-staging.invalid', name: 'Dr. Synth CGH ED', role: 'doctor', hospitalName: SYNTHETIC_HOSPITALS[0], department: 'Emergency' },
    { email: 'cardio.doc@csh-staging.invalid', name: 'Dr. Synth CSH Cardio', role: 'doctor', hospitalName: SYNTHETIC_HOSPITALS[1], department: 'Cardiology' },
    { email: 'med.doc@rmc-staging.invalid', name: 'Dr. Synth RMC Med', role: 'doctor', hospitalName: SYNTHETIC_HOSPITALS[2], department: 'General Medicine' },
    { email: 'pat.cgh.001@staging.invalid', username: 'PAT-STG-CGH-001', name: 'Synthetic Patient CGH-001', role: 'patient', hospitalName: SYNTHETIC_HOSPITALS[0] },
    { email: 'pat.csh.001@staging.invalid', username: 'PAT-STG-CSH-001', name: 'Synthetic Patient CSH-001', role: 'patient', hospitalName: SYNTHETIC_HOSPITALS[1] }
  ];

  const createdUsers = {};
  for (const acct of accounts) {
    const existing = await User.findOne({ email: acct.email });
    if (existing) {
      createdUsers[acct.email] = existing;
      continue;
    }
    createdUsers[acct.email] = await User.create({
      email: acct.email,
      username: acct.username || acct.email,
      name: acct.name,
      password,
      role: acct.role,
      hospitalName: acct.hospitalName,
      department: acct.department || '',
      isEmailVerified: true,
      verificationStatus: acct.role === 'doctor' ? 'VERIFIED' : undefined
    });
  }

  const docA = createdUsers['ed.doc@cgh-staging.invalid'];
  const docB = createdUsers['cardio.doc@csh-staging.invalid'];

  // Idempotent synthetic screening
  let screeningDoc = await Screening.findOne({ screeningId: 'SCR-STG-001' });
  if (!screeningDoc) {
    screeningDoc = await Screening.create({
      screeningId: 'SCR-STG-001',
      pid: 'PAT-STG-CGH-001',
      patientName: 'Synthetic Patient CGH-001',
      age: 54,
      gender: 'Other',
      bloodGroup: 'O+',
      vitals: { rr: 22, spo2: 94, bp: '105/68', hr: 108, temp: 37.2, gcs: 15, onOxygen: false },
      evaluation: {
        isFlagged: true,
        riskLevel: 'MEDIUM',
        news2Score: 5,
        flagReasons: ['SYNTHETIC_STAGING_FIXTURE'],
        recommendedPriority: 'Urgent',
        summary: 'SYNTHETIC STAGING FIXTURE — NOT A REAL PATIENT'
      },
      clinicalNotes: 'SYNTHETIC STAGING FIXTURE — NOT A REAL PATIENT',
      recordedByUserId: docA._id,
      recordedByUsername: docA.username,
      hospital: SYNTHETIC_HOSPITALS[0]
    });
  }

  // Idempotent synthetic referral
  const existingReferral = await Referral.findOne({ referralId: 'REF-STG-001' });
  if (!existingReferral) {
    await Referral.create({
      referralId: 'REF-STG-001',
      patientId: 'PAT-STG-CGH-001',
      patientName: 'Synthetic Patient CGH-001',
      sourceScreeningId: screeningDoc.screeningId,
      sourceScreeningRef: screeningDoc._id,
      referringDoctorId: docA._id,
      referringDoctorUsername: docA.username,
      referringDoctorName: docA.name,
      referringHospital: SYNTHETIC_HOSPITALS[0],
      receivingDoctorId: docB._id,
      receivingDoctorUsername: docB.username,
      receivingDoctorName: docB.name,
      receivingHospital: SYNTHETIC_HOSPITALS[1],
      receivingDepartment: 'Cardiology',
      clinicalReason: 'SYNTHETIC STAGING FIXTURE — Cardiology review',
      priority: 'Urgent',
      status: 'PENDING'
    });
  }

  // Idempotent synthetic transfer
  const existingTransfer = await Transfer.findOne({ pid: 'PAT-STG-CGH-001' });
  if (!existingTransfer) {
    await Transfer.create({
      pid: 'PAT-STG-CGH-001',
      nam: 'Synthetic Patient CGH-001',
      age: 54,
      bg: 'O+',
      fh: SYNTHETIC_HOSPITALS[0],
      th: SYNTHETIC_HOSPITALS[1],
      rt: 'SYNTHETIC STAGING FIXTURE',
      priority: 'Urgent',
      pd: 'Synthetic chest discomfort (NOT REAL)',
      issuerUserId: docA._id,
      issuerUsername: docA.username
    });
  }

  return {
    hospitals: SYNTHETIC_HOSPITALS,
    usersEnsured: Object.keys(createdUsers).length
  };
}

if (require.main === module) {
  (async () => {
    assertSafeStagingEnv(process.env);
    await mongoose.connect(process.env.MONGODB_URI);
    try {
      const summary = await seedStagingHospitals();
      console.log('Synthetic staging seed complete:', JSON.stringify(summary));
    } finally {
      await mongoose.connection.close();
    }
  })().catch((err) => {
    console.error('Staging seed aborted:', err.message);
    process.exit(1);
  });
}

module.exports = {
  SYNTHETIC_HOSPITALS,
  assertSafeStagingEnv,
  seedStagingHospitals
};
