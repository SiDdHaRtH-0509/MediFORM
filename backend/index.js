const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const { isStrictEnvironment, assertProductionEnvironment } = require('./config/envValidation');
const { startFollowUpScheduler, stopFollowUpScheduler } = require('./services/followUpSchedulerService');
const { startMonitoringScheduler, stopMonitoringScheduler } = require('./services/referralMonitoringService');

const PORT = process.env.PORT || 5000;

function validateProductionEnvironment() {
  assertProductionEnvironment(process.env);
}

function sanitizeConnectionError(err) {
  const raw = err && err.message ? String(err.message) : 'Unknown database connection error';
  return raw.replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi, '$1[REDACTED]@');
}

function formatConnectionDiagnostics(err) {
  const parts = [];
  if (err && err.name) parts.push(`name=${err.name}`);
  if (err && err.code) parts.push(`code=${err.code}`);
  if (err && err.reason && err.reason.type) parts.push(`topology=${err.reason.type}`);
  if (err && err.reason && err.reason.servers && typeof err.reason.servers.values === 'function') {
    const serverErrors = new Set();
    for (const desc of err.reason.servers.values()) {
      if (desc && desc.error) {
        const msg = sanitizeConnectionError(desc.error);
        const code = desc.error.code ? `(${desc.error.code}) ` : '';
        serverErrors.add(`${code}${msg}`);
      }
    }
    if (serverErrors.size > 0) {
      parts.push(`reasons=[${Array.from(serverErrors).slice(0, 3).join('; ')}]`);
    }
  }
  return parts.length > 0 ? ` [${parts.join(' | ')}]` : '';
}

let serverInstance = null;
let memoryServerInstance = null;

async function startServer() {
  validateProductionEnvironment();

  const isStrictEnv = isStrictEnvironment(process.env);
  const rawMongoUri = (process.env.MONGODB_URI || '').trim();
  const MONGODB_URI = rawMongoUri || (isStrictEnv ? '' : 'mongodb://localhost:27017/mediform');
  if (!MONGODB_URI) {
    throw new Error(`MONGODB_URI is required in ${process.env.NODE_ENV} environment.`);
  }
  const isPlaceholderUri = MONGODB_URI.includes('<db_username>') || MONGODB_URI.includes('<password>');

  const mongoOptions = {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
    maxPoolSize: 25,
    minPoolSize: 1,
    socketTimeoutMS: 45000,
    ...(isStrictEnv ? { tls: true } : {})
  };

  if (isPlaceholderUri && isStrictEnv) {
    throw new Error(`Placeholder MONGODB_URI is forbidden in ${process.env.NODE_ENV} environment.`);
  }

  if (!isPlaceholderUri) {
    try {
      console.log('Attempting to connect to MongoDB...');
      await mongoose.connect(MONGODB_URI, mongoOptions);
      console.log('Successfully connected to MongoDB server (pool size 1-25).');
    } catch (err) {
      const safeMessage = sanitizeConnectionError(err);
      const diagnostics = formatConnectionDiagnostics(err);
      if (isStrictEnv) {
        throw new Error(`${process.env.NODE_ENV} MongoDB connection failed: ${safeMessage}${diagnostics}`);
      }
      console.warn(`Primary MongoDB URI connection failed (${safeMessage}${diagnostics}). Falling back to In-Memory MongoDB...`);
      await startInMemoryDatabase();
    }
  } else {
    console.log('Placeholder MONGODB_URI detected. Launching In-Memory MongoDB database...');
    await startInMemoryDatabase();
  }

  if (process.env.SEED_DEMO_DATA === 'true') {
    try {
      const { seedData } = require('./scripts/seedDemoData');
      await seedData();
    } catch (seedErr) {
      console.error('Seed demo data error:', seedErr.message);
    }
  }

  serverInstance = app.listen(PORT, () => {
    console.log(`MediFORM API server (COLIN Tech) running on port ${PORT}`);
    startFollowUpScheduler();
    console.log('Automated Follow-Up Reminder & Status Scheduler initiated.');
    startMonitoringScheduler();
    console.log('Intelligent Referral Handoff & Risk Monitoring Scheduler initiated.');
  });
}

async function startInMemoryDatabase() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServerInstance = await MongoMemoryServer.create();
  const mongoUri = memoryServerInstance.getUri();
  await mongoose.connect(mongoUri);
  console.log('Successfully connected to In-Memory MongoDB (local dev only).');
}

async function gracefulShutdown(signal) {
  console.log(`\nReceived ${signal}. Gracefully shutting down MediFORM API...`);
  stopFollowUpScheduler();
  stopMonitoringScheduler();
  if (serverInstance) {
    await new Promise(resolve => serverInstance.close(resolve));
  }
  await mongoose.connection.close().catch(() => {});
  if (memoryServerInstance) {
    await memoryServerInstance.stop().catch(() => {});
  }
  process.exit(0);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

startServer().catch((err) => {
  console.error('Failed to start MediFORM server:', sanitizeConnectionError(err));
  process.exit(1);
});
