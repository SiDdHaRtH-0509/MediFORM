const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const FollowUp = require('../models/FollowUp');
const Referral = require('../models/Referral');
const MonitoringAlert = require('../models/MonitoringAlert');
const SchedulerLease = require('../models/SchedulerLease');
const User = require('../models/User');
const cryptoService = require('../services/cryptoService');
const {
  isStrictEnvironment,
  validateMongoDbUri,
  validateProductionEnvironment,
  assertProductionEnvironment
} = require('../config/envValidation');
const { acquireLease, assertLeaseHeld } = require('../services/schedulerLeaseService');
const { processFollowUpRemindersAndStatuses } = require('../services/followUpSchedulerService');
const { runMonitoringScan } = require('../services/referralMonitoringService');
const { assertSafeStagingEnv, seedStagingHospitals, SYNTHETIC_HOSPITALS } = require('../scripts/seedStagingHospitals');

let mongoServer;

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
    FollowUp.deleteMany({}),
    Referral.deleteMany({}),
    MonitoringAlert.deleteMany({})
  ]);
});

describe('Phase 11.2B — Staging Fail-Closed Environment & Security Guards', () => {
  test('treats staging as strict environment alongside production and rejects missing/default secrets & wildcard CORS', () => {
    expect(isStrictEnvironment({ NODE_ENV: 'staging' })).toBe(true);
    expect(isStrictEnvironment({ NODE_ENV: 'production' })).toBe(true);
    expect(isStrictEnvironment({ NODE_ENV: 'development' })).toBe(false);

    const invalidStaging = validateProductionEnvironment({
      NODE_ENV: 'staging',
      JWT_SECRET: 'mediform_super_secret_jwt_key_2026',
      ENCRYPTION_KEY: '',
      OTP_SERVER_SECRET: 'short',
      CORS_ORIGIN: '*'
    });
    expect(invalidStaging.valid).toBe(false);
    expect(invalidStaging.errors.length).toBeGreaterThanOrEqual(4);
    expect(() => assertProductionEnvironment({ NODE_ENV: 'staging' })).toThrow(/Staging environment validation failed/);

    const validStaging = validateProductionEnvironment({
      NODE_ENV: 'staging',
      MONGODB_URI: 'mongodb+srv://synthuser:synthpass@cluster0.example.mongodb.net/mediform_staging',
      JWT_SECRET: crypto.randomBytes(32).toString('hex'),
      ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
      OTP_SERVER_SECRET: crypto.randomBytes(32).toString('hex'),
      CORS_ORIGIN: 'https://mediform-staging.vercel.app'
    });
    expect(validStaging.valid).toBe(true);

    const stagingPointingToProdDb = validateProductionEnvironment({
      NODE_ENV: 'staging',
      MONGODB_URI: 'mongodb+srv://synthuser:synthpass@cluster0.example.mongodb.net/mediform_prod',
      JWT_SECRET: crypto.randomBytes(32).toString('hex'),
      ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
      OTP_SERVER_SECRET: crypto.randomBytes(32).toString('hex'),
      CORS_ORIGIN: 'https://mediform-staging.vercel.app'
    });
    expect(stagingPointingToProdDb.valid).toBe(false);
    expect(stagingPointingToProdDb.errors.join(' ')).toMatch(/must not target a production database/i);

    const stagingMixedProdDb = validateProductionEnvironment({
      NODE_ENV: 'staging',
      MONGODB_URI: 'mongodb+srv://synthuser:synthpass@cluster0.example.mongodb.net/mediform_staging_prod',
      JWT_SECRET: crypto.randomBytes(32).toString('hex'),
      ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
      OTP_SERVER_SECRET: crypto.randomBytes(32).toString('hex'),
      CORS_ORIGIN: 'https://mediform-staging.vercel.app'
    });
    expect(stagingMixedProdDb.valid).toBe(false);
    expect(stagingMixedProdDb.errors.join(' ')).toMatch(/must not target a production database/i);
  });

  test('validateMongoDbUri rejects missing, placeholder, bad-scheme, and loopback URIs without leaking values', () => {
    const secretUri = 'mongodb://synthuser:SUPER_SECRET_PASS_99@localhost:27017/mediform';
    expect(validateMongoDbUri('').valid).toBe(false);
    expect(validateMongoDbUri('https://not-mongo.example.org').valid).toBe(false);
    expect(validateMongoDbUri('mongodb+srv://<db_username>:<password>@cluster.mongodb.net/db').valid).toBe(false);
    const localCheck = validateMongoDbUri(secretUri);
    expect(localCheck.valid).toBe(false);
    expect(localCheck.reason).not.toContain('SUPER_SECRET_PASS_99');
    expect(validateMongoDbUri('mongodb://127.0.0.1:27017/mediform').valid).toBe(false);
    expect(validateMongoDbUri('mongodb://[::1]:27017/mediform').valid).toBe(false);
    expect(validateMongoDbUri('mongodb://0.0.0.0:27017/mediform').valid).toBe(false);
    expect(validateMongoDbUri('mongodb://[::]:27017/mediform').valid).toBe(false);
    expect(validateMongoDbUri('mongodb+srv://u:p@staging-cluster.example.mongodb.net/mediform_staging').valid).toBe(true);

    const indexSrc = fs.readFileSync(path.resolve(__dirname, '../index.js'), 'utf8');
    expect(indexSrc).not.toMatch(/^const \{ MongoMemoryServer \} = require\('mongodb-memory-server'\);/m);
    expect(indexSrc).not.toContain('ALLOW_MEMORY_FALLBACK');
    expect(indexSrc).toContain('tls: true');
    expect(indexSrc).toContain('sanitizeConnectionError');
  });

  test('cryptoService refuses missing encryption key when NODE_ENV=staging', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevKey = process.env.ENCRYPTION_KEY;
    const prevAes = process.env.AES_SECRET_KEY;
    process.env.NODE_ENV = 'staging';
    delete process.env.ENCRYPTION_KEY;
    delete process.env.AES_SECRET_KEY;
    try {
      expect(() => cryptoService.encryptPayload({ synthetic: true })).toThrow();
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevKey !== undefined) process.env.ENCRYPTION_KEY = prevKey;
      if (prevAes !== undefined) process.env.AES_SECRET_KEY = prevAes;
    }
  });

  test('staging CORS and HSTS guards exist in app.js and index.js forbids placeholder/memory fallback in staging', () => {
    const appSrc = fs.readFileSync(path.resolve(__dirname, '../app.js'), 'utf8');
    const indexSrc = fs.readFileSync(path.resolve(__dirname, '../index.js'), 'utf8');
    expect(appSrc).toContain('isStrictEnvironment(process.env)');
    expect(appSrc).toContain('Strict-Transport-Security');
    expect(indexSrc).toContain('isStrictEnvironment(process.env)');
    expect(indexSrc).toContain('Placeholder MONGODB_URI is forbidden');
  });

  test('frontend api.js blocks production fallback in staging and App.js renders MEDIFORM STAGING banner strictly in staging', () => {
    const apiSrc = fs.readFileSync(path.resolve(__dirname, '../../frontend/src/services/api.js'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(__dirname, '../../frontend/App.js'), 'utf8');
    expect(apiSrc).toContain("process.env.EXPO_PUBLIC_APP_ENV !== 'staging'");
    expect(apiSrc).toContain('!process.env.EXPO_PUBLIC_API_URL');
    expect(appSrc).toContain("const IS_STAGING_ENV = process.env.EXPO_PUBLIC_APP_ENV === 'staging'");
    expect(appSrc).toContain('MEDIFORM STAGING');
  });
});

describe('Phase 11.2B — Liveness, Readiness & Sanitized Health Endpoints', () => {
  test('/health returns 200 ALIVE, /ready returns 200 when DB connected, and /api/health hides secrets/PHI', async () => {
    const liveness = await request(app).get('/health');
    expect(liveness.status).toBe(200);
    expect(liveness.body.status).toBe('ALIVE');
    expect(liveness.body.database).toBeUndefined();

    const readiness = await request(app).get('/ready');
    expect(readiness.status).toBe(200);
    expect(readiness.body.ready).toBe(true);
    expect(readiness.body.configValid).toBe(true);
    expect(readiness.body.databaseReady).toBe(true);
    expect(readiness.body.databaseOperationOk).toBe(true);
    expect(readiness.body.integrations.smsProvider.deliverySupported).toBe(false);
    expect(['SMS_NOT_CONFIGURED', 'SMS_PROVIDER_UNAVAILABLE']).toContain(readiness.body.integrations.smsProvider.status);

    // /ready fails closed with 503 DEGRADED_CONFIG when NODE_ENV=staging lacks required secrets
    const prevEnv = process.env.NODE_ENV;
    const prevMongo = process.env.MONGODB_URI;
    process.env.NODE_ENV = 'staging';
    delete process.env.MONGODB_URI;
    try {
      const badCfg = await request(app).get('/ready');
      expect(badCfg.status).toBe(503);
      expect(badCfg.body.ready).toBe(false);
      expect(badCfg.body.configValid).toBe(false);
      expect(badCfg.body.configErrorCount).toBeGreaterThan(0);
      expect(badCfg.body.status).toBe('DEGRADED_CONFIG');
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevMongo !== undefined) process.env.MONGODB_URI = prevMongo;
    }

    // /ready fails closed with 503 DEGRADED_DB when DB ping fails despite readyState=1
    const origAdmin = mongoose.connection.db.admin.bind(mongoose.connection.db);
    mongoose.connection.db.admin = () => ({ ping: () => Promise.reject(new Error('Simulated ping failure')) });
    try {
      const failedPing = await request(app).get('/ready');
      expect(failedPing.status).toBe(503);
      expect(failedPing.body.ready).toBe(false);
      expect(failedPing.body.databaseOperationOk).toBe(false);
      expect(failedPing.body.databaseReady).toBe(false);
      expect(failedPing.body.status).toBe('DEGRADED_DB');
      expect(JSON.stringify(failedPing.body)).not.toContain('Simulated ping failure');
    } finally {
      mongoose.connection.db.admin = origAdmin;
    }

    const apiHealth = await request(app).get('/api/health');
    expect(apiHealth.status).toBe(200);
    expect(apiHealth.body.integrations.emailProvider).toBeDefined();
    const raw = JSON.stringify(apiHealth.body);
    expect(raw).not.toMatch(/SMTP_PASS|JWT_SECRET|OTP_SERVER_SECRET|mongodb\+srv/i);
  });
});

describe('Phase 11.2B — Stale Scheduler Owner Mutation Boundary Fencing', () => {
  test('assertLeaseHeld detects stolen/expired leases and blocks follow-up and monitoring mutations', async () => {
    const acq = await acquireLease('fence_boundary_test', { ownerId: 'stale-A', ttlMs: 15000 });
    expect(acq.acquired).toBe(true);
    expect((await assertLeaseHeld('fence_boundary_test', { ownerId: 'stale-A', fencingToken: acq.fencingToken })).held).toBe(true);

    // Simulate Owner B taking over with a newer fencing token
    await SchedulerLease.updateOne(
      { leaseName: 'fence_boundary_test' },
      { $set: { ownerId: 'fresh-B', fencingToken: acq.fencingToken + 1, leaseUntil: new Date(Date.now() + 30000) } }
    );
    expect((await assertLeaseHeld('fence_boundary_test', { ownerId: 'stale-A', fencingToken: acq.fencingToken })).held).toBe(false);

    // Create a due follow-up and ensure stale owner aborts BEFORE mutating it
    const pastDue = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const flp = await FollowUp.create({
      followUpId: 'FLP-STALE-01',
      referralId: 'REF-STALE-01',
      referralRef: new mongoose.Types.ObjectId(),
      patientId: 'PAT-STALE-01',
      responsibleDoctorId: new mongoose.Types.ObjectId(),
      responsibleDoctorUsername: 'dr.stale@synth.invalid',
      dueDate: pastDue,
      status: 'SCHEDULED'
    });

    const flpStats = await processFollowUpRemindersAndStatuses(null, {
      assertOwnership: () => assertLeaseHeld('fence_boundary_test', { ownerId: 'stale-A', fencingToken: acq.fencingToken })
    });
    expect(flpStats.abortedForLeaseLoss).toBe(true);
    const untouchedFlp = await FollowUp.findById(flp._id);
    expect(untouchedFlp.status).toBe('SCHEDULED');

    // Create a stale open MonitoringAlert and ensure stale owner aborts BEFORE auto-resolving it
    const alert = await MonitoringAlert.create({
      alertId: 'ALT-STALE-01',
      referralRef: new mongoose.Types.ObjectId(),
      referralId: 'REF-STALE-MISSING',
      patientId: 'PAT-STALE-01',
      riskClassification: 'HIGH',
      riskCategory: 'ASSIGNMENT_DELAY',
      relevantLifecycleStatus: 'PENDING',
      plainLanguageExplanation: 'Synthetic test alert',
      recommendedAction: 'Assign clinician',
      responsibleDoctorId: new mongoose.Types.ObjectId(),
      referringDoctorId: new mongoose.Types.ObjectId(),
      resolutionStatus: 'ACTIVE'
    });

    const monStats = await runMonitoringScan(null, {
      assertOwnership: () => assertLeaseHeld('fence_boundary_test', { ownerId: 'stale-A', fencingToken: acq.fencingToken })
    });
    expect(monStats.abortedForLeaseLoss).toBe(true);
    const untouchedAlert = await MonitoringAlert.findById(alert._id);
    expect(untouchedAlert.resolutionStatus).toBe('ACTIVE');
  });
});

describe('Phase 11.2B — Synthetic Staging Seeder Safety', () => {
  test('refuses production or non-staging URIs and seeds 3 synthetic hospitals idempotently', async () => {
    expect(() => assertSafeStagingEnv({ NODE_ENV: 'production', MONGODB_URI: 'mongodb://localhost/mediform_staging' })).toThrow(/REFUSED/);
    expect(() => assertSafeStagingEnv({ NODE_ENV: 'staging', MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/mediform_prod' })).toThrow(/REFUSED/);
    expect(assertSafeStagingEnv({ NODE_ENV: 'staging', MONGODB_URI: 'mongodb+srv://u:p@cluster.mongodb.net/mediform_staging' })).toBe(true);

    const s1 = await seedStagingHospitals('StrongSynthStagingPass123!');
    const s2 = await seedStagingHospitals('StrongSynthStagingPass123!');
    expect(s1.hospitals).toEqual(SYNTHETIC_HOSPITALS);
    expect(s2.usersEnsured).toBe(5);
    expect(await User.countDocuments({ email: /staging\.invalid$/ })).toBe(5);
  });
});
