const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const Subscription = require('../models/Subscription');
const Screening = require('../models/Screening');
const Referral = require('../models/Referral');
const SchedulerLease = require('../models/SchedulerLease');
const {
  acquireLease,
  renewLease,
  releaseLease,
  assertLeaseHeld
} = require('../services/schedulerLeaseService');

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
    User.deleteMany({}),
    Subscription.deleteMany({}),
    Screening.deleteMany({}),
    Referral.deleteMany({}),
    SchedulerLease.deleteMany({})
  ]);
});

describe('Phase 11.3.1E.2 — Mongoose 8 -> 9 Compatibility Suite', () => {
  test('User pre(save) async hook hashes password, auto-sets username, skips rehash when unmodified, and propagates duplicate error without next()', async () => {
    const user = await User.create({
      email: 'm9.compat@synth.invalid',
      name: 'Dr. M9',
      password: 'InitialStrongPassword123!',
      role: 'doctor',
      hospitalName: 'Compat Hospital'
    });
    expect(user.username).toBe('m9.compat@synth.invalid');
    expect(user.password).not.toBe('InitialStrongPassword123!');
    expect(await user.comparePassword('InitialStrongPassword123!')).toBe(true);

    const originalHash = user.password;
    user.department = 'Cardiology';
    await user.save();
    expect(user.password).toBe(originalHash);

    user.password = 'RotatedStrongPassword456!';
    await user.save();
    expect(user.password).not.toBe(originalHash);
    expect(await user.comparePassword('RotatedStrongPassword456!')).toBe(true);

    await expect(
      User.create({
        email: 'm9.compat@synth.invalid',
        password: 'AnotherPassword123!',
        role: 'doctor',
        hospitalName: 'Compat Hospital'
      })
    ).rejects.toThrow();
  });

  test('ObjectId validation accepts valid 24-hex strings, rejects malformed strings, and enforces Mongoose 9 numeric rejection when major >= 9', () => {
    const validId = new mongoose.Types.ObjectId().toString();
    expect(mongoose.Types.ObjectId.isValid(validId)).toBe(true);
    expect(mongoose.Types.ObjectId.isValid('not-an-object-id')).toBe(false);
    expect(mongoose.Types.ObjectId.isValid(null)).toBe(false);

    const major = parseInt(mongoose.version, 10);
    if (major >= 9) {
      expect(mongoose.Types.ObjectId.isValid(123456789012)).toBe(false);
    }
  });

  test('SchedulerLease atomic acquire/renew/release/assertLeaseHeld works with returnDocument: after and monotonic fencingToken', async () => {
    const t0 = new Date('2026-12-30T18:00:00Z');
    const acq = await acquireLease('m9_lease_test', { ownerId: 'm9-A', ttlMs: 15000, now: t0 });
    expect(acq.acquired).toBe(true);
    expect(acq.fencingToken).toBe(1);
    expect(acq.lease.ownerId).toBe('m9-A');

    expect((await assertLeaseHeld('m9_lease_test', { ownerId: 'm9-A', fencingToken: 1, now: new Date(t0.getTime() + 1000) })).held).toBe(true);
    const ren = await renewLease('m9_lease_test', { ownerId: 'm9-A', fencingToken: 1, ttlMs: 15000, now: new Date(t0.getTime() + 5000) });
    expect(ren.renewed).toBe(true);
    expect(ren.leaseUntil.getTime()).toBe(t0.getTime() + 20000);

    const rel = await releaseLease('m9_lease_test', { ownerId: 'm9-A', fencingToken: 1, status: 'SUCCESS', cooldownMs: 5000, now: new Date(t0.getTime() + 6000) });
    expect(rel.released).toBe(true);
    expect(rel.lease.lastRunStatus).toBe('SUCCESS');
    expect(rel.nextEligibleAt.getTime()).toBe(t0.getTime() + 11000);

    const next = await acquireLease('m9_lease_test', { ownerId: 'm9-B', ttlMs: 15000, now: new Date(t0.getTime() + 12000) });
    expect(next.acquired).toBe(true);
    expect(next.fencingToken).toBe(2);
  });

  test('Subscription.findOneAndUpdate returns updated document with returnDocument: after', async () => {
    const uid = new mongoose.Types.ObjectId();
    const doc = await Subscription.findOneAndUpdate(
      { ownerType: 'doctor', userId: uid },
      { $set: { ownerType: 'doctor', userId: uid, planCode: 'DOCTOR_PRO', status: 'ACTIVE' } },
      { upsert: true, returnDocument: 'after' }
    );
    expect(doc).toBeTruthy();
    expect(doc.planCode).toBe('DOCTOR_PRO');
    expect(doc.status).toBe('ACTIVE');
  });

  test('Screening -> Referral populate() and toObject() work cleanly', async () => {
    const doc = await User.create({
      email: 'pop.doc@synth.invalid',
      name: 'Dr. Pop',
      password: 'StrongPassword123!',
      role: 'doctor',
      hospitalName: 'Pop Hospital'
    });
    const scr = await Screening.create({
      screeningId: 'SCR-M9-001',
      pid: 'PAT-M9-001',
      patientName: 'Synth M9',
      age: 45,
      recordedByUserId: doc._id,
      recordedByUsername: doc.username,
      hospital: 'Pop Hospital'
    });
    const ref = await Referral.create({
      referralId: 'REF-M9-001',
      patientId: 'PAT-M9-001',
      patientName: 'Synth M9',
      sourceScreeningId: scr.screeningId,
      sourceScreeningRef: scr._id,
      referringDoctorId: doc._id,
      referringDoctorUsername: doc.username,
      referringHospital: 'Pop Hospital',
      clinicalReason: 'M9 populate check',
      priority: 'Routine'
    });
    const loaded = await Referral.findById(ref._id).populate('sourceScreeningRef');
    expect(loaded.sourceScreeningRef.screeningId).toBe('SCR-M9-001');
    expect(loaded.toObject().referralId).toBe('REF-M9-001');
  });
});
