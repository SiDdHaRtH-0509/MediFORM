const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const Transfer = require('../models/Transfer');
const AuditLog = require('../models/AuditLog');

jest.setTimeout(60000);

let mongoServer;
let docAToken;
let docA;
let docBToken;
let docB;

async function registerVerifiedDoctor(email, name, hospitalName) {
  const reg = await request(app)
    .post('/api/auth/register')
    .send({ email, name, password: 'password123', role: 'doctor', hospitalName });
  const ver = await request(app)
    .post('/api/auth/verify-email-otp')
    .send({ challengeId: reg.body.challengeId, otp: reg.body.devOtp });
  return { token: ver.body.token, user: ver.body.user };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const a = await registerVerifiedDoctor('doc.a@clinic.health', 'Dr. Alice', 'City General');
  docAToken = a.token;
  docA = a.user;

  const b = await registerVerifiedDoctor('doc.b@clinic.health', 'Dr. Bob', 'Metro Heart');
  docBToken = b.token;
  docB = b.user;

  const now = Date.now();
  const h = (hrs) => new Date(now - hrs * 60 * 60 * 1000);

  // Recent transfer (47h ago — MUST be in Recent, NOT in Archive)
  await Transfer.create({
    pid: 'PAT-REC-01',
    nam: 'Recent Patient',
    age: 42,
    gender: 'Male',
    bg: 'O+',
    fh: 'City General',
    th: 'Metro Heart',
    rt: 'Chest pain',
    priority: 'Emergency',
    referringDoctor: 'Dr. Alice',
    pd: 'Acute Anterior Wall STEMI',
    sum: 'Sensitive recent clinical note',
    med: [{ n: 'Heparin', d: '5000 IU', r: 'IV', frequency: 'STAT' }],
    vit: { hr: 120, bp: '90/60', spo2: 92 },
    pi: ['Troponin-I [Abnormal]'],
    issuerUserId: docA.id || docA._id,
    issuerUsername: docA.email,
    submittedAt: h(47),
    transferDateTime: h(47),
  });

  // Historical transfer (49h ago — MUST be in Archive ONLY with 4 fields)
  await Transfer.create({
    pid: 'PAT-OLD-02',
    nam: 'Archived Patient',
    age: 67,
    gender: 'Female',
    bg: 'AB-',
    fh: 'City General',
    th: 'National Neuro Center',
    rt: 'Thrombolysis window',
    priority: 'Emergency',
    referringDoctor: 'Dr. Alice',
    pd: 'SecretDiagnosisTokenX',
    sum: 'CONFIDENTIAL clinical narrative',
    med: [{ n: 'Alteplase', d: '50 mg', r: 'IV', frequency: 'STAT' }],
    vit: { hr: 110, bp: '185/105', spo2: 94 },
    pi: ['CT Brain [Abnormal]: Hemorrhage ruled out'],
    alg: ['Penicillin'],
    otherDetails: [{ title: 'NPO', value: 'Strict NPO', category: 'DIETARY', priority: 'CRITICAL' }],
    issuerUserId: docA.id || docA._id,
    issuerUsername: docA.email,
    submittedAt: h(49),
    transferDateTime: h(49),
  });

  // Second historical transfer (120h ago) owned by docA, shared with docB as recipient
  await Transfer.create({
    pid: 'PAT-OLD-03',
    nam: 'Shared Older Patient',
    age: 55,
    gender: 'Male',
    bg: 'B+',
    fh: 'City General',
    th: 'Metro Heart',
    rt: 'Follow-up cath',
    priority: 'Urgent',
    pd: 'Coronary Artery Disease',
    issuerUserId: docA.id || docA._id,
    issuerUsername: docA.email,
    recipientUserIds: [docB.id || docB._id],
    submittedAt: h(120),
    transferDateTime: h(120),
  });
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Rolling 48-hour Transfer Access Minimization & Authorization', () => {
  test('GET /api/transfers/history/recent returns ONLY transfers within last 48 hours', async () => {
    const res = await request(app)
      .get('/api/transfers/history/recent')
      .set('Authorization', `Bearer ${docAToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.windowHours).toBe(48);
    expect(res.body.transfers).toHaveLength(1);
    expect(res.body.transfers[0].nam).toBe('Recent Patient');
    expect(res.body.transfers[0].pid).toBe('PAT-REC-01');
    // Operational list view does not dump full clinical notes/meds/vitals
    expect(res.body.transfers[0].med).toBeUndefined();
    expect(res.body.transfers[0].vit).toBeUndefined();
    expect(res.body.transfers[0].sum).toBeUndefined();
  });

  test('GET /api/transfers/history/archive returns ONLY the 4 permitted summary fields', async () => {
    const res = await request(app)
      .get('/api/transfers/history/archive')
      .set('Authorization', `Bearer ${docAToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.summaries).toHaveLength(2);

    const first = res.body.summaries[0];
    expect(Object.keys(first).sort()).toEqual([
      'fromHospital',
      'patientName',
      'toHospital',
      'transferredAt',
    ]);
    expect(first.patientName).toBe('Archived Patient');
    expect(first.fromHospital).toBe('City General');
    expect(first.toHospital).toBe('National Neuro Center');
    expect(new Date(first.transferredAt).toISOString()).toBe(first.transferredAt);

    // Strictly verify ZERO sensitive fields leak in serialized response
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('PAT-OLD-02');
    expect(serialized).not.toContain('SecretDiagnosisTokenX');
    expect(serialized).not.toContain('CONFIDENTIAL');
    expect(serialized).not.toContain('Alteplase');
    expect(serialized).not.toContain('Penicillin');
    expect(serialized).not.toContain('Strict NPO');
  });

  test('Archive search does NOT match hidden clinical fields (prevents inference oracle)', async () => {
    const diagSearch = await request(app)
      .get('/api/transfers/history/archive?search=SecretDiagnosisTokenX')
      .set('Authorization', `Bearer ${docAToken}`);
    expect(diagSearch.status).toBe(200);
    expect(diagSearch.body.summaries).toHaveLength(0);

    const nameSearch = await request(app)
      .get('/api/transfers/history/archive?search=Archived')
      .set('Authorization', `Bearer ${docAToken}`);
    expect(nameSearch.status).toBe(200);
    expect(nameSearch.body.summaries).toHaveLength(1);
    expect(nameSearch.body.summaries[0].patientName).toBe('Archived Patient');
  });

  test('Archive sort oldest/newest works chronologically', async () => {
    const oldest = await request(app)
      .get('/api/transfers/history/archive?sort=oldest')
      .set('Authorization', `Bearer ${docAToken}`);
    expect(oldest.status).toBe(200);
    expect(oldest.body.summaries[0].patientName).toBe('Shared Older Patient');
    expect(oldest.body.summaries[1].patientName).toBe('Archived Patient');
  });

  test('Authorization isolation prevents doctor B from seeing doctor A unshared transfers (IDOR)', async () => {
    const res = await request(app)
      .get('/api/transfers/history/archive')
      .set('Authorization', `Bearer ${docBToken}`);
    expect(res.status).toBe(200);
    expect(res.body.summaries).toHaveLength(1);
    expect(res.body.summaries[0].patientName).toBe('Shared Older Patient');

    const recentB = await request(app)
      .get('/api/transfers/history/recent')
      .set('Authorization', `Bearer ${docBToken}`);
    expect(recentB.status).toBe(200);
    expect(recentB.body.transfers).toHaveLength(0);
  });

  test('Underlying clinical records are preserved intact and access is audit-logged', async () => {
    const archivedInDb = await Transfer.findOne({ pid: 'PAT-OLD-02' });
    expect(archivedInDb).not.toBeNull();
    expect(archivedInDb.pd).toBe('SecretDiagnosisTokenX');
    expect(archivedInDb.med).toHaveLength(1);
    expect(archivedInDb.alg).toContain('Penicillin');

    const logs = await AuditLog.find({
      action: { $in: ['VIEW_RECENT_TRANSFERS', 'VIEW_TRANSFER_HISTORY_SUMMARY'] }
    });
    expect(logs.length).toBeGreaterThanOrEqual(2);
  });
});
