const crypto = require('crypto');
const request = require('supertest');
const {
  validateProductionEnvironment,
  validateMongoDbUri,
  extractDatabaseName
} = require('../config/envValidation');

function makeEnv(nodeEnv, mongoUri, corsOrigin = 'https://mediform.example.org') {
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
    expect(extractDatabaseName('mongodb+srv://u:p@cluster.example.mongodb.net/mediform_staging?retryWrites=true')).toBe('mediform_staging');
    expect(extractDatabaseName('mongodb+srv://u:p@cluster.example.mongodb.net/MEDIFORM_PROD')).toBe('MEDIFORM_PROD');
    expect(extractDatabaseName('mongodb+srv://u:p@cluster.example.mongodb.net/')).toBe('');
    expect(extractDatabaseName('mongodb+srv://u:p@cluster.example.mongodb.net?retryWrites=true')).toBe('');
    expect(extractDatabaseName('mongodb+srv://u:p@cluster.example.mongodb.net')).toBe('');
  });

  test('production allows production DB and rejects staging/missing/case-variant DB names without leaking URIs', () => {
    const ok = validateProductionEnvironment(
      makeEnv('production', 'mongodb+srv://produser:PROD_CANARY_91@prod.example.mongodb.net/mediform_prod?retryWrites=true')
    );
    expect(ok.valid).toBe(true);

    const rejectedUris = [
      'mongodb+srv://user:SECRET_CANARY_11@cluster.example.mongodb.net/mediform_staging',
      'mongodb+srv://user:SECRET_CANARY_11@cluster.example.mongodb.net/MEDIFORM_STAGING',
      'mongodb+srv://user:SECRET_CANARY_11@cluster.example.mongodb.net/Mediform-Stage',
      'mongodb+srv://user:SECRET_CANARY_11@cluster.example.mongodb.net/mediform_stg',
      'mongodb+srv://user:SECRET_CANARY_11@cluster.example.mongodb.net/mediform_staging_prod',
      'mongodb+srv://user:SECRET_CANARY_11@cluster.example.mongodb.net/',
      'mongodb+srv://user:SECRET_CANARY_11@cluster.example.mongodb.net?retryWrites=true'
    ];

    for (const uri of rejectedUris) {
      const res = validateProductionEnvironment(makeEnv('production', uri));
      expect(res.valid).toBe(false);
      expect(res.errors.join(' ')).not.toContain('SECRET_CANARY_11');
      expect(res.errors.join(' ')).not.toContain('cluster.example.mongodb.net');
    }
  });

  test('staging allows staging DB and rejects production/missing/case-variant DB names without leaking URIs', () => {
    const ok = validateProductionEnvironment(
      makeEnv('staging', 'mongodb+srv://stguser:STG_CANARY_22@stg.example.mongodb.net/mediform_staging?retryWrites=true')
    );
    expect(ok.valid).toBe(true);

    const rejectedUris = [
      'mongodb+srv://user:SECRET_CANARY_22@cluster.example.mongodb.net/mediform_prod',
      'mongodb+srv://user:SECRET_CANARY_22@cluster.example.mongodb.net/MEDIFORM_PROD',
      'mongodb+srv://user:SECRET_CANARY_22@cluster.example.mongodb.net/Mediform-Production',
      'mongodb+srv://user:SECRET_CANARY_22@cluster.example.mongodb.net/mediform_staging_prod',
      'mongodb+srv://user:SECRET_CANARY_22@cluster.example.mongodb.net/',
      'mongodb+srv://user:SECRET_CANARY_22@cluster.example.mongodb.net'
    ];

    for (const uri of rejectedUris) {
      const res = validateProductionEnvironment(makeEnv('staging', uri));
      expect(res.valid).toBe(false);
      expect(res.errors.join(' ')).not.toContain('SECRET_CANARY_22');
      expect(res.errors.join(' ')).not.toContain('cluster.example.mongodb.net');
    }
  });

  test('rejects missing, invalid, placeholder, and loopback URIs in both environments', () => {
    const badUris = [
      '',
      'https://not-mongo.example.org/mediform_staging',
      'mongodb+srv://<db_username>:<db_password>@cluster.mongodb.net/mediform_staging',
      'mongodb://u:PASS_CANARY@localhost:27017/mediform_staging',
      'mongodb://u:PASS_CANARY@127.0.0.1:27017/mediform_prod',
      'mongodb://u:PASS_CANARY@[::1]:27017/mediform_prod',
      'mongodb://u:PASS_CANARY@0.0.0.0:27017/mediform_staging',
      'mongodb://u:PASS_CANARY@[::]:27017/mediform_staging'
    ];

    for (const uri of badUris) {
      const check = validateMongoDbUri(uri);
      expect(check.valid).toBe(false);
      expect(check.reason).not.toContain('PASS_CANARY');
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
    process.env.CORS_ORIGIN = 'https://mediform-staging.vercel.app';
    process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
    process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
    process.env.OTP_SERVER_SECRET = crypto.randomBytes(32).toString('hex');
    process.env.MONGODB_URI = 'mongodb+srv://u:p@stg.example.mongodb.net/mediform_staging';

    let isolatedApp;
    jest.isolateModules(() => {
      isolatedApp = require('../app');
    });

    const allowed = await request(isolatedApp)
      .get('/health')
      .set('Origin', 'https://mediform-staging.vercel.app');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('https://mediform-staging.vercel.app');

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
      .set('Origin', 'https://any.example.org');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('CORS_CONFIG_INVALID');
  });
});
