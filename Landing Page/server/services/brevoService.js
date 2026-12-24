import { config } from '../config/env.js';

const BREVO_SMTP_EMAIL_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Send a 6-digit OTP email via Brevo's Transactional Email API.
 * Preserves the existing sendOtpEmail({ toEmail, otp, expiresInMinutes }) contract.
 */
export async function sendOtpEmail(
  { toEmail, otp, expiresInMinutes = 10 },
  options = {}
) {
  const apiKey = (options.apiKey ?? config.brevoApiKey ?? '').trim();
  const senderEmail = (options.senderEmail ?? config.brevoSenderEmail ?? '').trim();
  const senderName =
    (options.senderName ?? config.brevoSenderName ?? 'ONPay Campus Exchange').trim() ||
    'ONPay Campus Exchange';
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? config.brevoTimeoutMs ?? 10000;

  if (!apiKey || !senderEmail) {
    throw new Error(
      'Email OTP delivery is not configured (missing Brevo credentials).'
    );
  }

  if (!EMAIL_FORMAT_REGEX.test(senderEmail)) {
    throw new Error(
      'Email OTP delivery is not configured (invalid Brevo sender email).'
    );
  }

  if (!toEmail || !EMAIL_FORMAT_REGEX.test(String(toEmail).trim())) {
    throw new Error('Invalid recipient email address.');
  }

  const recipientEmail = String(toEmail).trim();

  const payload = {
    sender: {
      name: senderName,
      email: senderEmail,
    },
    to: [
      {
        email: recipientEmail,
      },
    ],
    subject: `Your ONPay verification code: ${otp}`,
    textContent: [
      `Your ONPay campus exchange verification code is: ${otp}`,
      '',
      `This code expires in ${expiresInMinutes} minutes.`,
      'If you did not request this code, you can safely ignore this email.',
    ].join('\n'),
    htmlContent: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #F4F8FF; border-radius: 16px;">
            <h2 style="color: #172B4D; margin: 0 0 8px;">Verify your ONPay email</h2>
            <p style="color: #475569; font-size: 14px; line-height: 1.5; margin: 0 0 20px;">
              Use the 6-digit verification code below to sign in to ONPay. This code expires in ${expiresInMinutes} minutes.
            </p>
            <div style="background: #FFFFFF; border: 1px solid #DCEBFF; border-radius: 12px; padding: 16px; text-align: center; font-size: 28px; font-weight: 800; letter-spacing: 8px; color: #2563EB;">
              ${otp}
            </div>
            <p style="color: #718096; font-size: 12px; margin: 20px 0 0;">
              ONPay is a peer-to-peer cash-to-digital exchange coordination platform for students. Never share your verification code with anyone.
            </p>
          </div>
        `,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(BREVO_SMTP_EMAIL_ENDPOINT, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
      throw new Error(`Brevo delivery timed out after ${timeoutMs}ms`);
    }
    throw new Error(`Brevo network request failed: ${err?.message || 'Unknown error'}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    throw new Error(
      `Brevo delivery failed (${response.status}): ${bodyText.slice(0, 200) || 'Unknown error'}`
    );
  }

  await response.json().catch(() => ({}));
  return true;
}
