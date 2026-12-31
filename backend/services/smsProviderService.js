/**
 * SMS Provider Integration Boundary (Phase 11.2A).
 *
 * MediFORM does NOT currently bundle or implement a live carrier SMS SDK (e.g. Twilio).
 * This module accurately reports provider capability and prevents any unimplemented,
 * simulated, or native-URI handoff flow from claiming server-side SMS submission or delivery.
 */

const SMS_DELIVERY_STATUS = Object.freeze({
  NOT_CONFIGURED: 'SMS_NOT_CONFIGURED',
  PROVIDER_UNAVAILABLE: 'SMS_PROVIDER_UNAVAILABLE',
  SIMULATED: 'SMS_SIMULATED',
  SUBMISSION_PENDING: 'SMS_SUBMISSION_PENDING'
});

/**
 * Inspects environment configuration and reports truthful server-side SMS capability.
 * Never returns credential values.
 */
function getSmsProviderStatus(env = process.env) {
  const hasTwilioConfig = Boolean(
    (env.TWILIO_ACCOUNT_SID && String(env.TWILIO_ACCOUNT_SID).trim()) ||
    (env.TWILIO_AUTH_TOKEN && String(env.TWILIO_AUTH_TOKEN).trim()) ||
    (env.TWILIO_FROM_NUMBER && String(env.TWILIO_FROM_NUMBER).trim())
  );

  let sdkInstalled = false;
  try {
    require.resolve('twilio');
    sdkInstalled = true;
  } catch (_) {
    sdkInstalled = false;
  }

  if (hasTwilioConfig && !sdkInstalled) {
    return {
      providerConfigured: false,
      providerName: 'TWILIO_NOT_IMPLEMENTED',
      sdkInstalled: false,
      deliverySupported: false,
      gatewayMode: SMS_DELIVERY_STATUS.PROVIDER_UNAVAILABLE,
      reason: 'TWILIO_CREDENTIALS_PRESENT_BUT_SDK_NOT_IMPLEMENTED'
    };
  }

  if (hasTwilioConfig && sdkInstalled) {
    // Even if a package were added later, an explicit verified adapter is required before claiming delivery.
    return {
      providerConfigured: false,
      providerName: 'TWILIO_ADAPTER_MISSING',
      sdkInstalled: true,
      deliverySupported: false,
      gatewayMode: SMS_DELIVERY_STATUS.PROVIDER_UNAVAILABLE,
      reason: 'PROVIDER_ADAPTER_NOT_IMPLEMENTED'
    };
  }

  return {
    providerConfigured: false,
    providerName: 'NONE',
    sdkInstalled: false,
    deliverySupported: false,
    gatewayMode: SMS_DELIVERY_STATUS.NOT_CONFIGURED,
    reason: 'NO_SMS_PROVIDER_CONFIGURED'
  };
}

/**
 * Placeholder submission boundary for future carrier SMS integration.
 * Always distinguishes local preparation / in-app notice from provider acceptance and delivery.
 * Never fabricates DELIVERED or SENT status and never logs raw message bodies or phone numbers.
 */
async function submitSms({ recipientPhone = '', messageBody = '', idempotencyKey = null } = {}, env = process.env) {
  const status = getSmsProviderStatus(env);
  const hasDestination = Boolean(String(recipientPhone || '').trim());
  const hasBody = Boolean(String(messageBody || '').trim());

  if (!hasDestination || !hasBody) {
    return {
      accepted: false,
      submittedToCarrier: false,
      delivered: false,
      deliveryStatus: status.gatewayMode,
      gatewayMode: status.gatewayMode,
      providerName: status.providerName,
      idempotencyKey,
      reason: !hasDestination ? 'MISSING_DESTINATION_NUMBER' : 'EMPTY_MESSAGE_BODY'
    };
  }

  return {
    accepted: false,
    submittedToCarrier: false,
    delivered: false,
    deliveryStatus: status.gatewayMode,
    gatewayMode: status.gatewayMode,
    providerName: status.providerName,
    idempotencyKey,
    reason: status.reason
  };
}

module.exports = {
  SMS_DELIVERY_STATUS,
  getSmsProviderStatus,
  submitSms
};
