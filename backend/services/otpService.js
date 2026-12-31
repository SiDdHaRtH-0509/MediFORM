const crypto = require('crypto');
let nodemailer;
try {
  nodemailer = require('nodemailer');
} catch (e) {
  nodemailer = null;
}
const OTPChallenge = require('../models/OTPChallenge');
const { OTP_CONFIG } = require('../config/constants');

function getOtpSecret() {
  const secret = (process.env.OTP_SERVER_SECRET || '').trim();
  const nodeEnv = process.env.NODE_ENV;
  if ((nodeEnv === 'production' || nodeEnv === 'staging') && (!secret || secret === 'mediform_otp_pepper_secret_2026' || secret.length < 32)) {
    throw new Error('OTP_SERVER_SECRET is missing or invalid for production/staging environment.');
  }
  return secret || process.env.JWT_SECRET || 'mediform_otp_pepper_secret_2026';
}

/**
 * Strictly determines whether development OTP stdout logging is permitted.
 * - development: ONLY when ALLOW_DEV_OTP_LOG === 'true' (default false)
 * - test, staging, production, undefined, or any unknown value: NEVER permitted
 */
function shouldLogDevOtp(envObj = process.env) {
  return envObj.NODE_ENV === 'development' && envObj.ALLOW_DEV_OTP_LOG === 'true';
}

/**
 * Strictly determines whether devOtp may be returned in API challenge payloads.
 * - test: permitted for automated test fixtures
 * - development: ONLY when SHOW_DEV_OTP === 'true'
 * - staging, production, undefined, or any unknown value: NEVER permitted
 */
function shouldExposeDevOtp(envObj = process.env) {
  if (envObj.NODE_ENV === 'test') return true;
  return envObj.NODE_ENV === 'development' && envObj.SHOW_DEV_OTP === 'true';
}

/**
 * Maps SMTP errors to safe operational categories without exposing credentials, OTPs, or recipient addresses.
 */
function classifySmtpError(err) {
  if (!err) return 'SMTP_UNKNOWN_ERROR';
  const code = String(err.code || err.responseCode || '').trim();
  if (/^[A-Z0-9_]{2,24}$/.test(code)) return `SMTP_${code}`;
  if (/auth/i.test(String(err.message || ''))) return 'SMTP_AUTH_FAILED';
  if (/timeout/i.test(String(err.message || ''))) return 'SMTP_TIMEOUT';
  return 'SMTP_DELIVERY_ERROR';
}

/**
 * Generates a cryptographically secure 6-digit numeric OTP string.
 */
function generateOTP() {
  const num = crypto.randomInt(100000, 1000000);
  return num.toString();
}

/**
 * Creates a keyed HMAC-SHA-256 digest of the OTP and challenge context.
 */
function hashOTP(otp, challengeId) {
  const hmac = crypto.createHmac('sha256', getOtpSecret());
  hmac.update(`${otp}:${challengeId}`);
  return hmac.digest('hex');
}

/**
 * Delivery Provider Abstraction: Sends real OTP via Nodemailer.
 * Raw OTP stdout logging is suppressed everywhere except explicitly opted-in development mode.
 */
async function sendOTP(identifier, otp, purpose) {
  const safePurpose = String(purpose || 'UNKNOWN').replace(/[^A-Z0-9_]/gi, '');
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const smtpHost = (process.env.SMTP_HOST || '').trim();

  const isRealSmtp = Boolean(
    nodemailer &&
    smtpUser &&
    smtpPass &&
    !smtpUser.includes('YOUR_') &&
    !smtpUser.includes('hospital.org')
  );

  if (isRealSmtp) {
    try {
      const transporterConfig = smtpHost.includes('gmail')
        ? {
            service: 'gmail',
            auth: { user: smtpUser, pass: smtpPass }
          }
        : {
            host: smtpHost || 'smtp.gmail.com',
            port: parseInt(process.env.SMTP_PORT || '587', 10),
            secure: process.env.SMTP_SECURE === 'true',
            auth: { user: smtpUser, pass: smtpPass }
          };

      const transporter = nodemailer.createTransport(transporterConfig);

      const fromAddress = process.env.SMTP_FROM
        ? process.env.SMTP_FROM.replace(/<.*?>/, `<${smtpUser}>`)
        : `MediFORM Verification <${smtpUser}>`;

      const mailOptions = {
        from: fromAddress,
        to: identifier,
        subject: `MediFORM Security Code - ${purpose}`,
        text: `Your 6-digit MediFORM verification code is: ${otp}. This code expires in 5 minutes.`,
        html: `
          <div style="font-family: Arial, sans-serif; padding: 24px; color: #1e293b; background-color: #f8fafc; border-radius: 8px; max-width: 500px; margin: 0 auto; border: 1px solid #e2e8f0;">
            <div style="text-align: center; margin-bottom: 20px;">
              <h2 style="color: #0f766e; margin: 0; font-size: 22px;">MediFORM Security Verification</h2>
              <p style="color: #64748b; font-size: 14px; margin-top: 4px;">Secure Patient Handoff Platform</p>
            </div>
            <p style="font-size: 15px; color: #334155;">Hello,</p>
            <p style="font-size: 15px; color: #334155;">Use the 6-digit verification code below to complete your <strong>${purpose.toLowerCase().replace('_', ' ')}</strong> request:</p>
            <div style="text-align: center; margin: 24px 0;">
              <div style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #0284c7; background: #e0f2fe; padding: 14px 28px; border-radius: 8px; display: inline-block; border: 1px dashed #0284c7;">
                ${otp}
              </div>
            </div>
            <p style="font-size: 13px; color: #64748b; line-height: 1.5;">This code is valid for <strong>5 minutes</strong>. For security, never share this code with anyone.</p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
            <p style="font-size: 12px; color: #94a3b8; text-align: center;">If you did not initiate this request, please ignore this email.</p>
          </div>
        `
      };

      await transporter.sendMail(mailOptions);
      console.log(`[OTP_DELIVERY] Provider: SMTP | Status: SUBMITTED | Purpose: ${safePurpose}`);
      return true;
    } catch (err) {
      const errorCategory = classifySmtpError(err);
      console.error(`[OTP_DELIVERY] Provider: SMTP | Status: FAILED | Purpose: ${safePurpose} | Category: ${errorCategory}`);
    }
  }

  if (shouldLogDevOtp(process.env)) {
    console.log(`[DEV_OTP_ONLY] Purpose: ${safePurpose} | OTP Code: ${otp}`);
  } else if (process.env.NODE_ENV !== 'test') {
    console.warn(`[OTP_DELIVERY] Provider: NONE | Status: NOT_DELIVERED | Purpose: ${safePurpose}`);
  }

  return false;
}

/**
 * Creates a new 2-Phase OTP challenge.
 */
async function createChallenge({ identifier, purpose, pendingUserData = null, userId = null }) {
  const challengeId = crypto.randomUUID();
  const rawOtp = generateOTP();
  const otpDigest = hashOTP(rawOtp, challengeId);

  const now = Date.now();
  const expiresAt = new Date(now + OTP_CONFIG.EXPIRATION_MINUTES * 60 * 1000);
  const resendAvailableAt = new Date(now + OTP_CONFIG.RESEND_COOLDOWN_SECONDS * 1000);

  // Invalidate any active previous challenges for this identifier & purpose
  await OTPChallenge.updateMany(
    { identifier: identifier.toLowerCase(), purpose, isConsumed: false },
    { $set: { isConsumed: true } }
  );

  const challenge = new OTPChallenge({
    challengeId,
    identifier: identifier.toLowerCase(),
    otpHash: otpDigest,
    purpose,
    pendingUserData,
    userId,
    failedAttempts: 0,
    maxAttempts: OTP_CONFIG.MAX_ATTEMPTS,
    resendAvailableAt,
    expiresAt,
    isVerified: false,
    isConsumed: false
  });

  await challenge.save();
  const emailSent = await sendOTP(identifier, rawOtp, purpose);

  return {
    challengeId,
    expiresAt,
    resendAvailableAt,
    emailSent,
    devOtp: shouldExposeDevOtp(process.env) ? rawOtp : undefined
  };
}

/**
 * Verifies an OTP against a challenge with strict purpose isolation & automatic session sync.
 */
async function verifyOTP(challengeId, submittedOtp, expectedPurpose = null) {
  const cleanOtp = String(submittedOtp || '').trim().replace(/\s+/g, '');
  const cleanChallengeId = String(challengeId || '').trim();

  if (!cleanChallengeId || !cleanOtp) {
    return { success: false, code: 'INVALID_INPUT', message: 'Challenge ID and 6-digit OTP code are required.' };
  }

  // Primary lookup: find active challenge by ID
  let challenge = await OTPChallenge.findOne({ challengeId: cleanChallengeId, isConsumed: false });

  // Fallback lookup: if challenge ID was superseded by resend, find latest active challenge for same identifier
  if (!challenge) {
    const previousRecord = await OTPChallenge.findOne({ challengeId: cleanChallengeId });
    if (previousRecord && previousRecord.identifier) {
      challenge = await OTPChallenge.findOne({
        identifier: previousRecord.identifier,
        isConsumed: false
      }).sort({ createdAt: -1 });
    }
  }

  if (!challenge) {
    return { success: false, code: 'INVALID_CHALLENGE', message: 'OTP session expired or already verified. Please request a new code.' };
  }

  // Enforce Purpose Isolation
  if (expectedPurpose) {
    const isPurposeMatch = challenge.purpose === expectedPurpose || 
      (expectedPurpose === 'EMAIL_VERIFICATION' && challenge.purpose === 'REGISTRATION') ||
      (expectedPurpose === 'REGISTRATION' && challenge.purpose === 'EMAIL_VERIFICATION');

    if (!isPurposeMatch) {
      return { success: false, code: 'INVALID_CHALLENGE', message: 'OTP challenge purpose mismatch.' };
    }
  }

  // Check Expiration
  if (new Date() > new Date(challenge.expiresAt)) {
    challenge.isConsumed = true;
    await challenge.save();
    return { success: false, code: 'OTP_EXPIRED', message: 'OTP has expired (5 minutes limit). Please request a new OTP.' };
  }

  // Check Lockout / Max Attempts
  if (challenge.failedAttempts >= challenge.maxAttempts) {
    challenge.isConsumed = true;
    await challenge.save();
    return { success: false, code: 'OTP_LOCKED', message: 'Maximum OTP verification attempts exceeded. Please request a new OTP.' };
  }

  // Constant-time Hash Comparison using actual challenge context
  const submittedHash = hashOTP(cleanOtp, challenge.challengeId);
  const hashBuffer = Buffer.from(challenge.otpHash, 'hex');
  const submittedBuffer = Buffer.from(submittedHash, 'hex');

  const isMatch = hashBuffer.length === submittedBuffer.length &&
                  crypto.timingSafeEqual(hashBuffer, submittedBuffer);

  if (!isMatch) {
    challenge.failedAttempts += 1;
    if (challenge.failedAttempts >= challenge.maxAttempts) {
      challenge.isConsumed = true;
    }
    await challenge.save();

    const remaining = challenge.maxAttempts - challenge.failedAttempts;
    return {
      success: false,
      code: 'INCORRECT_OTP',
      message: remaining > 0 ? `Incorrect OTP code. ${remaining} attempts remaining.` : 'Maximum attempts exceeded. OTP session locked.',
      attemptsRemaining: Math.max(0, remaining)
    };
  }

  // OTP Verification Success -> Mark Verified & Consumed
  challenge.isVerified = true;
  challenge.isConsumed = true;
  await challenge.save();

  return {
    success: true,
    challenge
  };
}

/**
 * Resends a new OTP for an existing active challenge, enforcing a 60-second cooldown limit.
 */
async function resendOTP(challengeId) {
  const cleanChallengeId = String(challengeId || '').trim();
  if (!cleanChallengeId) {
    return { success: false, code: 'INVALID_INPUT', message: 'Challenge ID is required.' };
  }

  let existingChallenge = await OTPChallenge.findOne({ challengeId: cleanChallengeId, isConsumed: false });
  if (!existingChallenge) {
    existingChallenge = await OTPChallenge.findOne({ challengeId: cleanChallengeId }).sort({ createdAt: -1 });
  }

  if (!existingChallenge) {
    return { success: false, code: 'INVALID_CHALLENGE', message: 'OTP challenge not found or expired.' };
  }

  if (new Date() < new Date(existingChallenge.resendAvailableAt)) {
    const secondsRemaining = Math.ceil((new Date(existingChallenge.resendAvailableAt) - new Date()) / 1000);
    return {
      success: false,
      code: 'RESEND_COOLDOWN',
      message: `Please wait ${secondsRemaining} seconds before requesting another OTP.`
    };
  }

  return createChallenge({
    identifier: existingChallenge.identifier,
    purpose: existingChallenge.purpose,
    pendingUserData: existingChallenge.pendingUserData,
    userId: existingChallenge.userId
  });
}

module.exports = {
  generateOTP,
  hashOTP,
  sendOTP,
  createChallenge,
  verifyOTP,
  resendOTP,
  shouldLogDevOtp,
  shouldExposeDevOtp,
  classifySmtpError
};
