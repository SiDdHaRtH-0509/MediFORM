const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const User = require('../models/User');
const cdsService = require('../services/cdsService');
const cryptoService = require('../services/cryptoService');
const otpService = require('../services/otpService');
const {
  validateProductionEnvironment,
  assertProductionEnvironment,
  parseAndValidateCorsOrigins
} = require('../config/envValidation');
const {
  getFollowUpSchedulerHealth,
  startFollowUpScheduler,
  stopFollowUpScheduler
} = require('../services/followUpSchedulerService');
const {
  getMonitoringSchedulerHealth,
  startMonitoringScheduler,
  stopMonitoringScheduler,
  runMonitoringScan
} = require('../services/referralMonitoringService');

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  stopFollowUpScheduler();
  stopMonitoringScheduler();
  await mongoose.connection.close();
  await mongoServer.stop();
});

describe('Phase 10 — Fail-Closed Production Configuration', () => {
  const validProdEnv = () => ({
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb+srv://synthuser:synthpass@cluster0.example.mongodb.net/mediform_prod',
    JWT_SECRET: crypto.randomBytes(32).toString('hex'),
    ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    OTP_SERVER_SECRET: crypto.randomBytes(32).toString('hex'),
    CORS_ORIGIN: 'https://mediform.example.org,https://app.mediform.example.org'
  });

  test('accepts strong unique production secrets and valid origins', () => {
    const res = validateProductionEnvironment(validProdEnv());
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  test('rejects missing, empty, default, weak secrets and wildcard CORS without leaking secret values', () => {
    const badSecret = 'weak_secret_value_abc123';
    const res = validateProductionEnvironment({
      NODE_ENV: 'production',
      JWT_SECRET: 'mediform_super_secret_jwt_key_2026',
      ENCRYPTION_KEY: badSecret,
      OTP_SERVER_SECRET: '',
      CORS_ORIGIN: '*'
    });
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(4);
    const combined = res.errors.join(' ');
    expect(combined).not.toContain(badSecret);
    expect(combined).not.toContain('mediform_super_secret_jwt_key_2026');
    expect(() => assertProductionEnvironment({ NODE_ENV: 'production' })).toThrow(/Production environment validation failed/);
  });

  test('rejects malformed hex encryption key and non-http(s) CORS origin', () => {
    const env = validProdEnv();
    env.ENCRYPTION_KEY = 'abcdef0123456789abcdef0123456789abcd'; // 36 hex chars (!= 64)
    env.CORS_ORIGIN = 'ftp://invalid.example.org';
    const res = validateProductionEnvironment(env);
    expect(res.valid).toBe(false);
    expect(parseAndValidateCorsOrigins('not-a-url').valid).toBe(false);
  });

  test('cryptoService and otpService refuse default secrets when NODE_ENV=production', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevEnc = process.env.ENCRYPTION_KEY;
    const prevOtp = process.env.OTP_SERVER_SECRET;
    process.env.NODE_ENV = 'production';
    delete process.env.ENCRYPTION_KEY;
    delete process.env.OTP_SERVER_SECRET;
    try {
      expect(() => cryptoService.encryptPayload({ test: 1 })).toThrow();
      expect(() => otpService.hashOTP('123456', 'chal-1')).toThrow();
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevEnc !== undefined) process.env.ENCRYPTION_KEY = prevEnc;
      if (prevOtp !== undefined) process.env.OTP_SERVER_SECRET = prevOtp;
    }
  });
});

describe('Phase 10 — NEWS2 & Drug-Allergy CDS Corrections', () => {
  test('converts Fahrenheit temperature accurately (98.6F -> 37.0C score 0; 103.1F -> 39.5C score 2)', () => {
    const normalF = cdsService.calculateNEWS2({ rr: 16, spo2: 98, bp: '120/80', hr: 72, gcs: 15, temp: 98.6, onOxygen: false });
    expect(normalF.score).toBe(0);
    expect(normalF.riskLevel).toBe('LOW');
    expect(normalF.breakdown.find((b) => b.metric === 'Temp').value).toContain('37°C');

    const feverF = cdsService.calculateNEWS2({ rr: 16, spo2: 98, bp: '120/80', hr: 72, gcs: 15, temp: 103.1, tempUnit: 'F', onOxygen: false });
    expect(feverF.score).toBe(2);
    expect(feverF.breakdown.find((b) => b.metric === 'Temp').value).toContain('39.5°C');
  });

  test('tracks missing and invalid observations instead of silently scoring normal', () => {
    const empty = cdsService.calculateNEWS2({});
    expect(empty.riskLevel).toBe('INCOMPLETE');
    expect(empty.isIncomplete).toBe(true);
    expect(empty.requiresClinicalReview).toBe(true);
    expect(empty.missingParameters.length).toBe(6);
    expect(empty.notDocumentedParameters).toContain('Air/Oxygen');

    const invalid = cdsService.calculateNEWS2({ rr: 16, spo2: 98, bp: '120/80', hr: 72, gcs: 15, temp: 62 });
    expect(invalid.invalidParameters).toContain('Temperature');
    expect(invalid.requiresClinicalReview).toBe(true);
  });

  test('applies RCP Air/O2 (+2) and SpO2 Scale 2 thresholds accurately without guessing', () => {
    const onO2 = cdsService.calculateNEWS2({ rr: 18, spo2: 96, bp: '120/80', hr: 75, gcs: 15, temp: 37.0, onOxygen: true });
    expect(onO2.score).toBe(2);

    const scale2Target = cdsService.calculateNEWS2({ rr: 18, spo2: 90, spo2Scale: 2, onOxygen: true, bp: '120/80', hr: 75, gcs: 15, temp: 37.0 });
    expect(scale2Target.score).toBe(2); // +2 O2, 0 for SpO2 90%

    const scale2HyperOnO2 = cdsService.calculateNEWS2({ rr: 18, spo2: 95, spo2Scale: 2, onOxygen: true, bp: '120/80', hr: 75, gcs: 15, temp: 37.0 });
    expect(scale2HyperOnO2.score).toBe(4); // +2 O2, +2 for SpO2 95% on O2

    const scale2HighOnAir = cdsService.calculateNEWS2({ rr: 18, spo2: 95, spo2Scale: 2, onOxygen: false, bp: '120/80', hr: 75, gcs: 15, temp: 37.0 });
    expect(scale2HighOnAir.score).toBe(0); // 0 on Air, 0 for SpO2 95% on Air

    const scale2NoO2Info = cdsService.calculateNEWS2({ rr: 18, spo2: 95, spo2Scale: 2, bp: '120/80', hr: 75, gcs: 15, temp: 37.0 });
    expect(scale2NoO2Info.invalidParameters.length).toBeGreaterThan(0);
  });

  test('word-boundary allergy matching stops "ace" -> "Paracetamol" while preserving real conflicts', () => {
    expect(cdsService.checkDrugAllergyConflicts(['ace'], [{ name: 'Paracetamol' }])).toHaveLength(0);
    expect(cdsService.checkDrugAllergyConflicts(['Penicillin'], [{ name: 'Amoxicillin 500mg' }])).toHaveLength(1);
    expect(cdsService.checkDrugAllergyConflicts(['Aspirin'], [{ name: 'Aspirin 75mg PO' }])).toHaveLength(1);
  });

  test('frontend clinicalDecisionSupport.js mirrors backend calculations across boundary cases', async () => {
    const feCode = fs.readFileSync(
      path.resolve(__dirname, '../../frontend/src/utils/clinicalDecisionSupport.js'),
      'utf8'
    );
    const cjsCode = feCode
      .replace(/export function /g, 'function ')
      + '\nmodule.exports = { calculateNEWS2, checkDrugAllergyConflicts };';
    const mod = { exports: {} };
    new Function('module', 'exports', cjsCode)(mod, mod.exports);

    const vectors = [
      {},
      { rr: 16, spo2: 98, bp: '120/80', hr: 72, gcs: 15, temp: 98.6, onOxygen: false },
      { rr: 18, spo2: 95, spo2Scale: 2, onOxygen: true, bp: '120/80', hr: 75, gcs: 15, temp: 37.0 },
      { rr: 26, spo2: 97, bp: '125/80', hr: 75, gcs: 15, temp: 37.0, onOxygen: false }
    ];
    for (const v of vectors) {
      const be = cdsService.calculateNEWS2(v);
      const fe = mod.exports.calculateNEWS2(v);
      expect(fe.score).toBe(be.score);
      expect(fe.riskLevel).toBe(be.riskLevel);
      expect(fe.isIncomplete).toBe(be.isIncomplete);
    }
    expect(mod.exports.checkDrugAllergyConflicts(['ace'], [{ name: 'Paracetamol' }])).toHaveLength(0);
  });
});

describe('Phase 10 — Scheduler Heartbeat & Overlap Protection', () => {
  test('reports STOPPED -> HEALTHY -> STALE and exposes metadata on /api/health without PHI', async () => {
    stopFollowUpScheduler();
    stopMonitoringScheduler();
    expect(getFollowUpSchedulerHealth().status).toBe('STOPPED');
    expect(getMonitoringSchedulerHealth().status).toBe('STOPPED');

    startFollowUpScheduler(10000);
    startMonitoringScheduler(10000);
    expect(getFollowUpSchedulerHealth().status).toBe('HEALTHY');
    expect(getMonitoringSchedulerHealth().status).toBe('HEALTHY');
    expect(getFollowUpSchedulerHealth().multiInstanceSafe).toBe(true);
    expect(getMonitoringSchedulerHealth().multiInstanceSafe).toBe(true);

    // Simulate missed execution (now > startedAt + 3 * interval)
    const futureNow = Date.now() + 60000;
    expect(getFollowUpSchedulerHealth(futureNow).status).toBe('STALE');

    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.schedulers.mode).toBe('mongo_atomic_lease');
    expect(healthRes.body.schedulers.distributedLockConfigured).toBe(true);

    stopFollowUpScheduler();
    stopMonitoringScheduler();
  });

  test('monitoring scan skips overlapping concurrent execution', async () => {
    const [a, b] = await Promise.all([runMonitoringScan(), runMonitoringScan()]);
    expect(a.skippedOverlapping || b.skippedOverlapping).toBe(true);
  });
});

describe('Phase 10 — Uniform Forgot-Password Response (Non-Test Env)', () => {
  test('returns identical JSON payload for existing and missing emails outside NODE_ENV=test', async () => {
    await User.deleteMany({ email: 'uniform.doc@synth.org' });
    await User.create({
      email: 'uniform.doc@synth.org',
      username: 'uniform.doc@synth.org',
      name: 'Dr. Uniform',
      password: 'StrongPassword123!',
      role: 'doctor',
      hospitalName: 'Uniform Hospital',
      isEmailVerified: true
    });

    const prevEnv = process.env.NODE_ENV;
    const prevOtp = process.env.OTP_SERVER_SECRET;
    process.env.NODE_ENV = 'production';
    process.env.OTP_SERVER_SECRET = crypto.randomBytes(32).toString('hex');
    try {
      const existing = await request(app).post('/api/auth/forgot-password').send({ email: 'uniform.doc@synth.org' });
      const missing = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@synth.org' });
      expect(existing.status).toBe(200);
      expect(missing.status).toBe(200);
      expect(existing.body).toEqual(missing.body);
      expect(existing.body.challengeId).toBeUndefined();
      expect(existing.body.devOtp).toBeUndefined();
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevOtp !== undefined) process.env.OTP_SERVER_SECRET = prevOtp;
      else delete process.env.OTP_SERVER_SECRET;
    }
  });
});

describe('Phase 10 — Frontend Offline Fallback Safety Guard', () => {
  test('api.js gates mock fallback strictly behind non-production explicit opt-in and throws NETWORK_UNAVAILABLE', () => {
    const apiSrc = fs.readFileSync(path.resolve(__dirname, '../../frontend/src/services/api.js'), 'utf8');
    expect(apiSrc).toContain("process.env.NODE_ENV !== 'production'");
    expect(apiSrc).toContain("process.env.EXPO_PUBLIC_ALLOW_OFFLINE_DEMO === 'true'");
    expect(apiSrc).toContain("networkErr.code = 'NETWORK_UNAVAILABLE'");
    expect(apiSrc).toContain("networkErr.operationState = 'FAILED'");
    expect(apiSrc).toContain('purgeLegacyOfflinePhiFromStorage');
  });
});
