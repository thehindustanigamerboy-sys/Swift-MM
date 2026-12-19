import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import path from 'path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import {
  fetchRecentIncomingTransactions,
  verifyBlockchainDeposit,
} from './server/blockchain.ts';
import {
  isSmtpConfigured,
  isValidOtpPurpose,
  sendEmailOtp,
  verifyEmailOtp,
} from './server/otp.ts';
import { fetchLiveCoinPrices } from './server/prices.ts';
import { isValidCoinId } from './src/shared/coins.ts';
import { SWIFTMM_FIREBASE_CONFIG } from './src/shared/firebaseConfig.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Read Firebase projectId for ID token verification (requires zero IAM)
const firebaseProjectId = SWIFTMM_FIREBASE_CONFIG.projectId;

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApps()[0]
    : initializeApp({ projectId: firebaseProjectId })
  : null;

async function requireFirebaseToken(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const idToken = header.slice(7).trim();
  if (!idToken || !adminApp) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  try {
    await getAdminAuth(adminApp).verifyIdToken(idToken);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/prices', async (_req, res) => {
  const result = await fetchLiveCoinPrices();
  res.json(result);
});

// Swift MM 6-digit Gmail SMTP OTP routes (keeps SMTP secrets strictly on server)
app.get('/api/auth/otp-status', (_req, res) => {
  res.json({
    smtpConfigured: isSmtpConfigured(),
    fromName: process.env.SMTP_FROM_NAME?.trim() || 'Swift MM',
  });
});

app.post('/api/auth/send-otp', async (req, res) => {
  const { email, purpose, username } = req.body ?? {};
  if (typeof email !== 'string' || typeof purpose !== 'string' || !isValidOtpPurpose(purpose)) {
    res.status(400).json({ error: 'Valid email and OTP purpose are required.' });
    return;
  }
  try {
    const result = await sendEmailOtp(
      email,
      purpose,
      typeof username === 'string' ? username : undefined
    );
    res.json({ ok: true, ...result });
  } catch (err) {
    const statusCode =
      (err as Error & { statusCode?: number }).statusCode || 400;
    const message =
      err instanceof Error ? err.message : 'Failed to send verification OTP email.';
    res.status(statusCode).json({ error: message });
  }
});

app.post('/api/auth/verify-otp', (req, res) => {
  const { email, purpose, code, challengeToken } = req.body ?? {};
  if (
    typeof email !== 'string' ||
    typeof purpose !== 'string' ||
    !isValidOtpPurpose(purpose) ||
    typeof code !== 'string' ||
    typeof challengeToken !== 'string'
  ) {
    res.status(400).json({ error: 'Missing OTP verification fields.' });
    return;
  }
  try {
    const result = verifyEmailOtp({ email, purpose, code, challengeToken });
    res.json({ ok: true, ...result });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Invalid or expired OTP code.';
    res.status(400).json({ error: message });
  }
});

// Stateless live blockchain verification proxy (keeps RPC keys/endpoints on server)
app.post('/api/blockchain/verify-deposit', requireFirebaseToken, async (req, res) => {
  const { coin, txHash } = req.body ?? {};
  if (typeof coin !== 'string' || !isValidCoinId(coin) || typeof txHash !== 'string') {
    res.status(400).json({ error: 'Valid coin and transaction hash are required.' });
    return;
  }
  const verification = await verifyBlockchainDeposit(coin, txHash.trim());
  res.json(verification);
});

app.get('/api/blockchain/scan-incoming', requireFirebaseToken, async (req, res) => {
  const coin = String(req.query.coin || '');
  if (!isValidCoinId(coin)) {
    res.status(400).json({ error: 'Valid coin parameter is required.' });
    return;
  }
  const transactions = await fetchRecentIncomingTransactions(coin);
  res.json({ transactions });
});

const server = http.createServer(app);

async function start() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Swift MM server running at http://localhost:${PORT}`);
  });
}

start();
