const KNOWN_DEFAULT_SECRETS = new Set([
  'mediform_super_secret_jwt_key_2026',
  'mediform_otp_pepper_secret_2026',
  'default_secret_key_32_bytes_len!!',
  'secret',
  'changeme',
  'password',
  'dev_secret',
  'test_secret'
]);

const MIN_SECRET_LENGTH = 32;

function isWeakOrDefault(value) {
  if (!value || typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (KNOWN_DEFAULT_SECRETS.has(trimmed)) return true;
  if (/mediform_.*_2026/i.test(trimmed)) return true;
  if (/default_secret/i.test(trimmed)) return true;
  if (trimmed.length < MIN_SECRET_LENGTH) return true;
  return false;
}

function parseAndValidateCorsOrigins(rawOrigin) {
  if (!rawOrigin || typeof rawOrigin !== 'string' || !rawOrigin.trim()) {
    return { valid: false, origins: [], reason: 'CORS_ORIGIN is missing or empty.' };
  }
  const parts = rawOrigin.split(',').map((o) => o.trim()).filter(Boolean);
  if (parts.length === 0) {
    return { valid: false, origins: [], reason: 'CORS_ORIGIN contains no valid origins.' };
  }
  const origins = [];
  for (const part of parts) {
    if (part === '*' || part.includes('*')) {
      return { valid: false, origins: [], reason: 'CORS_ORIGIN must not contain wildcard (*) entries in strict environments.' };
    }
    try {
      const parsed = new URL(part);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        return { valid: false, origins: [], reason: 'CORS_ORIGIN entries must use http:// or https:// protocol.' };
      }
      origins.push(parsed.origin);
    } catch (_) {
      return { valid: false, origins: [], reason: 'CORS_ORIGIN contains a malformed URL.' };
    }
  }
  return { valid: true, origins, reason: null };
}

/**
 * Returns true for environments requiring strict fail-closed security configuration.
 */
function isStrictEnvironment(env = process.env) {
  return env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';
}

function validateMongoDbUri(rawUri) {
  if (!rawUri || typeof rawUri !== 'string' || !rawUri.trim()) {
    return { valid: false, reason: 'MONGODB_URI is missing or empty.' };
  }
  const trimmed = rawUri.trim();
  if (!/^mongodb(\+srv)?:\/\//i.test(trimmed)) {
    return { valid: false, reason: 'MONGODB_URI must use mongodb:// or mongodb+srv:// scheme.' };
  }
  if (/<[^>]+>/.test(trimmed)) {
    return { valid: false, reason: 'MONGODB_URI contains unresolved placeholder text.' };
  }
  // Extract authority host portion safely without leaking credentials or query params
  const afterScheme = trimmed.replace(/^mongodb(\+srv)?:\/\//i, '');
  const beforePath = afterScheme.split('/')[0].split('?')[0];
  const hostsPart = beforePath.includes('@') ? beforePath.split('@').pop() : beforePath;
  const hostEntries = hostsPart.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (hostEntries.length === 0) {
    return { valid: false, reason: 'MONGODB_URI must specify a valid database host.' };
  }
  const hasLoopback = hostEntries.some((entry) => {
    const bare = entry.startsWith('[')
      ? entry.slice(1).split(']')[0]
      : entry.split(':')[0];
    return bare === 'localhost' || bare === '127.0.0.1' || bare === '::1' || bare === '0.0.0.0' || bare === '::';
  });
  if (hasLoopback) {
    return { valid: false, reason: 'MONGODB_URI must not point to localhost or loopback addresses in strict environments.' };
  }
  return { valid: true, reason: null };
}

function extractDatabaseName(rawUri) {
  if (!rawUri || typeof rawUri !== 'string') return '';
  const afterScheme = rawUri.trim().replace(/^mongodb(\+srv)?:\/\//i, '');
  const beforeQuery = afterScheme.split('?')[0];
  const slashIdx = beforeQuery.indexOf('/');
  if (slashIdx < 0) return '';
  return beforeQuery.slice(slashIdx + 1).trim();
}

const PRODUCTION_DB_NAME_PATTERN = /(^|[_-])(prod|production)([_-]|$)/i;
const STAGING_DB_NAME_PATTERN = /(^|[_-])(stage|staging|stg)([_-]|$)/i;

/**
 * Validates mandatory production/staging environment configuration without ever logging or returning secret values.
 */
function validateProductionEnvironment(env = process.env) {
  const errors = [];
  if (!isStrictEnvironment(env)) {
    return { valid: true, errors };
  }

  const mongoCheck = validateMongoDbUri(env.MONGODB_URI);
  if (!mongoCheck.valid) {
    errors.push(mongoCheck.reason);
  } else {
    const dbName = extractDatabaseName(env.MONGODB_URI);
    if (!dbName) {
      errors.push('MONGODB_URI must specify an explicit database name in strict environments.');
    } else if (env.NODE_ENV === 'staging' && PRODUCTION_DB_NAME_PATTERN.test(dbName)) {
      errors.push('MONGODB_URI database name must not target a production database in staging.');
    } else if (env.NODE_ENV === 'production' && STAGING_DB_NAME_PATTERN.test(dbName)) {
      errors.push('MONGODB_URI database name must not target a staging database in production.');
    }
  }

  if (isWeakOrDefault(env.JWT_SECRET)) {
    errors.push('JWT_SECRET must be set to a unique secret of at least 32 characters (defaults rejected).');
  }

  const encryptionKey = env.ENCRYPTION_KEY || env.AES_SECRET_KEY || '';
  if (isWeakOrDefault(encryptionKey)) {
    errors.push('ENCRYPTION_KEY (or AES_SECRET_KEY) must be set to a unique key of at least 32 characters (defaults rejected).');
  } else if (/^[0-9a-fA-F]+$/.test(encryptionKey.trim()) && encryptionKey.trim().length !== 64) {
    // Reject truncated/malformed hex keys
    errors.push('ENCRYPTION_KEY hex format must be exactly 64 hex characters (32 bytes).');
  }

  if (isWeakOrDefault(env.OTP_SERVER_SECRET)) {
    errors.push('OTP_SERVER_SECRET must be set to a unique secret of at least 32 characters (defaults rejected).');
  }

  const corsCheck = parseAndValidateCorsOrigins(env.CORS_ORIGIN);
  if (!corsCheck.valid) {
    errors.push(corsCheck.reason);
  }

  return { valid: errors.length === 0, errors };
}

function assertProductionEnvironment(env = process.env) {
  const result = validateProductionEnvironment(env);
  if (!result.valid) {
    const label = env.NODE_ENV === 'staging' ? 'Staging' : 'Production';
    throw new Error(`${label} environment validation failed: ${result.errors.join(' | ')}`);
  }
  return result;
}

module.exports = {
  MIN_SECRET_LENGTH,
  KNOWN_DEFAULT_SECRETS,
  isStrictEnvironment,
  isWeakOrDefault,
  extractDatabaseName,
  validateMongoDbUri,
  parseAndValidateCorsOrigins,
  validateProductionEnvironment,
  assertProductionEnvironment
};
