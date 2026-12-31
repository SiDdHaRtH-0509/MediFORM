const crypto = require('crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const User = require('../models/User');
const Transfer = require('../models/Transfer');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const SchedulerLease = require('../models/SchedulerLease');
const otpService = require('../services/otpService');
const {
  SMS_DELIVERY_STATUS,
  getSmsProviderStatus,
  submitSms
} = require('../services/smsProviderService');
const {
  acquireLease,
  renewLease,
  releaseLease,
  createLeaseRenewer,
  getLeaseStatus
} = require('../services/schedulerLeaseService');
const { processFollowUpRemindersAndStatuses } = require('../services/followUpSchedulerService');
const { runMonitoringScan } = require('../services/referralMonitoringService');

let mongoServer;

function snapshotEnv(keys) {
  const saved = {};
  for (const k of keys) saved[k] = process.env[k];
  return saved;
}

function restoreEnv(saved) {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

async function captureConsoleOutput(fn) {
  const lines = [];
  const origLog = console.log;
  const origInfo = console.info;
  const origWarn = console.warn;
  const origErr = console.error;
  const push = (...args) => lines.push(args.map((a) => (typeof a === 'string' ? a : String(a))).join(' '));
  console.log = push;
  console.info = push;
  console.warn = push;
  console.error = push;
  try {
    const result = await fn();
    return { result, lines };
  } finally {
    console.log = origLog;
    console.info = origInfo;
    console.warn = origWarn;
    console.error = origErr;
  }
}

async function registerDoctor(email, hospitalName) {
  const reg = await request(app).post('/api/auth/register').send({
    email,
    name: 'Dr. Phase112A',
    password: 'StrongPassword123!',
    role: 'doctor',
    hospitalName
  });
  const ver = await request(app).post('/api/auth/verify-email-otp').send({
    challengeId: reg.body.challengeId,
    otp: reg.body.devOtp
  });
  return { token: ver.body.token, user: ver.body.user };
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
  await Promise.all([
    SchedulerLease.deleteMany({}),
    Notification.deleteMany({}),
    AuditLog.deleteMany({}),
    Transfer.deleteMany({}),
    User.deleteMany({})
  ]);
});

describe('P11.1-SEC-01 — OTP Logging Security & Environment Suppression', () => {
  const ENV_KEYS = ['NODE_ENV', 'ALLOW_DEV_OTP_LOG', 'SHOW_DEV_OTP', 'OTP_SERVER_SECRET', 'SMTP_USER', 'SMTP_PASS', 'SMTP_HOST', 'SMTP_PORT'];

  test('development logging is disabled by default and requires explicit ALLOW_DEV_OTP_LOG=true', async () => {
    const saved = snapshotEnv(ENV_KEYS);
    const sentinel = '741852';
    try {
      process.env.NODE_ENV = 'development';
      delete process.env.ALLOW_DEV_OTP_LOG;
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;

      const off = await captureConsoleOutput(() => otpService.sendOTP('dev-off@synth.invalid', sentinel, 'LOGIN'));
      expect(off.result).toBe(false);
      expect(off.lines.some((l) => l.includes(sentinel))).toBe(false);
      expect(off.lines.some((l) => l.includes('dev-off@synth.invalid'))).toBe(false);

      process.env.ALLOW_DEV_OTP_LOG = 'true';
      const on = await captureConsoleOutput(() => otpService.sendOTP('dev-on@synth.invalid', sentinel, 'LOGIN'));
      expect(on.result).toBe(false);
      expect(on.lines.some((l) => l.includes('[DEV_OTP_ONLY]') && l.includes(sentinel))).toBe(true);
      expect(on.lines.some((l) => l.includes('dev-on@synth.invalid'))).toBe(false);
    } finally {
      restoreEnv(saved);
    }
  });

  test.each(['test', 'staging', 'production', undefined])(
    'never logs raw OTP when NODE_ENV=%p even with ALLOW_DEV_OTP_LOG=true and SHOW_DEV_OTP=true',
    async (envVal) => {
      const saved = snapshotEnv(ENV_KEYS);
      const sentinel = '852963';
      try {
        if (envVal === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = envVal;
        process.env.ALLOW_DEV_OTP_LOG = 'true';
        process.env.SHOW_DEV_OTP = 'true';
        process.env.OTP_SERVER_SECRET = crypto.randomBytes(32).toString('hex');
        delete process.env.SMTP_USER;
        delete process.env.SMTP_PASS;

        const out = await captureConsoleOutput(() => otpService.sendOTP('strict@synth.invalid', sentinel, 'LOGIN'));
        expect(out.lines.some((l) => l.includes(sentinel))).toBe(false);
        expect(out.lines.some((l) => l.includes('strict@synth.invalid'))).toBe(false);

        if (envVal !== 'test') {
          const chOut = await captureConsoleOutput(() =>
            otpService.createChallenge({ identifier: 'strict2@synth.invalid', purpose: 'LOGIN' })
          );
          expect(chOut.result.devOtp).toBeUndefined();
        }
      } finally {
        restoreEnv(saved);
      }
    }
  );

  test('SMTP failure does not leak OTP or recipient address and classifies error safely', async () => {
    const saved = snapshotEnv(ENV_KEYS);
    const sentinel = '963741';
    try {
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_DEV_OTP_LOG = 'true';
      process.env.SMTP_USER = 'synthetic-sender@example.invalid';
      process.env.SMTP_PASS = 'synthetic-password-never-used';
      process.env.SMTP_HOST = '127.0.0.1';
      process.env.SMTP_PORT = '1';

      const out = await captureConsoleOutput(() => otpService.sendOTP('victim@synth.invalid', sentinel, 'PASSWORD_RESET'));
      expect(out.result).toBe(false);
      expect(out.lines.some((l) => l.includes(sentinel))).toBe(false);
      expect(out.lines.some((l) => l.includes('victim@synth.invalid'))).toBe(false);
      expect(out.lines.some((l) => l.includes('[OTP_DELIVERY]') && l.includes('FAILED'))).toBe(true);
      expect(otpService.classifySmtpError({ code: 'EAUTH', message: 'bad pass' })).toBe('SMTP_EAUTH');
      expect(otpService.classifySmtpError({ message: 'request timeout' })).toBe('SMTP_TIMEOUT');
    } finally {
      restoreEnv(saved);
    }
  });

  test('getOtpSecret rejects missing/default secret in staging and production; verifyOTP still works', async () => {
    const saved = snapshotEnv(ENV_KEYS);
    try {
      for (const envVal of ['staging', 'production']) {
        process.env.NODE_ENV = envVal;
        delete process.env.OTP_SERVER_SECRET;
        expect(() => otpService.hashOTP('123456', 'c1')).toThrow();
      }
      process.env.NODE_ENV = 'test';
      process.env.OTP_SERVER_SECRET = crypto.randomBytes(32).toString('hex');
      const ch = await otpService.createChallenge({ identifier: 'ok@synth.invalid', purpose: 'LOGIN' });
      const ok = await otpService.verifyOTP(ch.challengeId, ch.devOtp, 'LOGIN');
      expect(ok.success).toBe(true);
    } finally {
      restoreEnv(saved);
    }
  });

  test('forgot-password in production/staging never leaks OTP in response or logs', async () => {
    const saved = snapshotEnv(ENV_KEYS);
    await User.create({
      email: 'reset.p112a@synth.invalid',
      username: 'reset.p112a@synth.invalid',
      name: 'Dr. Reset',
      password: 'StrongPassword123!',
      role: 'doctor',
      hospitalName: 'Synth Hospital',
      isEmailVerified: true
    });
    try {
      process.env.NODE_ENV = 'staging';
      process.env.ALLOW_DEV_OTP_LOG = 'true';
      process.env.OTP_SERVER_SECRET = crypto.randomBytes(32).toString('hex');
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;

      const out = await captureConsoleOutput(() =>
        request(app).post('/api/auth/forgot-password').send({ email: 'reset.p112a@synth.invalid' })
      );
      expect(out.result.status).toBe(200);
      expect(out.result.body.challengeId).toBeUndefined();
      expect(out.result.body.devOtp).toBeUndefined();
      expect(out.lines.some((l) => /\b\d{6}\b/.test(l))).toBe(false);
    } finally {
      restoreEnv(saved);
    }
  });
});

describe('P11.1-SEC-02 — SMS Provider Capability Accuracy', () => {
  const ENV_KEYS = ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER'];

  test('reports SMS_NOT_CONFIGURED when unset and SMS_PROVIDER_UNAVAILABLE when TWILIO_* set without SDK', async () => {
    const unconf = getSmsProviderStatus({});
    expect(unconf.gatewayMode).toBe(SMS_DELIVERY_STATUS.NOT_CONFIGURED);
    expect(unconf.deliverySupported).toBe(false);
    expect(unconf.providerConfigured).toBe(false);

    const twilioEnv = getSmsProviderStatus({ TWILIO_ACCOUNT_SID: 'AC_SYNTHETIC_PLACEHOLDER' });
    expect(twilioEnv.gatewayMode).toBe(SMS_DELIVERY_STATUS.PROVIDER_UNAVAILABLE);
    expect(twilioEnv.gatewayMode).not.toBe('CARRIER_GATEWAY');
    expect(twilioEnv.sdkInstalled).toBe(false);
    expect(twilioEnv.deliverySupported).toBe(false);

    const badDest = await submitSms({ recipientPhone: '', messageBody: 'test' }, {});
    expect(badDest.delivered).toBe(false);
    expect(badDest.accepted).toBe(false);
    expect(badDest.reason).toBe('MISSING_DESTINATION_NUMBER');

    const unimpl = await submitSms({ recipientPhone: '+910000000000', messageBody: 'synthetic notice' }, { TWILIO_ACCOUNT_SID: 'AC_SYNTH' });
    expect(unimpl.delivered).toBe(false);
    expect(unimpl.submittedToCarrier).toBe(false);
    expect(unimpl.deliveryStatus).toBe('SMS_PROVIDER_UNAVAILABLE');
  });

  test('POST /api/transfers/:id/emergency-sms never reports CARRIER_GATEWAY or DELIVERED and deduplicates in-app notices', async () => {
    const saved = snapshotEnv(ENV_KEYS);
    try {
      const doc = await registerDoctor('sms.doc@synth.invalid', 'Synth General');
      const trRes = await request(app).post('/api/transfers').set('Authorization', `Bearer ${doc.token}`).send({
        pid: 'PAT-SMS-01', nam: 'Synth SMS Patient', age: 40, bg: 'O+',
        fh: 'Synth General', th: 'Synth Specialty', rt: 'Transfer test', priority: 'Emergency', pd: 'Synthetic test case'
      });
      const transferId = trRes.body.transfer._id;

      delete process.env.TWILIO_ACCOUNT_SID;
      const res1 = await request(app)
        .post(`/api/transfers/${transferId}/emergency-sms`)
        .set('Authorization', `Bearer ${doc.token}`)
        .send({ target: 'ambulance', customPhone: '+910000000108', customMessage: 'Synthetic alert 1' });
      expect(res1.status).toBe(200);
      expect(res1.body.gatewayMode).toBe('SMS_NOT_CONFIGURED');
      expect(res1.body.deliveryStatus).toBe('SMS_NOT_CONFIGURED');
      expect(res1.body.smsDelivered).toBe(false);
      expect(res1.body.smsSubmittedToCarrier).toBe(false);
      expect(res1.body.inAppNotificationCreated).toBe(true);
      expect(res1.body.smsUri).toContain('sms:%2B910000000108');

      // Retry same payload -> idempotent in-app notification
      const resRetry = await request(app)
        .post(`/api/transfers/${transferId}/emergency-sms`)
        .set('Authorization', `Bearer ${doc.token}`)
        .send({ target: 'ambulance', customPhone: '+910000000108', customMessage: 'Synthetic alert 1' });
      expect(resRetry.status).toBe(200);
      const notifs = await Notification.find({ recipientUserId: doc.user.id || doc.user._id, notificationType: 'EMERGENCY_SMS_PREPARED' });
      expect(notifs.length).toBe(1);

      // With TWILIO_ACCOUNT_SID set (no SDK installed) -> SMS_PROVIDER_UNAVAILABLE, NEVER CARRIER_GATEWAY
      process.env.TWILIO_ACCOUNT_SID = 'AC_SYNTHETIC_NO_SDK';
      const res2 = await request(app)
        .post(`/api/transfers/${transferId}/emergency-sms`)
        .set('Authorization', `Bearer ${doc.token}`)
        .send({ target: 'ambulance', customPhone: '+910000000108', customMessage: 'Synthetic alert 2' });
      expect(res2.status).toBe(200);
      expect(res2.body.gatewayMode).toBe('SMS_PROVIDER_UNAVAILABLE');
      expect(res2.body.gatewayMode).not.toBe('CARRIER_GATEWAY');
      expect(res2.body.smsDelivered).toBe(false);

      // Audit log privacy check: no raw phone or message body
      const audits = await AuditLog.find({ action: 'EMERGENCY_SMS_PREPARED' }).lean();
      expect(audits.length).toBeGreaterThanOrEqual(2);
      expect(JSON.stringify(audits)).not.toContain('+910000000108');
      expect(JSON.stringify(audits)).not.toContain('Synthetic alert 2');
    } finally {
      restoreEnv(saved);
    }
  });
});

describe('P11.1-SEC-03 — Distributed Scheduler Lease Renewal, Fencing & Cooldown', () => {
  test('enforces atomic acquisition, ownership-checked renewal, fencing token monotonicity, cooldown, and crash failover', async () => {
    const t0 = new Date('2026-12-30T12:00:00Z');
    const [a, b] = await Promise.all([
      acquireLease('test_lease', { ownerId: 'inst-A', ttlMs: 15000, now: t0 }),
      acquireLease('test_lease', { ownerId: 'inst-B', ttlMs: 15000, now: t0 })
    ]);
    const winner = a.acquired ? a : b;
    const loserId = winner.ownerId === 'inst-A' ? 'inst-B' : 'inst-A';
    expect([a.acquired, b.acquired].filter(Boolean).length).toBe(1);
    expect(winner.fencingToken).toBe(1);

    // Foreign renewal & stale token renewal rejected
    expect((await renewLease('test_lease', { ownerId: loserId, ttlMs: 15000, now: new Date(t0.getTime() + 2000) })).renewed).toBe(false);
    expect((await renewLease('test_lease', { ownerId: winner.ownerId, fencingToken: 99, ttlMs: 15000, now: new Date(t0.getTime() + 2000) })).renewed).toBe(false);

    // Valid renewal extends leaseUntil without duplicating lease docs
    const renewed = await renewLease('test_lease', { ownerId: winner.ownerId, fencingToken: winner.fencingToken, ttlMs: 15000, now: new Date(t0.getTime() + 10000) });
    expect(renewed.renewed).toBe(true);
    expect(renewed.leaseUntil.getTime()).toBe(t0.getTime() + 25000);
    expect(await SchedulerLease.countDocuments({ leaseName: 'test_lease' })).toBe(1);

    // Expired renewal rejected
    expect((await renewLease('test_lease', { ownerId: winner.ownerId, fencingToken: winner.fencingToken, ttlMs: 15000, now: new Date(t0.getTime() + 26000) })).renewed).toBe(false);

    // Foreign & stale release rejected
    expect((await releaseLease('test_lease', { ownerId: loserId, status: 'ERROR', now: new Date(t0.getTime() + 12000) })).released).toBe(false);
    expect((await releaseLease('test_lease', { ownerId: winner.ownerId, fencingToken: 99, status: 'ERROR', now: new Date(t0.getTime() + 12000) })).released).toBe(false);

    // Clean release with cooldown blocks offset reacquisition until cooldown elapses
    const rel = await releaseLease('test_lease', {
      ownerId: winner.ownerId,
      fencingToken: winner.fencingToken,
      status: 'SUCCESS',
      cooldownMs: 20000,
      now: new Date(t0.getTime() + 12000)
    });
    expect(rel.released).toBe(true);
    expect((await acquireLease('test_lease', { ownerId: loserId, ttlMs: 15000, now: new Date(t0.getTime() + 13000) })).acquired).toBe(false);
    expect((await acquireLease('test_lease', { ownerId: winner.ownerId, ttlMs: 15000, now: new Date(t0.getTime() + 20000) })).acquired).toBe(false);

    // After cooldown expires, loser acquires with incremented fencingToken
    const next = await acquireLease('test_lease', { ownerId: loserId, ttlMs: 15000, now: new Date(t0.getTime() + 33000) });
    expect(next.acquired).toBe(true);
    expect(next.fencingToken).toBe(2);

    // Crash failover (no release) succeeds after leaseUntil expires
    const crashTakeover = await acquireLease('test_lease', { ownerId: winner.ownerId, ttlMs: 15000, now: new Date(t0.getTime() + 49000) });
    expect(crashTakeover.acquired).toBe(true);
    expect(crashTakeover.fencingToken).toBe(3);

    const status = await getLeaseStatus('test_lease');
    expect(status.fencingToken).toBe(3);
    expect(status.runCount).toBe(3);
  });

  test('createLeaseRenewer detects lease loss and calls onLeaseLost', async () => {
    const acq = await acquireLease('renew_loss_test', { ownerId: 'owner-1', ttlMs: 3000 });
    expect(acq.acquired).toBe(true);

    // Simulate another owner taking over immediately in DB (e.g. after network partition)
    await SchedulerLease.updateOne(
      { leaseName: 'renew_loss_test' },
      { $set: { ownerId: 'owner-2', fencingToken: acq.fencingToken + 1, leaseUntil: new Date(Date.now() + 30000) } }
    );

    const lostReason = await new Promise((resolve) => {
      const renewer = createLeaseRenewer('renew_loss_test', {
        ownerId: 'owner-1',
        fencingToken: acq.fencingToken,
        ttlMs: 3000,
        renewIntervalMs: 1000,
        onLeaseLost: (reason) => {
          expect(renewer.isLost()).toBe(true);
          resolve(reason);
        }
      });
    });
    expect(lostReason).toBe('LEASE_EXPIRED_OR_NOT_OWNED');
  });

  test('followUp and monitoring cycles support immediate abort when lease is lost', async () => {
    const flpStats = await processFollowUpRemindersAndStatuses(null, { shouldAbort: () => true });
    expect(flpStats).toBeDefined();
    const monStats = await runMonitoringScan(null, { shouldAbort: () => true });
    expect(monStats).toBeDefined();
  });
});
