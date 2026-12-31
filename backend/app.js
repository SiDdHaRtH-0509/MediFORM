const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const mongoose = require('mongoose');

const authRoutes = require('./routes/authRoutes');
const transferRoutes = require('./routes/transferRoutes');
const qrRoutes = require('./routes/qrRoutes');
const userRoutes = require('./routes/userRoutes');
const screeningRoutes = require('./routes/screeningRoutes');
const referralRoutes = require('./routes/referralRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const followUpRoutes = require('./routes/followUpRoutes');
const monitoringRoutes = require('./routes/monitoringRoutes');
const consentRoutes = require('./routes/consentRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const verificationRoutes = require('./routes/verificationRoutes');
const subscriptionRoutes = require('./routes/subscriptionRoutes');

const app = express();

// Trust reverse proxy (Render, Cloudflare, Vercel, AWS ALB) for accurate multi-hospital IP rate-limiting
app.set('trust proxy', 1);

// Security Body Size Limit (Configurable via MAX_JSON_BODY_SIZE, default 10mb for credentials & document uploads)
const bodyLimit = process.env.MAX_JSON_BODY_SIZE || '10mb';
app.use(express.json({ limit: bodyLimit }));
app.use(express.urlencoded({ extended: true, limit: bodyLimit }));

const { isStrictEnvironment, parseAndValidateCorsOrigins, validateProductionEnvironment } = require('./config/envValidation');
const { getFollowUpSchedulerHealth } = require('./services/followUpSchedulerService');
const { getMonitoringSchedulerHealth } = require('./services/referralMonitoringService');
const { getSmsProviderStatus } = require('./services/smsProviderService');

// CORS & HTTP Security Headers (strict allowlist + HSTS enforced in both production and staging)
const isStrictEnv = isStrictEnvironment(process.env);
const corsOriginCheck = isStrictEnv ? parseAndValidateCorsOrigins(process.env.CORS_ORIGIN) : { valid: true, origins: '*' };

app.use(cors({
  origin: (origin, callback) => {
    if (!isStrictEnv) return callback(null, true);
    if (!corsOriginCheck.valid) {
      const err = new Error('CORS_ORIGIN is not safely configured for this environment.');
      err.status = 503;
      err.code = 'CORS_CONFIG_INVALID';
      return callback(err);
    }
    if (!origin) return callback(null, true); // non-browser server-to-server / curl healthcheck
    if (corsOriginCheck.origins.includes(origin)) return callback(null, true);
    const err = new Error('Origin not permitted by CORS policy.');
    err.status = 403;
    err.code = 'CORS_ORIGIN_DENIED';
    return callback(err);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-QR-UUID', 'X-QR-PIN', 'X-Request-Id']
}));

app.use((req, res, next) => {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  if (isStrictEnv) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }
  next();
});

async function checkDatabasePing(timeoutMs = 2000) {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }
  let timer = null;
  try {
    await Promise.race([
      mongoose.connection.db.admin().ping(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('DB_PING_TIMEOUT')), timeoutMs);
        if (timer.unref) timer.unref();
      })
    ]);
    return true;
  } catch (_) {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function buildSanitizedHealthPayload() {
  const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const dbState = dbStates[mongoose.connection.readyState] || 'unknown';
  const dbConnected = dbState === 'connected';
  const databaseOperationOk = dbConnected ? await checkDatabasePing() : false;
  const dbReady = dbConnected && databaseOperationOk;
  const envCheck = validateProductionEnvironment(process.env);
  const configValid = envCheck.valid;
  const followUpHealth = getFollowUpSchedulerHealth();
  const monitoringHealth = getMonitoringSchedulerHealth();
  const schedulersDegraded = followUpHealth.status === 'STALE' || monitoringHealth.status === 'STALE' ||
    followUpHealth.status === 'ERROR' || monitoringHealth.status === 'ERROR';

  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const emailConfigured = Boolean(
    smtpUser && smtpPass && !smtpUser.includes('YOUR_') && !smtpUser.includes('hospital.org')
  );
  const smsStatus = getSmsProviderStatus();

  const status = !configValid
    ? 'DEGRADED_CONFIG'
    : (!dbReady ? 'DEGRADED_DB' : (schedulersDegraded ? 'DEGRADED_SCHEDULER' : 'OK'));

  return {
    configValid,
    dbReady,
    schedulersDegraded,
    body: {
      status,
      service: 'MediFORM Digital Transfer API',
      company: 'COLIN Tech',
      environment: process.env.NODE_ENV || 'development',
      configValid,
      configErrorCount: envCheck.errors.length,
      database: dbState,
      databaseReady: dbReady,
      databaseOperationOk,
      schedulers: {
        mode: 'mongo_atomic_lease',
        distributedLockConfigured: true,
        followUp: followUpHealth,
        monitoring: monitoringHealth
      },
      integrations: {
        emailProvider: {
          configured: emailConfigured,
          status: emailConfigured ? 'SMTP_CONFIGURED_UNVERIFIED' : 'SMTP_NOT_CONFIGURED'
        },
        smsProvider: {
          configured: smsStatus.providerConfigured,
          status: smsStatus.gatewayMode,
          deliverySupported: smsStatus.deliverySupported
        }
      },
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    }
  };
}

// Process Liveness Check (zero PHI, zero secrets; confirms HTTP process is alive)
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ALIVE',
    service: 'MediFORM Digital Transfer API',
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Readiness Check (503 unless config is valid, DB is connected + ping succeeds, and schedulers are healthy)
app.get('/ready', async (req, res) => {
  const { configValid, dbReady, schedulersDegraded, body } = await buildSanitizedHealthPayload();
  const ready = configValid && dbReady && !schedulersDegraded;
  res.status(ready ? 200 : 503).json({ ...body, ready });
});

// Health Check Endpoint (zero PHI; exposes DB + config + scheduler + integration readiness metadata)
app.get('/api/health', async (req, res) => {
  const { configValid, dbReady, body } = await buildSanitizedHealthPayload();
  res.status(configValid && dbReady ? 200 : 503).json(body);
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/transfers', transferRoutes);
app.use('/api/qr', qrRoutes);
app.use('/api/user', userRoutes);
app.use('/api/screenings', screeningRoutes);
app.use('/api/referrals', referralRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/follow-ups', followUpRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/consent', consentRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/verifications', verificationRoutes);
app.use('/api/subscriptions', subscriptionRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'Requested API endpoint does not exist.' }
  });
});

// Global Error Handling Middleware
app.use((err, req, res, next) => {
  const isPayloadTooLarge = err.type === 'entity.too.large' || err.status === 413;
  if (isPayloadTooLarge) {
    return res.status(413).json({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: `Request payload exceeds the maximum allowed limit of ${bodyLimit}.`
      }
    });
  }

  const statusCode = err.status || 500;
  res.status(statusCode).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message: err.message || 'An unexpected error occurred on the server.'
    }
  });
});

module.exports = app;
