import { config } from '../config/env.js';

export async function sendOtpEmail({ toEmail, otp, expiresInMinutes = 10 }) {
  if (!config.mailjetApiKey || !config.mailjetSecretKey || !config.mailjetSenderEmail) {
    throw new Error(
      'Email OTP delivery is not configured (missing Mailjet credentials).'
    );
  }

  const credentials = Buffer.from(
    `${config.mailjetApiKey}:${config.mailjetSecretKey}`,
    'utf8'
  ).toString('base64');

  const payload = {
    Messages: [
      {
        From: {
          Email: config.mailjetSenderEmail,
          Name: config.mailjetSenderName,
        },
        To: [
          {
            Email: toEmail,
          },
        ],
        Subject: `Your ONPay verification code: ${otp}`,
        TextPart: [
          `Your ONPay campus exchange verification code is: ${otp}`,
          '',
          `This code expires in ${expiresInMinutes} minutes.`,
          'If you did not request this code, you can safely ignore this email.',
        ].join('\n'),
        HTMLPart: `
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
      },
    ],
  };

  const response = await fetch('https://api.mailjet.com/v3.1/send', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    throw new Error(
      `Mailjet delivery failed (${response.status}): ${bodyText.slice(0, 200) || 'Unknown error'}`
    );
  }

  const data = await response.json().catch(() => ({}));
  const firstStatus = data?.Messages?.[0]?.Status;
  if (firstStatus && firstStatus !== 'success') {
    throw new Error(`Mailjet reported non-success status: ${firstStatus}`);
  }

  return true;
}
