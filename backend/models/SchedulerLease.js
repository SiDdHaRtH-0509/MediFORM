const mongoose = require('mongoose');

const schedulerLeaseSchema = new mongoose.Schema({
  leaseName: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  ownerId: {
    type: String,
    required: true
  },
  fencingToken: {
    type: Number,
    default: 0
  },
  leaseUntil: {
    type: Date,
    required: true,
    index: true
  },
  nextEligibleAt: {
    type: Date,
    default: null,
    index: true
  },
  heartbeatAt: {
    type: Date,
    default: Date.now
  },
  lastRunStartedAt: {
    type: Date,
    default: null
  },
  lastRunFinishedAt: {
    type: Date,
    default: null
  },
  lastRunStatus: {
    type: String,
    enum: ['IDLE', 'RUNNING', 'SUCCESS', 'ERROR'],
    default: 'IDLE'
  },
  runCount: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

module.exports = mongoose.model('SchedulerLease', schedulerLeaseSchema);
