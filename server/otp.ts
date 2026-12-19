import crypto from 'crypto';
import nodemailer from 'nodemailer';

export type OtpPurpose = 'signup' | 'reset_password';

interface OtpChallengePayload {
  id: string;
  email: string;
  purpose: OtpPurpose;
  exp: number;
  hash: string;
}

interface VerifiedReceiptPayload {
  email: string;
  purpose: OtpPurpose;
  exp: number;
  nonce: string;
}

interface ChallengeTrack {
  attempts: number;
  used: boolean;
  exp: number;
}

interface SendRateTrack {
  lastSentAt: number;
  windowStart: number;
  count: number;
}

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 8;
const MAX_VERIFY_ATTEMPTS = 5;

const FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

const challengeTracker = new Map<string, ChallengeTrack>();
const sendRateTracker = new Map<string, SendRateTrack>();

function getSigningSecret(): string {
  const envSecret =
    process.env.OTP_SECRET?.trim() || process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : FALLBACK_SECRET;
}

function pruneTrackers(now: number): void {
  for (const [key, entry] of challengeTracker.entries()) {
    if (entry.exp < now) challengeTracker.delete(key);
  }
  for (const [key, entry] of sendRateTracker.entries()) {
    if (now - entry.windowStart > RATE_WINDOW_MS) sendRateTracker.delete(key);
  }
}

function signData(data: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(data)
    .digest('base64url');
}

function hashOtpCode(
  challengeId: string,
  email: string,
  purpose: OtpPurpose,
  code: string
): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${challengeId}:${email}:${purpose}:${code}`)
    .digest('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  return (
    email.length >= 5 &&
    email.length <= 200 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

export function isValidOtpPurpose(raw: string): raw is OtpPurpose {
  return raw === 'signup' || raw === 'reset_password';
}

export function isSmtpConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasBrevo = Boolean(
    process.env.BREVO_API_KEY?.trim() &&
      (process.env.SMTP_FROM_EMAIL?.trim() || process.env.SMTP_USER?.trim())
  );
  const hasSmtp = Boolean(
    process.env.SMTP_USER?.trim() &&
      process.env.SMTP_APP_PASSWORD?.replace(/\s+/g, '')
  );
  return hasResend || hasBrevo || hasSmtp;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function purposeCopy(purpose: OtpPurpose): {
  subject: string;
  heading: string;
  actionPhrase: string;
  securityNote: string;
} {
  if (purpose === 'signup') {
    return {
      subject: 'Swift MM — Account verification code',
      heading: 'Account verification code',
      actionPhrase: 'complete your sign up',
      securityNote:
        "If you didn't request this verification code, you can safely ignore this email.",
    };
  }
  return {
    subject: 'Swift MM — Login & password recovery code',
    heading: 'Password verification code',
    actionPhrase: 'verify your recovery request',
    securityNote:
      "If this wasn't you, we recommend changing your password immediately.",
  };
}

export async function sendEmailOtp(
  rawEmail: string,
  purpose: OtpPurpose,
  rawUsername?: string
): Promise<{
  challengeToken: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmailAddress(email)) {
    throw new Error('Please enter a valid email address.');
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';
  const brevoApiKey = process.env.BREVO_API_KEY?.trim() || '';
  const smtpUser =
    process.env.SMTP_FROM_EMAIL?.trim() || process.env.SMTP_USER?.trim() || '';
  const smtpLoginUser = process.env.SMTP_USER?.trim() || '';
  const smtpPass = (process.env.SMTP_APP_PASSWORD || '').replace(/\s+/g, '');
  const fromName = (process.env.SMTP_FROM_NAME?.trim() || 'Swift MM').replace(
    /["\r\n]/g,
    ''
  );
  const supportEmail = smtpUser || 'support@swiftmm.xyz';

  const hasHttpMail =
    Boolean(resendApiKey) || Boolean(brevoApiKey && smtpUser);
  const hasSmtp = Boolean(smtpLoginUser && smtpPass);

  if (!hasHttpMail && !hasSmtp) {
    const err = new Error(
      'OTP email delivery is not configured yet. Set BREVO_API_KEY / RESEND_API_KEY (recommended on Render) or SMTP_USER & SMTP_APP_PASSWORD.'
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const now = Date.now();
  pruneTrackers(now);

  const rateKey = `${purpose}:${email}`;
  const rate = sendRateTracker.get(rateKey);
  if (rate) {
    if (now - rate.lastSentAt < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil(
        (RESEND_COOLDOWN_MS - (now - rate.lastSentAt)) / 1000
      );
      const err = new Error(
        `Please wait ${waitSec}s before requesting another code.`
      );
      (err as Error & { statusCode?: number }).statusCode = 429;
      throw err;
    }
    if (
      now - rate.windowStart <= RATE_WINDOW_MS &&
      rate.count >= MAX_SENDS_PER_WINDOW
    ) {
      const err = new Error(
        'Too many OTP requests for this email. Please wait 15 minutes.'
      );
      (err as Error & { statusCode?: number }).statusCode = 429;
      throw err;
    }
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const challengeId = crypto.randomBytes(12).toString('hex');
  const exp = now + OTP_TTL_MS;

  const payload: OtpChallengePayload = {
    id: challengeId,
    email,
    purpose,
    exp,
    hash: hashOtpCode(challengeId, email, purpose, code),
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = signData(encoded);
  const challengeToken = `${encoded}.${sig}`;

  const copy = purposeCopy(purpose);
  const cleanUser =
    rawUsername?.trim().replace(/^@/, '').slice(0, 32) ||
    email.split('@')[0]?.slice(0, 32) ||
    'there';
  const spacedCode = code.split('').join(' ');

  const html = `
    <div style="background:#f9fafb;padding:36px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;">
        <tr>
          <td style="padding:36px 40px;">
            <h1 style="margin:0 0 14px 0;font-size:24px;font-weight:700;line-height:1.25;color:#111827;letter-spacing:-0.02em;">
              ${escapeHtml(copy.heading)}
            </h1>

            <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#111827;">
              Hi <strong>${escapeHtml(cleanUser)}</strong>,
            </p>

            <p style="margin:0 0 26px 0;font-size:15px;line-height:1.6;color:#374151;">
              Use this one-time password (OTP) to ${escapeHtml(copy.actionPhrase)}. This code expires in 10 minutes.
            </p>

            <div style="text-align:center;margin:24px 0 28px 0;">
              <div style="display:inline-block;background:#f5f7f8;border:1px solid #e5e7eb;border-radius:10px;padding:18px 28px;">
                <span style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:26px;font-weight:700;letter-spacing:0.16em;color:#111827;white-space:nowrap;">
                  ${spacedCode}
                </span>
              </div>
            </div>

            <p style="margin:0 0 24px 0;font-size:13px;line-height:1.5;color:#9ca3af;">
              ${escapeHtml(copy.securityNote)}
            </p>

            <p style="margin:0;font-size:13px;line-height:1.5;color:#9ca3af;">
              Need help? <a href="mailto:${escapeHtml(supportEmail)}" style="color:#6b7280;text-decoration:underline;">${escapeHtml(supportEmail)}</a>
            </p>
          </td>
        </tr>
      </table>
    </div>
  `;

  const senderEmail =
    smtpUser || (resendApiKey ? 'onboarding@resend.dev' : '');
  const textBody = `Hi ${cleanUser},\n\nUse this one-time password (OTP) to ${copy.actionPhrase}. This code expires in 10 minutes.\n\n${spacedCode}\n\n${copy.securityNote}\n\nNeed help? ${supportEmail}`;
  const mailOptions = {
    from: `"${fromName}" <${senderEmail}>`,
    to: email,
    subject: copy.subject,
    text: textBody,
    html,
  };

  let lastSmtpErr: unknown = null;
  let sent = false;

  if (resendApiKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${fromName} <${senderEmail}>`,
          to: [email],
          subject: copy.subject,
          html,
          text: textBody,
        }),
      });
      if (!resp.ok) {
        const detail = await resp.text().catch(() => '');
        throw new Error(detail || `Resend returned HTTP ${resp.status}`);
      }
      sent = true;
    } catch (apiErr) {
      lastSmtpErr = apiErr;
    }
  } else if (brevoApiKey && senderEmail) {
    try {
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: fromName, email: senderEmail },
          to: [{ email }],
          subject: copy.subject,
          htmlContent: html,
          textContent: textBody,
        }),
      });
      if (!resp.ok) {
        const detail = await resp.text().catch(() => '');
        throw new Error(detail || `Brevo returned HTTP ${resp.status}`);
      }
      sent = true;
    } catch (apiErr) {
      lastSmtpErr = apiErr;
    }
  }

  if (!sent && hasSmtp) {
    const customHost = process.env.SMTP_HOST?.trim();
    const customPortRaw = Number(process.env.SMTP_PORT);
    const customPort =
      Number.isFinite(customPortRaw) && customPortRaw > 0 ? customPortRaw : 587;

    const smtpConfigs = customHost
      ? [
          {
            host: customHost,
            port: customPort,
            secure: customPort === 465,
            ...(customPort === 587 ? { requireTLS: true } : {}),
          },
        ]
      : [
          { host: 'smtp.gmail.com', port: 465, secure: true },
          { host: 'smtp.gmail.com', port: 587, secure: false, requireTLS: true },
        ];

    for (const cfg of smtpConfigs) {
      try {
        const transporter = nodemailer.createTransport({
          ...cfg,
          connectionTimeout: 8000,
          greetingTimeout: 8000,
          socketTimeout: 10000,
          auth: {
            user: smtpLoginUser,
            pass: smtpPass,
          },
        });
        await transporter.sendMail(mailOptions);
        sent = true;
        break;
      } catch (smtpErr) {
        lastSmtpErr = smtpErr;
        const errCode = (smtpErr as { code?: string })?.code || '';
        if (errCode === 'EAUTH') {
          break;
        }
      }
    }
  }

  if (!sent) {
    const customHost = process.env.SMTP_HOST?.trim();
    const errCode = (lastSmtpErr as { code?: string })?.code || '';
    const friendly = hasHttpMail
      ? lastSmtpErr instanceof Error
        ? `Email API delivery failed: ${lastSmtpErr.message}`
        : 'Email API delivery failed. Verify your RESEND_API_KEY or BREVO_API_KEY.'
      : errCode === 'EAUTH'
        ? customHost
          ? 'SMTP login was rejected. Verify SMTP_USER and SMTP_APP_PASSWORD.'
          : 'Gmail SMTP login was rejected. Verify SMTP_USER and make sure SMTP_APP_PASSWORD is a 16-character Google App Password (not your regular Gmail password).'
        : `Unable to reach ${customHost || 'Gmail SMTP'} to deliver the verification code. Note: Render Free tier blocks outbound SMTP ports (465/587) — use BREVO_API_KEY or RESEND_API_KEY instead.`;
    const err = new Error(friendly);
    (err as Error & { statusCode?: number }).statusCode = 502;
    throw err;
  }

  challengeTracker.set(challengeId, {
    attempts: 0,
    used: false,
    exp,
  });

  if (!rate || now - rate.windowStart > RATE_WINDOW_MS) {
    sendRateTracker.set(rateKey, {
      lastSentAt: now,
      windowStart: now,
      count: 1,
    });
  } else {
    sendRateTracker.set(rateKey, {
      lastSentAt: now,
      windowStart: rate.windowStart,
      count: rate.count + 1,
    });
  }

  return {
    challengeToken,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    resendCooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
  };
}

export function verifyEmailOtp(params: {
  email: string;
  purpose: OtpPurpose;
  code: string;
  challengeToken: string;
}): { verificationToken: string; expiresAt: number } {
  const email = normalizeEmail(params.email);
  const code = params.code.trim().replace(/\s+/g, '');
  const parts = params.challengeToken.split('.');
  if (parts.length !== 2) {
    throw new Error('Invalid verification challenge. Please request a new code.');
  }

  const [encoded, sig] = parts;
  const expectedSig = signData(encoded);
  if (!safeEqualStrings(sig, expectedSig)) {
    throw new Error('Verification challenge signature is invalid.');
  }

  let payload: OtpChallengePayload;
  try {
    payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as OtpChallengePayload;
  } catch {
    throw new Error('Malformed verification challenge.');
  }

  const now = Date.now();
  pruneTrackers(now);

  if (payload.email !== email || payload.purpose !== params.purpose) {
    throw new Error('This OTP code does not match the current email or flow.');
  }
  if (now > payload.exp) {
    throw new Error('This OTP code has expired. Please request a new 6-digit code.');
  }
  if (!/^\d{6}$/.test(code)) {
    throw new Error('Enter the 6-digit numeric code from your email.');
  }

  const track = challengeTracker.get(payload.id) ?? {
    attempts: 0,
    used: false,
    exp: payload.exp,
  };
  if (track.used) {
    throw new Error('This OTP code has already been used. Request a new code.');
  }
  if (track.attempts >= MAX_VERIFY_ATTEMPTS) {
    throw new Error(
      'Too many incorrect OTP attempts. Please request a fresh 6-digit code.'
    );
  }

  const candidateHash = hashOtpCode(payload.id, email, params.purpose, code);
  if (!safeEqualStrings(candidateHash, payload.hash)) {
    track.attempts += 1;
    challengeTracker.set(payload.id, track);
    const remaining = Math.max(0, MAX_VERIFY_ATTEMPTS - track.attempts);
    throw new Error(
      remaining > 0
        ? `Incorrect 6-digit code. ${remaining} attempt${remaining === 1 ? '' : 's'} left.`
        : 'Too many incorrect attempts. Please request a new code.'
    );
  }

  track.used = true;
  challengeTracker.set(payload.id, track);

  const receiptExp = now + 15 * 60 * 1000;
  const receipt: VerifiedReceiptPayload = {
    email,
    purpose: params.purpose,
    exp: receiptExp,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encodedReceipt = Buffer.from(
    JSON.stringify(receipt),
    'utf8'
  ).toString('base64url');
  const receiptSig = signData(encodedReceipt);

  return {
    verificationToken: `${encodedReceipt}.${receiptSig}`,
    expiresAt: receiptExp,
  };
}
