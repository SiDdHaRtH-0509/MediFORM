const fs = require('fs');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const User = require('../models/User');
const Referral = require('../models/Referral');
const DoctorCredentialVerification = require('../models/DoctorCredentialVerification');
const AuditLog = require('../models/AuditLog');

let mongoServer;
const JWT_SECRET = process.env.JWT_SECRET || 'mediform_super_secret_jwt_key_2026';

function signToken(user) {
  return jwt.sign(
    {
      userId: user._id,
      email: user.email,
      username: user.username,
      role: user.role,
      hospitalName: user.hospitalName,
      tokenVersion: user.tokenVersion || 0
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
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

describe('Phase 10.1 — Account Deletion, Dependencies & Auditability', () => {
  test('unauthorized deletion attempt without token returns 401', async () => {
    const res = await request(app).delete('/api/user/profile');
    expect(res.status).toBe(401);
  });

  test('patient with no active records can permanently delete when mode=HARD_DELETE', async () => {
    const pat = await User.create({
      email: 'cleanpat@synth.internal', username: 'cleanpat', name: 'Clean Pat',
      password: 'Password123!', role: 'patient', isEmailVerified: true
    });
    const token = signToken(pat);
    const res = await request(app).delete('/api/user/profile').set('Authorization', `Bearer ${token}`).send({ mode: 'HARD_DELETE' });
    expect(res.status).toBe(200);
    expect(res.body.outcome).toBe('PERMANENTLY_DELETED');
    expect(await User.findById(pat._id)).toBeNull();
    expect(await AuditLog.countDocuments({ action: 'ACCOUNT_DELETED', actorId: pat._id })).toBe(1);
  });

  test('patient with active referral blocks HARD_DELETE (409) and deactivates safely preserving referral', async () => {
    const docA = await User.create({ email: 'da@h1.org', username: 'da@h1.org', name: 'Dr A', password: 'Password123!', role: 'doctor', hospitalName: 'Hospital A', isEmailVerified: true });
    const docB = await User.create({ email: 'db@h2.org', username: 'db@h2.org', name: 'Dr B', password: 'Password123!', role: 'doctor', hospitalName: 'Hospital B', isEmailVerified: true });
    const pat = await User.create({ email: 'patact@synth.internal', username: 'patact', name: 'Active Pat', password: 'Password123!', role: 'patient', isEmailVerified: true });
    const docAToken = signToken(docA);
    const patToken = signToken(pat);

    const scr = await request(app).post('/api/screenings').set('Authorization', `Bearer ${docAToken}`).send({
      pid: 'patact', patientName: 'Active Pat', age: 44,
      vitals: { rr: 27, spo2: 90, bp: '88/54', hr: 132, gcs: 14, temp: 39.0 }
    });
    const ref = await request(app).post('/api/referrals').set('Authorization', `Bearer ${docAToken}`).send({
      sourceScreeningId: scr.body.screening.screeningId, clinicalReason: 'Urgent cardio',
      receivingHospital: 'Hospital B', receivingDoctorId: docB._id
    });
    expect(ref.status).toBe(201);

    const hardAttempt = await request(app).delete('/api/user/profile').set('Authorization', `Bearer ${patToken}`).send({ mode: 'HARD_DELETE' });
    expect(hardAttempt.status).toBe(409);
    expect(hardAttempt.body.error.code).toBe('RETENTION_RECORDS_EXIST');

    const deact = await request(app).delete('/api/user/profile').set('Authorization', `Bearer ${patToken}`).send({ reason: 'privacy withdrawal' });
    expect(deact.status).toBe(200);
    expect(deact.body.outcome).toBe('DEACTIVATED_RECORDS_RETAINED');
    expect(deact.body.dependencies.activeReferrals).toBeGreaterThanOrEqual(1);

    // Referral record remains intact
    expect(await Referral.findOne({ referralId: ref.body.referral.referralId })).not.toBeNull();
    // Session reuse blocked
    const reuse = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${patToken}`);
    expect(reuse.status).toBe(403);
    expect(reuse.body.error.code).toBe('ACCOUNT_DEACTIVATED');
    // Repeated deletion request rejected
    const repeat = await request(app).delete('/api/user/profile').set('Authorization', `Bearer ${patToken}`);
    expect(repeat.status).toBe(403);
  });

  test('doctor with verification history and assigned referral is deactivated, login blocked, audits privacy-safe', async () => {
    const docA = await User.create({ email: 'refdoc@h1.org', username: 'refdoc@h1.org', name: 'Ref Doc', password: 'Password123!', role: 'doctor', hospitalName: 'Hospital A', isEmailVerified: true });
    const docB = await User.create({ email: 'recdoc@h2.org', username: 'recdoc@h2.org', name: 'Rec Doc', password: 'Password123!', role: 'doctor', hospitalName: 'Hospital B', isEmailVerified: true });
    await DoctorCredentialVerification.create({
      doctorId: docB._id, medicalRegistrationNumber: 'REG-1234', registrationAuthority: 'State Board',
      registrationJurisdiction: 'Demo', status: 'VERIFIED', documents: []
    });
    const docAToken = signToken(docA);
    const docBToken = signToken(docB);

    const scr = await request(app).post('/api/screenings').set('Authorization', `Bearer ${docAToken}`).send({
      pid: 'PAT-DOC-DEP', patientName: 'Dep Pat', age: 52,
      vitals: { rr: 26, spo2: 91, bp: '89/55', hr: 128, gcs: 15, temp: 38.8 }
    });
    await request(app).post('/api/referrals').set('Authorization', `Bearer ${docAToken}`).send({
      sourceScreeningId: scr.body.screening.screeningId, clinicalReason: 'Specialty review',
      receivingHospital: 'Hospital B', receivingDoctorId: docB._id
    });

    const hardAttempt = await request(app).delete('/api/user/profile').set('Authorization', `Bearer ${docBToken}`).send({ mode: 'HARD_DELETE' });
    expect(hardAttempt.status).toBe(409);

    const deact = await request(app).delete('/api/user/profile').set('Authorization', `Bearer ${docBToken}`).send({ reason: 'leaving institution' });
    expect(deact.status).toBe(200);
    expect(deact.body.dependencies.totalVerifications).toBe(1);
    expect(deact.body.dependencies.activeReferrals).toBe(1);

    // Verification record preserved
    expect(await DoctorCredentialVerification.countDocuments({ doctorId: docB._id })).toBe(1);
    // Login blocked for deactivated account
    const loginAttempt = await request(app).post('/api/auth/login').send({ email: docB.email, password: 'Password123!' });
    expect(loginAttempt.status).toBe(403);
    expect(loginAttempt.body.error.code).toBe('ACCOUNT_DEACTIVATED');

    // Audit records exist for all 3 actions (plus earlier rejected HARD_DELETE request) and contain no password/token/secret strings
    const logs = await AuditLog.find({ actorId: docB._id, action: { $in: ['ACCOUNT_DELETION_REQUESTED', 'ACCOUNT_DEACTIVATED', 'ACCOUNT_SESSION_REVOKED'] } });
    expect(new Set(logs.map((l) => l.action)).size).toBe(3);
    expect(logs.length).toBe(4);
    const dumped = JSON.stringify(logs).toLowerCase();
    expect(dumped).not.toContain('password123!');
    expect(dumped).not.toContain('eyj');
  });
});

describe('Phase 10.1 — Sensitive Draft Storage Audit Verification', () => {
  test('frontend never writes patient drafts to localStorage/sessionStorage and clears legacy keys on logout/switch', () => {
    const tf = fs.readFileSync(path.resolve(__dirname, '../../frontend/src/components/forms/TransferForm.jsx'), 'utf8');
    const home = fs.readFileSync(path.resolve(__dirname, '../../frontend/src/components/doctor/DoctorHomeView.jsx'), 'utf8');
    const auth = fs.readFileSync(path.resolve(__dirname, '../../frontend/src/contexts/AuthContext.js'), 'utf8');
    const api = fs.readFileSync(path.resolve(__dirname, '../../frontend/src/services/api.js'), 'utf8');

    expect(tf).not.toContain('window.sessionStorage.setItem');
    expect(tf).not.toContain('storage.setItem(DRAFT_STORAGE_KEY');
    expect(home).not.toContain('DRAFT_STORAGE_KEY');
    expect(auth).toContain('purgeLegacyOfflinePhiFromStorage()');
    expect(api).toContain("'mediform_transfer_draft_v2'");
    expect(api).toContain('window.sessionStorage');
  });
});
