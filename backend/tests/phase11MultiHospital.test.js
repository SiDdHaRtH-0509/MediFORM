const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const User = require('../models/User');
const Transfer = require('../models/Transfer');
const Referral = require('../models/Referral');
const Consent = require('../models/Consent');
const Notification = require('../models/Notification');
const { acquireLease, releaseLease, getLeaseStatus } = require('../services/schedulerLeaseService');

let mongoServer;
const JWT_SECRET = process.env.JWT_SECRET || 'mediform_super_secret_jwt_key_2026';

function sign(u) {
  return jwt.sign(
    {
      userId: u._id, email: u.email, username: u.username, name: u.name,
      role: u.role, hospitalName: u.hospitalName, tokenVersion: u.tokenVersion || 0
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function seedThreeHospitalEnv() {
  const pwd = 'SynthPassword123!';
  const specs = [
    { key: 'hospA_ed', email: 'ed@central-gen.synth', name: 'Dr. Central ED', hospitalName: 'Central General Hospital', department: 'Emergency', verificationStatus: 'VERIFIED' },
    { key: 'hospA_med', email: 'med@central-gen.synth', name: 'Dr. Central Med', hospitalName: 'Central General Hospital', department: 'General Medicine', verificationStatus: 'VERIFIED' },
    { key: 'hospB_cardio', email: 'cardio@city-spec.synth', name: 'Dr. City Cardio', hospitalName: 'City Specialty Hospital', department: 'Cardiology', verificationStatus: 'VERIFIED' },
    { key: 'hospB_cardio2', email: 'cardio2@city-spec.synth', name: 'Dr. City Cardio 2', hospitalName: 'City Specialty Hospital', department: 'Cardiology', verificationStatus: 'VERIFIED' },
    { key: 'hospB_icu', email: 'icu@city-spec.synth', name: 'Dr. City ICU', hospitalName: 'City Specialty Hospital', department: 'Intensive Care', verificationStatus: 'VERIFIED' },
    { key: 'hospC_rad', email: 'rad@regional-med.synth', name: 'Dr. Regional Rad', hospitalName: 'Regional Medical Centre', department: 'Radiology', verificationStatus: 'VERIFIED' },
    { key: 'verifier', email: 'verifier@board.synth', name: 'Dr. Board Verifier', hospitalName: 'Regional Medical Centre', department: 'General Medicine', verificationStatus: 'VERIFIED', isInstitutionalVerifier: true }
  ];
  const env = { users: {}, tokens: {} };
  for (const s of specs) {
    const u = await User.create({ ...s, username: s.email, password: pwd, role: 'doctor', isEmailVerified: true });
    env.users[s.key] = u;
    env.tokens[s.key] = sign(u);
  }
  const patA = await User.create({ email: 'pat-cgh-01@synth.internal', username: 'pat-cgh-01', name: 'Synth Patient CGH', password: pwd, role: 'patient', isEmailVerified: true });
  env.users.patA = patA;
  env.tokens.patA = sign(patA);
  const patB = await User.create({ email: 'pat-csh-02@synth.internal', username: 'pat-csh-02', name: 'Synth Patient CSH', password: pwd, role: 'patient', isEmailVerified: true });
  env.users.patB = patB;
  env.tokens.patB = sign(patB);
  return env;
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.connection.close();
  await mongoServer.stop();
});

beforeEach(async () => {
  const cols = await mongoose.connection.db.collections();
  for (const c of cols) await c.deleteMany({});
});

describe('Phase 11 — Three-Hospital Isolation, Workflows & Distributed Scheduler Lease', () => {
  test('Scenario A & Isolation: Hospital A -> Hospital B routine referral succeeds while Hospital C is strictly blocked', async () => {
    const env = await seedThreeHospitalEnv();

    // Unsupported roles cannot self-register as doctor equivalents
    const nurseRes = await request(app).post('/api/auth/register').send({ email: 'n@cgh.synth', password: 'Password123!', role: 'nurse', hospitalName: 'Central General Hospital' });
    const adminRes = await request(app).post('/api/auth/register').send({ email: 'a@cgh.synth', password: 'Password123!', role: 'hospital_admin', hospitalName: 'Central General Hospital' });
    expect(nurseRes.status).toBe(400);
    expect(adminRes.status).toBe(400);

    // 1. Hospital A screens patient & grants consent for Hospital B receiving doctor
    const scr = await request(app).post('/api/screenings').set('Authorization', `Bearer ${env.tokens.hospA_ed}`).send({
      pid: 'pat-cgh-01', patientName: 'Synth Patient CGH', age: 52,
      vitals: { rr: 18, spo2: 96, bp: '124/80', hr: 82, gcs: 15, temp: 36.9, onOxygen: false },
      investigations: [{ name: 'HbA1c', status: 'Abnormal', notes: 'Elevated' }]
    });
    expect(scr.status).toBe(201);

    const consent = await request(app).post('/api/consent').set('Authorization', `Bearer ${env.tokens.patA}`).send({
      purpose: 'SPECIALIST_REFERRAL',
      authorizedHospital: 'City Specialty Hospital',
      authorizedDoctorId: env.users.hospB_cardio._id,
      permittedCategories: ['DEMOGRAPHICS', 'SCREENING_RESULTS', 'REFERRAL_DETAILS']
    });
    expect(consent.status).toBe(201);

    const ref = await request(app).post('/api/referrals').set('Authorization', `Bearer ${env.tokens.hospA_ed}`).send({
      sourceScreeningId: scr.body.screening.screeningId,
      clinicalReason: 'Outpatient cardiology consultation',
      priority: 'Routine',
      receivingHospital: 'City Specialty Hospital',
      receivingDepartment: 'Cardiology',
      receivingDoctorId: env.users.hospB_cardio._id
    });
    expect(ref.status).toBe(201);
    const refId = ref.body.referral.referralId;

    // 2. Hospital C (unaffiliated) blocked across list, detail, screening, QR, cancel, EMS
    expect((await request(app).get('/api/referrals').set('Authorization', `Bearer ${env.tokens.hospC_rad}`)).body.count).toBe(0);
    expect((await request(app).get(`/api/referrals/${refId}`).set('Authorization', `Bearer ${env.tokens.hospC_rad}`)).status).toBe(403);
    expect((await request(app).get('/api/screenings').set('Authorization', `Bearer ${env.tokens.hospC_rad}`)).body.count).toBe(0);
    expect((await request(app).post(`/api/referrals/${refId}/qr`).set('Authorization', `Bearer ${env.tokens.hospC_rad}`).send({})).status).toBe(403);
    expect((await request(app).post(`/api/referrals/${refId}/cancel`).set('Authorization', `Bearer ${env.tokens.hospC_rad}`).send({ reason: 'x' })).status).toBe(403);

    // 3. Another doctor at Hospital B (same hospital, NOT consent recipient) cannot read consent-restricted referral
    expect((await request(app).get(`/api/referrals/${refId}`).set('Authorization', `Bearer ${env.tokens.hospB_icu}`)).status).toBe(403);

    // 4. Hospital B receiving doctor completes full lifecycle
    expect((await request(app).get(`/api/referrals/${refId}`).set('Authorization', `Bearer ${env.tokens.hospB_cardio}`)).status).toBe(200);
    expect((await request(app).post(`/api/referrals/${refId}/acknowledge`).set('Authorization', `Bearer ${env.tokens.hospB_cardio}`).send({ notes: 'Received' })).status).toBe(200);
    expect((await request(app).post(`/api/referrals/${refId}/accept`).set('Authorization', `Bearer ${env.tokens.hospB_cardio}`).send({})).status).toBe(200);
    expect((await request(app).post(`/api/referrals/${refId}/start-treatment`).set('Authorization', `Bearer ${env.tokens.hospB_cardio}`).send({})).status).toBe(200);
    expect((await request(app).post(`/api/referrals/${refId}/treatment`).set('Authorization', `Bearer ${env.tokens.hospB_cardio}`).send({ treatmentSummary: 'Reviewed and managed' })).status).toBe(200);
    expect((await request(app).post(`/api/referrals/${refId}/confirm-care`).set('Authorization', `Bearer ${env.tokens.hospB_cardio}`).send({ confirmationSummary: 'Confirmed' })).status).toBe(200);
    expect((await request(app).post(`/api/referrals/${refId}/close`).set('Authorization', `Bearer ${env.tokens.hospB_cardio}`).send({ closureNotes: 'Closed' })).status).toBe(200);

    // Patient A cannot read Patient B's data across hospitals
    expect((await request(app).get(`/api/referrals/${refId}`).set('Authorization', `Bearer ${env.tokens.patB}`)).status).toBe(403);
  });

  test('Scenario B & C: Emergency cross-hospital referral + reassignment revokes old doctor action rights', async () => {
    const env = await seedThreeHospitalEnv();
    const scr = await request(app).post('/api/screenings').set('Authorization', `Bearer ${env.tokens.hospA_ed}`).send({
      pid: 'pat-csh-02', patientName: 'Synth Patient CSH', age: 66,
      vitals: { rr: 28, spo2: 89, bp: '84/52', hr: 136, gcs: 13, temp: 39.2, onOxygen: true }
    });
    expect(scr.body.screening.evaluation.riskLevel).toBe('HIGH');

    const ref = await request(app).post('/api/referrals').set('Authorization', `Bearer ${env.tokens.hospA_ed}`).send({
      sourceScreeningId: scr.body.screening.screeningId,
      clinicalReason: 'Emergency acute deterioration (synthetic)',
      priority: 'Emergency',
      receivingHospital: 'City Specialty Hospital',
      receivingDepartment: 'Cardiology',
      receivingDoctorId: env.users.hospB_cardio._id
    });
    expect(ref.status).toBe(201);
    const refId = ref.body.referral.referralId;

    // Reassign to Cardio 2
    const reassign = await request(app).post(`/api/referrals/${refId}/reassign`).set('Authorization', `Bearer ${env.tokens.hospA_ed}`).send({
      newReceivingDoctorId: env.users.hospB_cardio2._id,
      reason: 'Primary specialist unavailable'
    });
    expect(reassign.status).toBe(200);
    expect(reassign.body.referral.assignmentHistory.length).toBeGreaterThanOrEqual(2);

    // Old receiving doctor at same hospital blocked
    expect((await request(app).post(`/api/referrals/${refId}/acknowledge`).set('Authorization', `Bearer ${env.tokens.hospB_cardio}`).send({})).status).toBe(403);
    // New receiving doctor allowed
    expect((await request(app).post(`/api/referrals/${refId}/acknowledge`).set('Authorization', `Bearer ${env.tokens.hospB_cardio2}`).send({})).status).toBe(200);
  });

  test('Scenario D & 48h history: Idempotent retry prevents duplicate transfer & old cross-hospital records stay minimized', async () => {
    const env = await seedThreeHospitalEnv();
    const idem = `MH-IDEM-${Date.now()}`;
    const payload = {
      pid: 'pat-cgh-01', nam: 'Synth Patient CGH', age: 52, bg: 'O+',
      fh: 'Central General Hospital', th: 'City Specialty Hospital',
      rt: 'Cardiology eval', priority: 'Urgent', pd: 'Unstable angina (synthetic)'
    };
    const r1 = await request(app).post('/api/transfers').set('Authorization', `Bearer ${env.tokens.hospA_ed}`).set('Idempotency-Key', idem).send(payload);
    const r2 = await request(app).post('/api/transfers').set('Authorization', `Bearer ${env.tokens.hospA_ed}`).set('Idempotency-Key', idem).send(payload);
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r1.body.transfer._id).toBe(r2.body.transfer._id);
    expect(await Transfer.countDocuments({ pid: 'pat-cgh-01' })).toBe(1);

    // Older >48h transfer minimized to exactly 4 fields
    await Transfer.create({
      pid: 'PAT-OLD-MH', nam: 'Archive MH', age: 71, bg: 'B+',
      fh: 'Central General Hospital', th: 'Regional Medical Centre',
      rt: 'Old transfer', pd: 'SECRET_MH_DIAG',
      issuerUserId: env.users.hospA_ed._id, issuerUsername: env.users.hospA_ed.username,
      submittedAt: new Date(Date.now() - 80 * 3600 * 1000)
    });
    const arch = await request(app).get('/api/transfers/history/archive').set('Authorization', `Bearer ${env.tokens.hospA_ed}`);
    expect(arch.status).toBe(200);
    expect(JSON.stringify(arch.body)).not.toContain('SECRET_MH_DIAG');
    expect(Object.keys(arch.body.summaries[0]).sort()).toEqual(['fromHospital', 'patientName', 'toHospital', 'transferredAt']);
  });

  test('Distributed MongoDB atomic lease: only ONE of two concurrent instances wins and failover succeeds after expiry', async () => {
    const now = new Date('2026-12-30T12:00:00Z');
    const [instA, instB] = await Promise.all([
      acquireLease('monitoring_scheduler', { ownerId: 'instance-A', ttlMs: 30000, now }),
      acquireLease('monitoring_scheduler', { ownerId: 'instance-B', ttlMs: 30000, now })
    ]);
    const winners = [instA, instB].filter((r) => r.acquired);
    expect(winners.length).toBe(1);

    const winnerId = winners[0].ownerId;
    const loserId = winnerId === 'instance-A' ? 'instance-B' : 'instance-A';

    // Loser cannot steal lease while valid
    const stealAttempt = await acquireLease('monitoring_scheduler', { ownerId: loserId, ttlMs: 30000, now: new Date(now.getTime() + 5000) });
    expect(stealAttempt.acquired).toBe(false);

    // After lease expires (simulating crashed winner), loser takes over automatically
    const failover = await acquireLease('monitoring_scheduler', { ownerId: loserId, ttlMs: 30000, now: new Date(now.getTime() + 31000) });
    expect(failover.acquired).toBe(true);

    await releaseLease('monitoring_scheduler', { ownerId: loserId, status: 'SUCCESS', now: new Date(now.getTime() + 32000) });
    const status = await getLeaseStatus('monitoring_scheduler');
    expect(status.lastRunStatus).toBe('SUCCESS');
    expect(status.runCount).toBe(2);
  });

  test('Consent revocation invalidates active transfer access across hospital boundaries', async () => {
    const env = await seedThreeHospitalEnv();
    const consent = await request(app).post('/api/consent').set('Authorization', `Bearer ${env.tokens.patA}`).send({
      purpose: 'EMERGENCY_TRANSFER',
      authorizedHospital: 'City Specialty Hospital',
      authorizedDoctorId: env.users.hospB_cardio._id,
      permittedCategories: ['DEMOGRAPHICS', 'REFERRAL_DETAILS']
    });
    const tr = await request(app).post('/api/transfers').set('Authorization', `Bearer ${env.tokens.hospA_ed}`).send({
      pid: 'pat-cgh-01', nam: 'Synth Patient CGH', age: 52, bg: 'O+',
      fh: 'Central General Hospital', th: 'City Specialty Hospital',
      rt: 'Emergency transfer', priority: 'Emergency', pd: 'STEMI (synthetic)'
    });
    const qr = await request(app).post('/api/qr/generate').set('Authorization', `Bearer ${env.tokens.hospA_ed}`).send({ transferId: tr.body.transfer._id });
    const qrUuid = qr.body.qrSession?.uuid || qr.body.uuid;
    const qrPin = qr.body.qrSession?.pin || qr.body.pin;

    // Revoke consent mid-workflow
    expect((await request(app).patch(`/api/consent/${consent.body.consent.consentId}/revoke`).set('Authorization', `Bearer ${env.tokens.patA}`).send({ reason: 'Withdrawn' })).status).toBe(200);
    // QR validate denied (410)
    expect((await request(app).post(`/api/qr/validate/${qrUuid}`).send({ pin: qrPin })).status).toBe(410);
    // Direct transfer GET by Hospital B denied (403)
    expect((await request(app).get(`/api/transfers/${tr.body.transfer._id}`).set('Authorization', `Bearer ${env.tokens.hospB_cardio}`)).status).toBe(403);
  });
});
