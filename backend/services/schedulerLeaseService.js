const os = require('os');
const crypto = require('crypto');
const SchedulerLease = require('../models/SchedulerLease');

const DEFAULT_INSTANCE_ID = `${os.hostname()}-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;

/**
 * Acquires an atomic MongoDB-backed distributed lease for a scheduler task.
 *
 * Properties:
 * - Atomic conditional upsert prevents two instances from holding the same lease simultaneously.
 * - Monotonic `fencingToken` distinguishes every acquisition (even by the same ownerId).
 * - Respects DB-persisted `nextEligibleAt` cooldown set on clean release so offset-tick
 *   instances do not re-execute inside the same scheduled interval.
 * - Crashed owners (no clean release) leave `nextEligibleAt: null`, enabling automatic
 *   failover once `leaseUntil <= now`.
 */
async function acquireLease(leaseName, { ownerId = DEFAULT_INSTANCE_ID, ttlMs = 55000, now = new Date() } = {}) {
  const safeNow = now instanceof Date ? now : new Date(now);
  const safeTtlMs = Math.max(1000, Number(ttlMs) || 55000);
  const leaseUntil = new Date(safeNow.getTime() + safeTtlMs);

  try {
    const doc = await SchedulerLease.findOneAndUpdate(
      {
        leaseName,
        $or: [
          {
            leaseUntil: { $lte: safeNow },
            $or: [
              { nextEligibleAt: null },
              { nextEligibleAt: { $exists: false } },
              { nextEligibleAt: { $lte: safeNow } }
            ]
          },
          {
            ownerId,
            leaseUntil: { $gt: safeNow }
          }
        ]
      },
      {
        $set: {
          ownerId,
          leaseUntil,
          nextEligibleAt: null,
          heartbeatAt: safeNow,
          lastRunStartedAt: safeNow,
          lastRunStatus: 'RUNNING'
        },
        $setOnInsert: { leaseName },
        $inc: { runCount: 1, fencingToken: 1 }
      },
      { upsert: true, returnDocument: 'after' }
    );

    const acquired = Boolean(doc && doc.ownerId === ownerId);
    return {
      acquired,
      ownerId,
      fencingToken: acquired ? doc.fencingToken : null,
      lease: acquired ? doc : null,
      reason: acquired ? null : 'LEASE_HELD_OR_IN_COOLDOWN'
    };
  } catch (err) {
    // Duplicate key error (E11000) means another instance holds the lease or is inside cooldown
    if (err && err.code === 11000) {
      return {
        acquired: false,
        ownerId,
        fencingToken: null,
        lease: null,
        reason: 'LEASE_HELD_OR_IN_COOLDOWN'
      };
    }
    throw err;
  }
}

/**
 * Atomically renews an active, unexpired lease held by the exact owner (and fencingToken when provided).
 * Rejects expired, missing, or foreign-owned leases and never creates duplicate documents.
 */
async function renewLease(leaseName, {
  ownerId = DEFAULT_INSTANCE_ID,
  fencingToken = undefined,
  ttlMs = 55000,
  now = new Date()
} = {}) {
  const safeNow = now instanceof Date ? now : new Date(now);
  const safeTtlMs = Math.max(1000, Number(ttlMs) || 55000);
  const newLeaseUntil = new Date(safeNow.getTime() + safeTtlMs);

  const filter = {
    leaseName,
    ownerId,
    leaseUntil: { $gt: safeNow }
  };
  if (typeof fencingToken === 'number') {
    filter.fencingToken = fencingToken;
  }

  const doc = await SchedulerLease.findOneAndUpdate(
    filter,
    {
      $set: {
        leaseUntil: newLeaseUntil,
        heartbeatAt: safeNow
      }
    },
    { upsert: false, returnDocument: 'after' }
  );

  if (!doc) {
    return {
      renewed: false,
      ownerId,
      fencingToken: typeof fencingToken === 'number' ? fencingToken : null,
      leaseUntil: null,
      lease: null,
      reason: 'LEASE_EXPIRED_OR_NOT_OWNED'
    };
  }

  return {
    renewed: true,
    ownerId,
    fencingToken: doc.fencingToken,
    leaseUntil: doc.leaseUntil,
    lease: doc,
    reason: null
  };
}

/**
 * Atomically releases a held lease only if the caller matches ownerId (and fencingToken when provided).
 * Optionally records a DB-persisted `nextEligibleAt` cooldown so offset-tick instances cannot
 * immediately re-execute within the same scheduling window.
 */
async function releaseLease(leaseName, {
  ownerId = DEFAULT_INSTANCE_ID,
  fencingToken = undefined,
  status = 'SUCCESS',
  cooldownMs = 0,
  now = new Date()
} = {}) {
  const safeNow = now instanceof Date ? now : new Date(now);
  const safeCooldownMs = Math.max(0, Number(cooldownMs) || 0);
  const nextEligibleAt = safeCooldownMs > 0 ? new Date(safeNow.getTime() + safeCooldownMs) : null;

  const filter = { leaseName, ownerId };
  if (typeof fencingToken === 'number') {
    filter.fencingToken = fencingToken;
  }

  const doc = await SchedulerLease.findOneAndUpdate(
    filter,
    {
      $set: {
        leaseUntil: safeNow,
        nextEligibleAt,
        heartbeatAt: safeNow,
        lastRunFinishedAt: safeNow,
        lastRunStatus: status
      }
    },
    { upsert: false, returnDocument: 'after' }
  );

  return {
    released: Boolean(doc),
    ownerId,
    fencingToken: doc ? doc.fencingToken : (typeof fencingToken === 'number' ? fencingToken : null),
    nextEligibleAt: doc ? doc.nextEligibleAt : null,
    lease: doc || null,
    reason: doc ? null : 'LEASE_NOT_OWNED_OR_STALE_TOKEN'
  };
}

/**
 * Starts a background renewal loop for long-running scheduler cycles.
 * If renewal fails or ownership is lost, marks `isLost() === true`, stops renewing,
 * and invokes `onLeaseLost`.
 */
function createLeaseRenewer(leaseName, {
  ownerId = DEFAULT_INSTANCE_ID,
  fencingToken = undefined,
  ttlMs = 55000,
  renewIntervalMs = undefined,
  onLeaseLost = null
} = {}) {
  const safeTtlMs = Math.max(3000, Number(ttlMs) || 55000);
  const intervalMs = Math.max(1000, Number(renewIntervalMs) || Math.floor(safeTtlMs / 3));

  let lost = false;
  let stopped = false;
  let lastError = null;
  let lastRenewedAt = null;
  let inFlight = false;

  const timer = setInterval(async () => {
    if (stopped || lost || inFlight) return;
    inFlight = true;
    try {
      const result = await renewLease(leaseName, { ownerId, fencingToken, ttlMs: safeTtlMs });
      if (!result.renewed) {
        lost = true;
        lastError = result.reason || 'LEASE_LOST';
        stopped = true;
        clearInterval(timer);
        if (typeof onLeaseLost === 'function') {
          onLeaseLost(lastError);
        }
      } else {
        lastRenewedAt = new Date().toISOString();
      }
    } catch (err) {
      lost = true;
      lastError = err.message || 'RENEWAL_ERROR';
      stopped = true;
      clearInterval(timer);
      if (typeof onLeaseLost === 'function') {
        onLeaseLost(lastError);
      }
    } finally {
      inFlight = false;
    }
  }, intervalMs);

  if (timer.unref) {
    timer.unref();
  }

  return {
    stop() {
      stopped = true;
      clearInterval(timer);
    },
    isLost() {
      return lost;
    },
    getLastError() {
      return lastError;
    },
    getLastRenewedAt() {
      return lastRenewedAt;
    }
  };
}

/**
 * Verifies against MongoDB right before a protected mutation that the caller STILL holds
 * the exact lease (`ownerId`, `fencingToken`, and unexpired `leaseUntil > now`).
 * Protects against stale-owner side effects occurring between renewal timer ticks.
 */
async function assertLeaseHeld(leaseName, { ownerId = DEFAULT_INSTANCE_ID, fencingToken = undefined, now = new Date() } = {}) {
  const safeNow = now instanceof Date ? now : new Date(now);
  const filter = {
    leaseName,
    ownerId,
    leaseUntil: { $gt: safeNow }
  };
  if (typeof fencingToken === 'number') {
    filter.fencingToken = fencingToken;
  }
  const exists = await SchedulerLease.exists(filter);
  return { held: Boolean(exists), reason: exists ? null : 'LEASE_EXPIRED_OR_STOLEN' };
}

/**
 * Returns latest distributed lease status (zero PHI).
 */
async function getLeaseStatus(leaseName) {
  const doc = await SchedulerLease.findOne({ leaseName }).lean();
  if (!doc) return null;
  return {
    leaseName: doc.leaseName,
    ownerId: doc.ownerId,
    fencingToken: doc.fencingToken || 0,
    lastRunStatus: doc.lastRunStatus,
    heartbeatAt: doc.heartbeatAt,
    leaseUntil: doc.leaseUntil,
    nextEligibleAt: doc.nextEligibleAt || null,
    lastRunFinishedAt: doc.lastRunFinishedAt,
    runCount: doc.runCount
  };
}

module.exports = {
  DEFAULT_INSTANCE_ID,
  acquireLease,
  renewLease,
  releaseLease,
  assertLeaseHeld,
  createLeaseRenewer,
  getLeaseStatus
};
