const FollowUp = require('../models/FollowUp');
const notificationService = require('./notificationService');
const { acquireLease, releaseLease, assertLeaseHeld, createLeaseRenewer } = require('./schedulerLeaseService');

/**
 * Configurable timings for follow-up reminders and status progression.
 * Default values can be overridden via environment variables.
 */
const FOLLOWUP_CONFIG = {
  UPCOMING_WINDOW_HOURS: parseInt(process.env.FOLLOWUP_UPCOMING_WINDOW_HOURS || '24', 10),
  DUE_SOON_WINDOW_HOURS: parseInt(process.env.FOLLOWUP_DUE_SOON_WINDOW_HOURS || '2', 10),
  OVERDUE_GRACE_MINUTES: parseInt(process.env.FOLLOWUP_OVERDUE_GRACE_MINUTES || '15', 10),
  MISSED_THRESHOLD_HOURS: parseInt(process.env.FOLLOWUP_MISSED_THRESHOLD_HOURS || '48', 10),
  CHECK_INTERVAL_MS: parseInt(process.env.FOLLOWUP_CHECK_INTERVAL_MS || '60000', 10)
};

/**
 * Core processing cycle for automated follow-up status progression and reminder generation.
 * Accepts optional `customNow` for deterministic unit and integration testing.
 */
async function processFollowUpRemindersAndStatuses(customNow = null, { shouldAbort = null, assertOwnership = null } = {}) {
  const now = customNow ? new Date(customNow) : new Date();

  // Query only active follow-ups (completed or cancelled appointments stop receiving reminders)
  const activeFollowUps = await FollowUp.find({
    status: { $in: ['SCHEDULED', 'UPCOMING', 'DUE', 'OVERDUE'] }
  });

  const stats = {
    processedCount: activeFollowUps.length,
    statusTransitions: 0,
    remindersDispatched: 0,
    abortedForLeaseLoss: false
  };

  for (const followUp of activeFollowUps) {
    if (typeof shouldAbort === 'function' && shouldAbort()) {
      stats.abortedForLeaseLoss = true;
      break;
    }
    if (typeof assertOwnership === 'function') {
      const check = await assertOwnership();
      if (!check || !check.held) {
        stats.abortedForLeaseLoss = true;
        break;
      }
    }
    const dueTime = new Date(followUp.dueDate).getTime();
    const nowTime = now.getTime();
    const diffMs = dueTime - nowTime;
    const hoursUntilDue = diffMs / (1000 * 60 * 60);
    const minsPastDue = (nowTime - dueTime) / (1000 * 60);
    const hoursPastDue = minsPastDue / 60;

    let modified = false;

    // 1. MISSED: past due date beyond configured missed threshold (e.g. 48 hours)
    if (hoursPastDue >= FOLLOWUP_CONFIG.MISSED_THRESHOLD_HOURS) {
      if (followUp.status !== 'MISSED') {
        followUp.status = 'MISSED';
        followUp.missedAt = now;
        stats.statusTransitions++;
        modified = true;
      }

      const hasMissedReminder = followUp.remindersSent.some(r => r.stage === 'MISSED');
      if (!hasMissedReminder) {
        const eventId = `FLP_MISSED_${followUp.followUpId}_${dueTime}`;
        await notificationService.notifyFollowUpEvent('FOLLOW_UP_MISSED', followUp, { eventId });
        followUp.remindersSent.push({ stage: 'MISSED', sentAt: now, eventId });
        followUp.lastReminderAt = now;
        stats.remindersDispatched++;
        modified = true;
      }
    }
    // 2. OVERDUE: past due date beyond grace window (e.g. 15 minutes) but within missed threshold
    else if (minsPastDue >= FOLLOWUP_CONFIG.OVERDUE_GRACE_MINUTES) {
      if (followUp.status !== 'OVERDUE') {
        followUp.status = 'OVERDUE';
        stats.statusTransitions++;
        modified = true;
      }

      const hasOverdueReminder = followUp.remindersSent.some(r => r.stage === 'OVERDUE');
      if (!hasOverdueReminder) {
        const eventId = `FLP_OVERDUE_${followUp.followUpId}_${dueTime}`;
        await notificationService.notifyFollowUpEvent('FOLLOW_UP_OVERDUE', followUp, { eventId });
        followUp.remindersSent.push({ stage: 'OVERDUE', sentAt: now, eventId });
        followUp.lastReminderAt = now;
        stats.remindersDispatched++;
        modified = true;
      }
    }
    // 3. DUE: approaching due time within configured window (e.g. 2 hours before) up to overdue grace
    else if (hoursUntilDue <= FOLLOWUP_CONFIG.DUE_SOON_WINDOW_HOURS && minsPastDue < FOLLOWUP_CONFIG.OVERDUE_GRACE_MINUTES) {
      if (followUp.status === 'SCHEDULED' || followUp.status === 'UPCOMING') {
        followUp.status = 'DUE';
        stats.statusTransitions++;
        modified = true;
      }

      const hasDueSoonReminder = followUp.remindersSent.some(r => r.stage === 'DUE_SOON');
      if (!hasDueSoonReminder) {
        const eventId = `FLP_DUE_${followUp.followUpId}_${dueTime}`;
        await notificationService.notifyFollowUpEvent('FOLLOW_UP_REMINDER_DUE', followUp, { eventId });
        followUp.remindersSent.push({ stage: 'DUE_SOON', sentAt: now, eventId });
        followUp.lastReminderAt = now;
        stats.remindersDispatched++;
        modified = true;
      }
    }
    // 4. UPCOMING: within upcoming reminder window (e.g. 24 hours before)
    else if (hoursUntilDue <= FOLLOWUP_CONFIG.UPCOMING_WINDOW_HOURS && hoursUntilDue > FOLLOWUP_CONFIG.DUE_SOON_WINDOW_HOURS) {
      if (followUp.status === 'SCHEDULED') {
        followUp.status = 'UPCOMING';
        stats.statusTransitions++;
        modified = true;
      }

      const hasUpcomingReminder = followUp.remindersSent.some(r => r.stage === 'UPCOMING_24H');
      if (!hasUpcomingReminder) {
        const eventId = `FLP_UPCOMING_${followUp.followUpId}_${dueTime}`;
        await notificationService.notifyFollowUpEvent('FOLLOW_UP_REMINDER_UPCOMING', followUp, { eventId });
        followUp.remindersSent.push({ stage: 'UPCOMING_24H', sentAt: now, eventId });
        followUp.lastReminderAt = now;
        stats.remindersDispatched++;
        modified = true;
      }
    }

    if (modified) {
      await followUp.save();
    }
  }

  return stats;
}

let schedulerTimer = null;
let isFollowUpCycleRunning = false;
let activeFollowUpLease = null;
const schedulerState = {
  startedAt: null,
  intervalMs: FOLLOWUP_CONFIG.CHECK_INTERVAL_MS,
  lastRunStartedAt: null,
  lastRunFinishedAt: null,
  lastSuccessAt: null,
  lastErrorAt: null,
  lastErrorMessage: null,
  lastStats: null,
  skippedOverlapCount: 0,
  leaseLostCount: 0,
  totalRuns: 0,
  totalErrors: 0
};

function getFollowUpSchedulerHealth(nowMs = Date.now()) {
  const interval = schedulerState.intervalMs || FOLLOWUP_CONFIG.CHECK_INTERVAL_MS;
  const staleThresholdMs = interval * 3;
  let status = 'STOPPED';
  if (schedulerTimer) {
    const lastBeat = schedulerState.lastSuccessAt
      ? new Date(schedulerState.lastSuccessAt).getTime()
      : (schedulerState.startedAt ? new Date(schedulerState.startedAt).getTime() : 0);
    if (schedulerState.lastErrorAt && (!schedulerState.lastSuccessAt || new Date(schedulerState.lastErrorAt) > new Date(schedulerState.lastSuccessAt))) {
      status = 'ERROR';
    } else if (lastBeat > 0 && nowMs - lastBeat > staleThresholdMs) {
      status = 'STALE';
    } else {
      status = 'HEALTHY';
    }
  }
  return {
    status,
    running: Boolean(isFollowUpCycleRunning),
    intervalMs: interval,
    startedAt: schedulerState.startedAt,
    lastSuccessAt: schedulerState.lastSuccessAt,
    lastErrorAt: schedulerState.lastErrorAt,
    lastErrorMessage: schedulerState.lastErrorMessage,
    skippedOverlapCount: schedulerState.skippedOverlapCount,
    leaseLostCount: schedulerState.leaseLostCount,
    totalRuns: schedulerState.totalRuns,
    totalErrors: schedulerState.totalErrors,
    multiInstanceSafe: true,
    lockStrategy: 'mongo_atomic_lease'
  };
}

/**
 * Starts persistent background scheduler timer with in-process overlap guard,
 * heartbeat tracking, and MongoDB-backed atomic distributed lease coordination.
 */
function startFollowUpScheduler(intervalMs = FOLLOWUP_CONFIG.CHECK_INTERVAL_MS) {
  if (schedulerTimer) return;
  schedulerState.startedAt = new Date().toISOString();
  schedulerState.intervalMs = intervalMs;

  const tick = async () => {
    if (isFollowUpCycleRunning) {
      schedulerState.skippedOverlapCount++;
      console.warn('Follow-up scheduler tick skipped: previous cycle still running.');
      return;
    }
    let leaseHeld = false;
    let leaseToken = null;
    let leaseOwner = null;
    let renewer = null;
    const leaseTtlMs = Math.max(15000, Math.min(intervalMs - 1000, 60000));
    const cooldownMs = Math.max(0, Math.floor(intervalMs * 0.85));
    isFollowUpCycleRunning = true;
    schedulerState.lastRunStartedAt = new Date().toISOString();
    schedulerState.totalRuns++;
    try {
      const lease = await acquireLease('followup_scheduler', { ttlMs: leaseTtlMs });
      if (!lease.acquired) {
        schedulerState.skippedOverlapCount++;
        return;
      }
      leaseHeld = true;
      leaseToken = lease.fencingToken;
      leaseOwner = lease.ownerId;
      activeFollowUpLease = { ownerId: leaseOwner, fencingToken: leaseToken };
      renewer = createLeaseRenewer('followup_scheduler', {
        ownerId: leaseOwner,
        fencingToken: leaseToken,
        ttlMs: leaseTtlMs,
        onLeaseLost: (reason) => {
          schedulerState.leaseLostCount++;
          console.warn(`Follow-up scheduler lease lost (${reason}); halting remaining cycle work.`);
        }
      });
      const stats = await processFollowUpRemindersAndStatuses(null, {
        shouldAbort: () => renewer.isLost(),
        assertOwnership: () => assertLeaseHeld('followup_scheduler', { ownerId: leaseOwner, fencingToken: leaseToken })
      });
      schedulerState.lastStats = stats;
      if (renewer.isLost() || stats.abortedForLeaseLoss) {
        leaseHeld = false;
        activeFollowUpLease = null;
        return;
      }
      schedulerState.lastSuccessAt = new Date().toISOString();
      schedulerState.lastRunFinishedAt = schedulerState.lastSuccessAt;
      renewer.stop();
      await releaseLease('followup_scheduler', {
        ownerId: leaseOwner,
        fencingToken: leaseToken,
        status: 'SUCCESS',
        cooldownMs
      });
      leaseHeld = false;
      activeFollowUpLease = null;
    } catch (err) {
      schedulerState.totalErrors++;
      schedulerState.lastErrorAt = new Date().toISOString();
      schedulerState.lastErrorMessage = err.message;
      schedulerState.lastRunFinishedAt = schedulerState.lastErrorAt;
      if (renewer) renewer.stop();
      if (leaseHeld && (!renewer || !renewer.isLost())) {
        await releaseLease('followup_scheduler', {
          ownerId: leaseOwner,
          fencingToken: leaseToken,
          status: 'ERROR',
          cooldownMs
        }).catch(() => {});
      }
      activeFollowUpLease = null;
      console.error('Follow-up scheduler tick error:', err.message);
    } finally {
      if (renewer) renewer.stop();
      isFollowUpCycleRunning = false;
    }
  };

  schedulerTimer = setInterval(tick, intervalMs);
  if (schedulerTimer.unref) {
    schedulerTimer.unref(); // Ensure timer does not block process exit
  }
}

/**
 * Clears background scheduler timer and safely releases any actively held lease.
 */
function stopFollowUpScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  if (activeFollowUpLease) {
    const held = activeFollowUpLease;
    activeFollowUpLease = null;
    releaseLease('followup_scheduler', {
      ownerId: held.ownerId,
      fencingToken: held.fencingToken,
      status: 'IDLE',
      cooldownMs: 0
    }).catch(() => {});
  }
}

module.exports = {
  FOLLOWUP_CONFIG,
  processFollowUpRemindersAndStatuses,
  getFollowUpSchedulerHealth,
  startFollowUpScheduler,
  stopFollowUpScheduler
};
