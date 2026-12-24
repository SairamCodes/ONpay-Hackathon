import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { pool, query } from '../config/db.js';
import { config } from '../config/env.js';
import { createApp } from '../index.js';
import { sendOtpEmail } from '../services/brevoService.js';

describe('Brevo Transactional Email Service (Mocked)', () => {
  it('sends OTP email with expected Brevo endpoint, headers, sender, and content', async () => {
    let capturedUrl = null;
    let capturedOptions = null;

    const mockFetch = async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return new Response(JSON.stringify({ messageId: '<mock-msg-id@brevo.test>' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    };

    const result = await sendOtpEmail(
      {
        toEmail: 'student@campus.edu',
        otp: '654321',
        expiresInMinutes: 10,
      },
      {
        apiKey: 'xkeysib-mock-test-key',
        senderEmail: 'no-reply@onpays.app',
        senderName: 'ONPay Campus Exchange',
        fetchImpl: mockFetch,
      }
    );

    assert.equal(result, true);
    assert.equal(capturedUrl, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(capturedOptions.method, 'POST');
    assert.equal(capturedOptions.headers['api-key'], 'xkeysib-mock-test-key');
    assert.equal(capturedOptions.headers['content-type'], 'application/json');
    assert.equal(capturedOptions.headers.accept, 'application/json');

    const body = JSON.parse(capturedOptions.body);
    assert.deepEqual(body.sender, {
      name: 'ONPay Campus Exchange',
      email: 'no-reply@onpays.app',
    });
    assert.deepEqual(body.to, [{ email: 'student@campus.edu' }]);
    assert.equal(body.subject, 'Your ONPay verification code: 654321');
    assert.ok(body.textContent.includes('654321'));
    assert.ok(body.textContent.includes('10 minutes'));
    assert.ok(body.htmlContent.includes('654321'));
    assert.ok(body.htmlContent.includes('Verify your ONPay email'));
  });

  it('throws configuration error when Brevo credentials or sender email are missing or invalid', async () => {
    let fetchCalled = false;
    const mockFetch = async () => {
      fetchCalled = true;
      return new Response('{}', { status: 201 });
    };

    await assert.rejects(
      () =>
        sendOtpEmail(
          { toEmail: 'student@campus.edu', otp: '111111' },
          { apiKey: '', senderEmail: 'no-reply@onpays.app', fetchImpl: mockFetch }
        ),
      /missing Brevo credentials/i
    );

    await assert.rejects(
      () =>
        sendOtpEmail(
          { toEmail: 'student@campus.edu', otp: '111111' },
          { apiKey: 'xkeysib-mock', senderEmail: '', fetchImpl: mockFetch }
        ),
      /missing Brevo credentials/i
    );

    await assert.rejects(
      () =>
        sendOtpEmail(
          { toEmail: 'student@campus.edu', otp: '111111' },
          { apiKey: 'xkeysib-mock', senderEmail: 'not-an-email', fetchImpl: mockFetch }
        ),
      /invalid Brevo sender email/i
    );

    assert.equal(fetchCalled, false);
  });

  it('handles invalid API key (401) and provider errors (500) without leaking secrets', async () => {
    const secretKey = 'xkeysib-super-secret-mock-key';

    const unauthorizedFetch = async () =>
      new Response(JSON.stringify({ code: 'unauthorized', message: 'Key not found' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      });

    await assert.rejects(
      () =>
        sendOtpEmail(
          { toEmail: 'student@campus.edu', otp: '222222' },
          { apiKey: secretKey, senderEmail: 'no-reply@onpays.app', fetchImpl: unauthorizedFetch }
        ),
      (err) => {
        assert.match(err.message, /Brevo delivery failed \(401\)/);
        assert.ok(!err.message.includes(secretKey), 'Error message must not leak API key');
        return true;
      }
    );

    const serverErrorFetch = async () =>
      new Response('Internal provider error', { status: 500 });

    await assert.rejects(
      () =>
        sendOtpEmail(
          { toEmail: 'student@campus.edu', otp: '222222' },
          { apiKey: secretKey, senderEmail: 'no-reply@onpays.app', fetchImpl: serverErrorFetch }
        ),
      /Brevo delivery failed \(500\): Internal provider error/
    );
  });

  it('handles network failures and request timeouts cleanly', async () => {
    const networkFailureFetch = async () => {
      throw new TypeError('fetch failed');
    };

    await assert.rejects(
      () =>
        sendOtpEmail(
          { toEmail: 'student@campus.edu', otp: '333333' },
          { apiKey: 'xkeysib-mock', senderEmail: 'no-reply@onpays.app', fetchImpl: networkFailureFetch }
        ),
      /Brevo network request failed: fetch failed/
    );

    const hangingFetch = (_url, options) =>
      new Promise((_resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          const abortErr = new Error('The operation was aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });

    await assert.rejects(
      () =>
        sendOtpEmail(
          { toEmail: 'student@campus.edu', otp: '333333' },
          {
            apiKey: 'xkeysib-mock',
            senderEmail: 'no-reply@onpays.app',
            fetchImpl: hangingFetch,
            timeoutMs: 30,
          }
        ),
      /Brevo delivery timed out after 30ms/
    );
  });
});

describe('Auth OTP Flow with Mocked Brevo Delivery', () => {
  let server;
  let baseUrl;
  let originalFetch;
  const suffix = crypto.randomBytes(4).toString('hex');
  const testEmail = `brevo_otp_${suffix}@campus.edu`;
  const failEmail = `brevo_fail_${suffix}@campus.edu`;
  const createdUserIds = [];

  before(async () => {
    originalFetch = globalThis.fetch;
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    globalThis.fetch = originalFetch;
    try {
      if (createdUserIds.length > 0) {
        await query(`DELETE FROM sessions WHERE user_id = ANY($1::text[])`, [createdUserIds]);
        await query(`DELETE FROM users WHERE id = ANY($1::text[])`, [createdUserIds]);
      }
      await query(`DELETE FROM email_otps WHERE email = ANY($1::text[])`, [
        [testEmail, failEmail],
      ]);
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await pool.end();
    }
  });

  it('preserves OTP generation, expiry, cooldown, and verification via mocked Brevo API', async () => {
    let capturedOtp = null;
    let brevoCalls = 0;

    globalThis.fetch = async (url, options) => {
      if (String(url) === 'https://api.brevo.com/v3/smtp/email') {
        brevoCalls += 1;
        const payload = JSON.parse(options.body);
        const match = payload.subject.match(/(\d{6})/);
        capturedOtp = match ? match[1] : null;
        return new Response(JSON.stringify({ messageId: '<mock-otp-1@brevo.test>' }), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        });
      }
      return originalFetch(url, options);
    };

    const reqRes = await originalFetch(`${baseUrl}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail }),
    });
    const reqData = await reqRes.json();

    assert.equal(reqRes.status, 200);
    assert.equal(brevoCalls, 1);
    assert.equal(reqData.expiresInSeconds, 600);
    assert.equal(reqData.cooldownSeconds, 30);
    assert.match(capturedOtp, /^\d{6}$/);

    // Resend within cooldown must still be blocked (30s cooldown preserved)
    const cooldownRes = await originalFetch(`${baseUrl}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail }),
    });
    assert.equal(cooldownRes.status, 429);

    // Verify captured OTP
    const verifyRes = await originalFetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, otp: capturedOtp }),
    });
    const verifyData = await verifyRes.json();

    assert.equal(verifyRes.status, 200);
    assert.equal(verifyData.user.email, testEmail);
    const setCookie = verifyRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes(`${config.sessionCookieName}=`));
    createdUserIds.push(verifyData.user.id);
  });

  it('invalidates generated OTP and returns 502 if Brevo delivery fails', async () => {
    let capturedOtp = null;

    globalThis.fetch = async (url, options) => {
      if (String(url) === 'https://api.brevo.com/v3/smtp/email') {
        const payload = JSON.parse(options.body);
        const match = payload.subject.match(/(\d{6})/);
        capturedOtp = match ? match[1] : null;
        return new Response(JSON.stringify({ message: 'Unauthorized' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        });
      }
      return originalFetch(url, options);
    };

    const reqRes = await originalFetch(`${baseUrl}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: failEmail }),
    });
    assert.equal(reqRes.status, 502);
    assert.match(capturedOtp, /^\d{6}$/);

    // Because delivery failed, the OTP was marked used and cannot be verified
    const verifyRes = await originalFetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: failEmail, otp: capturedOtp }),
    });
    assert.equal(verifyRes.status, 400);
  });
});
