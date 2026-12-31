const crypto = require('crypto');
const request = require('supertest');
const {
  validateProductionEnvironment,
  validateMongoDbUri,
  extractDatabaseName
} = require('../config/envValidation');

// Construct synthetic URIs at runtime using RFC 2606 .invalid hosts
// so secret scanners do not emit false-positive credential alerts.
const buildFakeUri = (scheme, user, token, host, suffix = '') =>
  `${scheme}://${user}:${token}@${host}${suffix}`;

function makeEnv(nodeEnv, mongoUri, corsOrigin = 'https://mediform.example.invalid') {
  return {
    NODE_ENV: nodeEnv,
    MONGODB_URI: mongoUri,
    JWT_SECRET: crypto.randomBytes(32).toString('hex'),
    ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    OTP_SERVER_SECRET: crypto.randomBytes(32).toString('hex'),
    CORS_ORIGIN: corsOrigin
  };
}

describe('Phase 11.3.6 — Symmetric Database Environment Validation', () => {
  test('extractDatabaseName parses DB names safely without credentials or query strings', () => {
    const h = 'cluster.example.invalid';
    expect(extractDatabaseName(buildFakeUri('mongodb+srv', 'u', 'p', h, '/mediform_staging?retryWrites=true'))).toBe('mediform_staging');
    expect(extractDatabaseName(buildFakeUri('mongodb+srv', 'u', 'p', h, '/MEDIFORM_PROD'))).toBe('MEDIFORM_PROD');
    expect(extractDatabaseName(buildFakeUri('mongodb+srv', 'u', 'p', h, '/'))).toBe('');
    expect(extractDatabaseName(buildFakeUri('mongodb+srv', 'u', 'p', h, '?retryWrites=true'))).toBe('');
    expect(extractDatabaseName(buildFakeUri('mongodb+srv', 'u', 'p', h))).toBe('');
  });

  test('production allows production DB and rejects staging/missing/case-variant DB names without leaking URIs', () => {
    const h = 'cluster.example.invalid';
    const canary = 'CANARY_PROD_CHECK_11';
    const ok = validateProductionEnvironment(
      makeEnv('production', buildFakeUri('mongodb+srv', 'produser', canary, h, '/mediform_prod?retryWrites=true'))
    );
    expect(ok.valid).toBe(true);

    const rejectedSuffixes = [
      '/mediform_staging',
      '/MEDIFORM_STAGING',
      '/Mediform-Stage',
      '/mediform_stg',
      '/mediform_staging_prod',
      '/',
      '?retryWrites=true'
    ];

    for (const suffix of rejectedSuffixes) {
      const uri = buildFakeUri('mongodb+srv', 'user', canary, h, suffix);
      const res = validateProductionEnvironment(makeEnv('production', uri));
      expect(res.valid).toBe(false);
      expect(res.errors.join(' ')).not.toContain(canary);
      expect(res.errors.join(' ')).not.toContain(h);
    }
  });

  test('staging allows staging DB and rejects production/missing/case-variant DB names without leaking URIs', () => {
    const h = 'cluster.example.invalid';
    const canary = 'CANARY_STG_CHECK_22';
    const ok = validateProductionEnvironment(
      makeEnv('staging', buildFakeUri('mongodb+srv', 'stguser', canary, h, '/mediform_staging?retryWrites=true'))
    );
    expect(ok.valid).toBe(true);

    const rejectedSuffixes = [
      '/mediform_prod',
      '/MEDIFORM_PROD',
      '/Mediform-Production',
      '/mediform_staging_prod',
      '/',
      ''
    ];

    for (const suffix of rejectedSuffixes) {
      const uri = buildFakeUri('mongodb+srv', 'user', canary, h, suffix);
      const res = validateProductionEnvironment(makeEnv('staging', uri));
      expect(res.valid).toBe(false);
      expect(res.errors.join(' ')).not.toContain(canary);
      expect(res.errors.join(' ')).not.toContain(h);
    }
  });

  test('rejects missing, invalid, placeholder, and loopback URIs in both environments', () => {
    const canary = 'CANARY_LOOP_CHECK_33';
    const badUris = [
      '',
      'https://not-mongo.example.invalid/mediform_staging',
      buildFakeUri('mongodb+srv', '<db_username>', '<db_password>', 'cluster.example.invalid', '/mediform_staging'),
      buildFakeUri('mongodb', 'u', canary, 'localhost:27017', '/mediform_staging'),
      buildFakeUri('mongodb', 'u', canary, '127.0.0.1:27017', '/mediform_prod'),
      buildFakeUri('mongodb', 'u', canary, '[::1]:27017', '/mediform_prod'),
      buildFakeUri('mongodb', 'u', canary, '0.0.0.0:27017', '/mediform_staging'),
      buildFakeUri('mongodb', 'u', canary, '[::]:27017', '/mediform_staging')
    ];

    for (const uri of badUris) {
      const check = validateMongoDbUri(uri);
      expect(check.valid).toBe(false);
      expect(check.reason).not.toContain(canary);
      expect(validateProductionEnvironment(makeEnv('staging', uri)).valid).toBe(false);
      expect(validateProductionEnvironment(makeEnv('production', uri)).valid).toBe(false);
    }
  });
});

describe('Phase 11.3.6 — Controlled CORS Error Handling (HTTP 403)', () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...savedEnv };
    jest.resetModules();
  });

  test('allows configured origin and non-browser requests, and rejects disallowed origin with HTTP 403', async () => {
    process.env.NODE_ENV = 'staging';
    process.env.CORS_ORIGIN = 'https://mediform-staging.example.invalid';
    process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
    process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
    process.env.OTP_SERVER_SECRET = crypto.randomBytes(32).toString('hex');
    process.env.MONGODB_URI = buildFakeUri('mongodb+srv', 'u', 'p', 'stg.example.invalid', '/mediform_staging');

    let isolatedApp;
    jest.isolateModules(() => {
      isolatedApp = require('../app');
    });

    const allowed = await request(isolatedApp)
      .get('/health')
      .set('Origin', 'https://mediform-staging.example.invalid');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('https://mediform-staging.example.invalid');

    const noOrigin = await request(isolatedApp).get('/health');
    expect(noOrigin.status).toBe(200);

    const denied = await request(isolatedApp)
      .get('/health')
      .set('Origin', 'https://attacker.example.invalid');
    expect(denied.status).toBe(403);
    expect(denied.body.success).toBe(false);
    expect(denied.body.error.code).toBe('CORS_ORIGIN_DENIED');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('returns HTTP 503 CORS_CONFIG_INVALID when CORS_ORIGIN is invalid in strict environment', async () => {
    process.env.NODE_ENV = 'production';
    process.env.CORS_ORIGIN = '*';

    let isolatedApp;
    jest.isolateModules(() => {
      isolatedApp = require('../app');
    });

    const res = await request(isolatedApp)
      .get('/health')
      .set('Origin', 'https://any.example.invalid');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('CORS_CONFIG_INVALID');
  });
});
