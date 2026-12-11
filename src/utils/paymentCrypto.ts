import crypto from 'node:crypto';

// Ephemeral in-memory fallback secret for sandbox checkout signature verification when RAZORPAY_KEY_SECRET is unset
const EPHEMERAL_SANDBOX_SECRET = crypto.randomBytes(32).toString('hex');

export function getRazorpayRuntimeConfig() {
  const keyId = process.env['RAZORPAY_KEY_ID']?.trim() || '';
  const keySecret = process.env['RAZORPAY_KEY_SECRET']?.trim() || '';
  const webhookSecret = process.env['RAZORPAY_WEBHOOK_SECRET']?.trim() || '';
  const isLiveConfigured = Boolean(keyId && keySecret);

  return {
    keyId: isLiveConfigured ? keyId : 'rzp_test_ztransit_sandbox',
    keySecret: isLiveConfigured ? keySecret : EPHEMERAL_SANDBOX_SECRET,
    webhookSecret: webhookSecret || EPHEMERAL_SANDBOX_SECRET,
    mode: isLiveConfigured ? ('razorpay_configured' as const) : ('sandbox' as const),
  };
}

export function generateRazorpaySignature(
  orderId: string,
  paymentId: string,
  secret: string,
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string,
): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = generateRazorpaySignature(orderId, paymentId, secret);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string,
): boolean {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function generatePnr(operatorCode: string): string {
  const cleanPrefix = operatorCode.replace(/[^A-Z]/gi, '').slice(0, 3).toUpperCase() || 'ZTR';
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ZT-${cleanPrefix}-${rand}`;
}

export function generateGuestAccessToken(): string {
  return crypto.randomBytes(24).toString('hex');
}
