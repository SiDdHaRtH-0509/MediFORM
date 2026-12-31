const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const User = require('../models/User');
const Transfer = require('../models/Transfer');
const QRSession = require('../models/QRSession');
const otpService = require('../services/otpService');

let mongoServer;
const JWT_SECRET = process.env.JWT_SECRET || 'mediform_super_secret_jwt_key_2026';

async function registerDoctor(email, hospitalName, verificationStatus = 'VERIFIED') {
  const pwd = 'TestPassword123!';
  const user = await User.create({
    email, username: email, name: email.split('@')[0], password: pwd,
    role: 'doctor', hospitalName, verificationStatus, isEmailVerified: true
  });
  const token = jwt.sign(
    { userId: user._id, email: user.email, username: user.username, role: 'doctor', hospitalName, tokenVersion: 0 },
    JWT_SECRET, { expiresIn: '1h' }
  );
  return { user, token };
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
  const collections = await mongoose.connection.db.collections();
  for (const col of collections) {
    await col.deleteMany({});
  }
});

describe('Hospital Audit Security Hardening Regressions', () => {
  test('SEC-01: patient substring IDOR is blocked (pat10 cannot access pat100)', async () => {
    const docA = await registerDoctor('doca@metro.org', 'Metro Hospital');
    const docB = await registerDoctor('docb@apex.org', 'Apex Hospital');
    const pat10 = await User.create({ email: 'pat10@internal', username: 'pat10', name: 'P10', password: 'Password123!', role: 'patient', isEmailVerified: true });
    const pat10Token = jwt.sign({ userId: pat10._id, email: pat10.email, username: 'pat10', role: 'patient', tokenVersion: 0 }, JWT_SECRET);

    const scr = await request(app).post('/api/screenings').set('Authorization', `Bearer ${docA.token}`).send({
      pid: 'pat100', patientName: 'Patient 100', age: 40,
      vitals: { rr: 26, spo2: 91, bp: '88/55', hr: 130, gcs: 14, temp: 38.9 }
    });
    const ref = await request(app).post('/api/referrals').set('Authorization', `Bearer ${docA.token}`).send({
      sourceScreeningId: scr.body.screening.screeningId, clinicalReason: 'Urgent',
      receivingHospital: 'Apex Hospital', receivingDoctorId: docB.user._id
    });

    const idorRef = await request(app).get(`/api/referrals/${ref.body.referral.referralId}`).set('Authorization', `Bearer ${pat10Token}`);
    expect(idorRef.status).toBe(403);
    const idorScr = await request(app).get(`/api/screenings/${scr.body.screening.screeningId}`).set('Authorization', `Bearer ${pat10Token}`);
    expect(idorScr.status).toBe(403);
  });

  test('SEC-02/03/04/05/06/07/08: external unaffiliated doctor is isolated across EMS, dispatch, cancel, QR, listings, and follow-ups', async () => {
    const docA = await registerDoctor('a@metro.org', 'Metro Hospital');
    const docB = await registerDoctor('b@apex.org', 'Apex Hospital');
    const ext = await registerDoctor('ext@external.org', 'External Hospital');

    const tr = await request(app).post('/api/transfers').set('Authorization', `Bearer ${docA.token}`).send({
      pid: 'SYN-ISO-1', nam: 'Iso Patient', age: 50, bg: 'O+',
      fh: 'Metro Hospital', th: 'Apex Hospital', rt: 'Eval', priority: 'Emergency', pd: 'ACS'
    });
    expect(tr.status).toBe(201);

    const scr = await request(app).post('/api/screenings').set('Authorization', `Bearer ${docA.token}`).send({
      pid: 'SYN-ISO-1', patientName: 'Iso Patient', age: 50,
      vitals: { rr: 27, spo2: 90, bp: '88/52', hr: 134, gcs: 14, temp: 39.0 }
    });
    const ref = await request(app).post('/api/referrals').set('Authorization', `Bearer ${docA.token}`).send({
      sourceScreeningId: scr.body.screening.screeningId, clinicalReason: 'Cardio',
      receivingHospital: 'Apex Hospital', receivingDoctorId: docB.user._id
    });
    const qr = await request(app).post('/api/qr/generate').set('Authorization', `Bearer ${docA.token}`).send({ transferId: tr.body.transfer._id });
    const qrUuid = qr.body.qrSession?.uuid || qr.body.uuid;
    expect(qrUuid).toBeTruthy();
    const flp = await request(app).post('/api/follow-ups').set('Authorization', `Bearer ${docB.token}`).send({
      referralId: ref.body.referral.referralId, dueDate: new Date(Date.now() + 86400000).toISOString(), instructions: 'Review'
    });

    expect((await request(app).get(`/api/transfers/${tr.body.transfer._id}/ems-status`).set('Authorization', `Bearer ${ext.token}`)).status).toBe(403);
    expect((await request(app).post('/api/qr/dispatch').set('Authorization', `Bearer ${ext.token}`).send({ uuid: qrUuid, recipientEmail: ext.user.email, shareUrl: 'https://evil.example/phish' })).status).toBe(403);
    expect((await request(app).post(`/api/referrals/${ref.body.referral.referralId}/cancel`).set('Authorization', `Bearer ${ext.token}`).send({ reason: 'x' })).status).toBe(403);
    expect((await request(app).post(`/api/referrals/${ref.body.referral.referralId}/qr`).set('Authorization', `Bearer ${ext.token}`).send({})).status).toBe(403);
    expect((await request(app).get('/api/screenings').set('Authorization', `Bearer ${ext.token}`)).body.count).toBe(0);
    expect((await request(app).get('/api/screenings/flagged').set('Authorization', `Bearer ${ext.token}`)).body.count).toBe(0);
    expect((await request(app).get('/api/referrals').set('Authorization', `Bearer ${ext.token}`)).body.count).toBe(0);
    expect((await request(app).get(`/api/follow-ups/${flp.body.followUp.followUpId}`).set('Authorization', `Bearer ${ext.token}`)).status).toBe(403);
    expect((await request(app).patch(`/api/follow-ups/${flp.body.followUp.followUpId}/attendance`).set('Authorization', `Bearer ${ext.token}`).send({ attended: true })).status).toBe(403);
  });

  test('SEC-09/10: revoked JWT denied on EMS routes and EMS wrong QR PIN increments failedAttempts', async () => {
    const docA = await registerDoctor('ems@metro.org', 'Metro Hospital');
    const tr = await request(app).post('/api/transfers').set('Authorization', `Bearer ${docA.token}`).send({
      pid: 'SYN-EMS-1', nam: 'EMS Patient', age: 0, bg: 'O+',
      fh: 'Metro Hospital', th: 'Apex Hospital', rt: 'NICU', priority: 'Emergency', pd: 'Neonate RDS'
    });
    expect(tr.status).toBe(201); // Also proves neonatal age: 0 succeeds!

    const qr = await request(app).post('/api/qr/generate').set('Authorization', `Bearer ${docA.token}`).send({ transferId: tr.body.transfer._id });
    const qrUuid = qr.body.qrSession?.uuid || qr.body.uuid;
    expect(qrUuid).toBeTruthy();
    await request(app).get(`/api/transfers/${tr.body.transfer._id}/ems-status`)
      .set('X-QR-UUID', qrUuid)
      .set('X-QR-PIN', '000000');
    const sess = await QRSession.findOne({ uuid: qrUuid });
    expect(sess.failedAttempts).toBe(1);

    await User.updateOne({ _id: docA.user._id }, { $inc: { tokenVersion: 1 } });
    const revokedEms = await request(app).get(`/api/transfers/${tr.body.transfer._id}/ems-status`).set('Authorization', `Bearer ${docA.token}`);
    expect(revokedEms.status).toBe(403);
  });

  test('SEC-11: otpService never returns devOtp outside test or SHOW_DEV_OTP=true', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevShow = process.env.SHOW_DEV_OTP;
    const prevOtp = process.env.OTP_SERVER_SECRET;
    process.env.NODE_ENV = 'production';
    process.env.OTP_SERVER_SECRET = require('crypto').randomBytes(32).toString('hex');
    delete process.env.SHOW_DEV_OTP;
    try {
      const ch = await otpService.createChallenge({ identifier: 'prodcheck@synth.org', purpose: 'PASSWORD_RESET' });
      expect(ch.devOtp).toBeUndefined();
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevShow !== undefined) process.env.SHOW_DEV_OTP = prevShow;
      if (prevOtp !== undefined) process.env.OTP_SERVER_SECRET = prevOtp;
      else delete process.env.OTP_SERVER_SECRET;
    }
  });

  test('SEC-12/13 & Role/Reassignment: regex escaped, PUT /api/user/profile triggers re-verification, nurse role rejected, reassigned old doctor blocked', async () => {
    const docA = await registerDoctor('r1@metro.org', 'Metro Hospital');
    const docB = await registerDoctor('r2@apex.org', 'Apex Hospital');
    const docC = await registerDoctor('r3@apex.org', 'Apex Hospital');

    expect((await request(app).get('/api/user/doctors?search=[unclosed').set('Authorization', `Bearer ${docA.token}`)).status).toBe(200);
    expect((await request(app).post('/api/auth/register').send({ email: 'nurse@metro.org', password: 'Password123!', role: 'nurse', hospitalName: 'Metro Hospital' })).status).toBe(400);

    const profRes = await request(app).put('/api/user/profile').set('Authorization', `Bearer ${docA.token}`).send({ hospitalName: 'Different Hospital' });
    expect(profRes.status).toBe(200);
    expect(profRes.body.reverificationTriggered).toBe(true);
    expect(profRes.body.profile.verificationStatus).toBe('RESUBMISSION_REQUIRED');

    const scr = await request(app).post('/api/screenings').set('Authorization', `Bearer ${docA.token}`).send({
      pid: 'SYN-REAS-1', patientName: 'Reas Patient', age: 60,
      vitals: { rr: 27, spo2: 91, bp: '90/55', hr: 128, gcs: 15, temp: 38.6 }
    });
    const ref = await request(app).post('/api/referrals').set('Authorization', `Bearer ${docA.token}`).send({
      sourceScreeningId: scr.body.screening.screeningId, clinicalReason: 'Cardio',
      receivingHospital: 'Apex Hospital', receivingDoctorId: docB.user._id
    });
    await request(app).post(`/api/referrals/${ref.body.referral.referralId}/reassign`).set('Authorization', `Bearer ${docA.token}`).send({
      newReceivingDoctorId: docC.user._id, reason: 'Unavailable'
    });
    const oldAck = await request(app).post(`/api/referrals/${ref.body.referral.referralId}/acknowledge`).set('Authorization', `Bearer ${docB.token}`).send({});
    expect(oldAck.status).toBe(403);
  });
});
