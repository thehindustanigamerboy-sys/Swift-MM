import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  getOtpStatus,
  sendAuthOtp,
  verifyAuthOtp,
  type OtpPurpose,
} from '../lib/api';
import { auth, googleProvider } from '../lib/firebase';
import {
  isBootstrapAdminEmail,
  isReservedShortUsername,
  registerUsernameProfile,
  resolveUsernameToDirectory,
} from '../lib/store';
import type { PublicUser } from '../shared/types';
import { CoinLogo } from './CoinLogo';
import { PrivacyPolicyContent, TermsOfServiceContent } from './LegalContent';
import { OtpCodeInput } from './OtpCodeInput';
import { SwiftLogoMark } from './SwiftBrand';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
  firebaseUser: User | null;
  needsUsernameClaim: boolean;
  needsEmailVerification: boolean;
  onReloadAuth: () => Promise<void>;
  onProfileReady: (user: PublicUser) => void;
  onSignOut: () => void;
  onBackHome: () => void;
}

type AuthTabMode = 'login' | 'register';
type AuthScreen = 'main' | 'forgot_password';

const AUTH_SPECTRUM_COLUMNS = [
  24, 38, 56, 78, 44, 66, 88, 52, 34, 62, 84, 48, 72, 92, 54, 36, 64, 82, 46,
];

function AuthSpectrumFloor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 h-32 overflow-hidden z-0"
    >
      <div className="absolute -bottom-10 left-1/3 -translate-x-1/2 w-[760px] h-40 rounded-full bg-white/[0.03] blur-[110px]" />
      <div className="absolute inset-0 flex items-end opacity-60">
        {AUTH_SPECTRUM_COLUMNS.map((h, i) => (
          <div
            key={i}
            className="flex-1"
            style={{
              height: `${h}%`,
              background:
                'linear-gradient(to top, rgba(255, 255, 255, 0.045) 0%, rgba(255, 255, 255, 0.015) 55%, transparent 100%)',
            }}
          />
        ))}
      </div>
    </div>
  );
}

function RightDashboardShowcase() {
  const greenCurve =
    'M 22 128 C 68 128, 86 92, 126 92 C 166 92, 186 72, 226 72 C 266 72, 294 46, 336 46 C 378 46, 404 26, 444 26';
  const greenArea = `${greenCurve} L 444 138 L 22 138 Z`;
  const redCurve =
    'M 22 134 C 68 134, 90 118, 128 118 C 168 118, 192 104, 232 104 C 272 104, 300 90, 342 90 C 384 90, 412 76, 444 76';
  const redArea = `${redCurve} L 444 138 L 22 138 Z`;

  return (
    <div className="w-full h-full rounded-2xl border border-[#1E1E1E] bg-[#0A0A0A] shadow-[0_28px_90px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col">
      {/* Mini App Nav */}
      <div className="px-5 py-3.5 border-b border-[#1A1A1A] bg-[#080808] flex items-center gap-6">
        <div className="flex items-center gap-2 text-xs font-bold text-white shrink-0">
          <SwiftLogoMark size={18} />
          <span>SWIFT</span>
        </div>
        <div className="flex items-center gap-4 text-[11px]">
          <span className="text-white font-medium border-b-2 border-[#7CEB7E] pb-1">
            Dashboard
          </span>
          <span className="text-[#737373]">Deals</span>
          <span className="text-[#737373]">Support</span>
        </div>
      </div>

      {/* Welcome & 2 KPI Cards */}
      <div className="relative px-5 pt-5 pb-4 border-b border-[#1A1A1A] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-end opacity-35"
        >
          {[28, 48, 68, 40, 74, 52, 34, 62].map((h, i) => (
            <div
              key={i}
              className="flex-1"
              style={{
                height: `${h}%`,
                background:
                  'linear-gradient(to top, rgba(255,255,255,0.06), rgba(255,255,255,0.015) 70%, transparent)',
              }}
            />
          ))}
        </div>

        <div className="relative z-10">
          <div className="text-lg font-bold text-white tracking-tight">
            Welcome Back, John
          </div>
          <div className="text-[11px] text-[#7E8980] mt-0.5">
            View your current details and whats going on
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-3 mt-4">
          <div className="rounded-lg border border-[#1E1E1E] bg-[#080808]/95 p-3.5">
            <div className="text-[10px] text-[#8C968E]">
              Total Deals Completed
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-lg font-bold text-white tabular-nums">
                2664
              </span>
              <span className="text-[10px] font-medium text-[#7CEB7E] tabular-nums">
                ↑ 74.5%
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-[#1E1E1E] bg-[#080808]/95 p-3.5">
            <div className="text-[10px] text-[#8C968E]">
              Total USD Value Dealt
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-lg font-bold text-white tabular-nums">
                $14,899
              </span>
              <span className="text-[10px] font-medium text-[#7CEB7E] tabular-nums">
                ↑ 74.5%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Completed Deals Chart */}
      <div className="p-5 border-b border-[#1A1A1A]">
        <div className="text-xs font-semibold text-white">Completed Deals</div>
        <div className="text-[10px] text-[#7E8980] mt-0.5 mb-3">
          View your current details and whats going on
        </div>

        <svg viewBox="0 0 460 154" className="w-full h-40">
          <defs>
            <linearGradient id="authShowGreen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7CEB7E" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#7CEB7E" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id="authShowRed" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EF4444" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#EF4444" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[
            { y: 24, v: '80' },
            { y: 52, v: '60' },
            { y: 80, v: '40' },
            { y: 108, v: '20' },
            { y: 136, v: '0' },
          ].map((row) => (
            <g key={row.v}>
              <line
                x1="22"
                y1={row.y}
                x2="444"
                y2={row.y}
                stroke="#1E1E1E"
                strokeDasharray="3 3"
              />
              <text x="2" y={row.y + 3} fill="#737373" fontSize="9" fontFamily="monospace">
                {row.v}
              </text>
            </g>
          ))}

          <path d={greenArea} fill="url(#authShowGreen)" />
          <path d={greenCurve} fill="none" stroke="#7CEB7E" strokeWidth="1.8" />
          <path d={redArea} fill="url(#authShowRed)" />
          <path d={redCurve} fill="none" stroke="#EF4444" strokeWidth="1.4" />

          <text x="58" y="150" fill="#737373" fontSize="9">Feb 6</text>
          <text x="215" y="150" fill="#737373" fontSize="9">Feb 7</text>
          <text x="372" y="150" fill="#737373" fontSize="9">Feb 8</text>
        </svg>
      </div>

      {/* Open Deals Preview Table */}
      <div className="p-5 flex-1 flex flex-col justify-between bg-[#080808]">
        <div>
          <div className="text-xs font-semibold text-white mb-3">
            Open Deals <span className="text-[#737373]">(3)</span>
          </div>
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="text-[#737373] border-b border-[#1A1A1A]">
                <th className="pb-2 font-medium">Involved User(s)</th>
                <th className="pb-2 font-medium">Coin Type</th>
                <th className="pb-2 font-medium">Amount</th>
                <th className="pb-2 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A1A1A] text-[#D7E0DB]">
              {(['USDT_BEP20', 'USDT_POLYGON', 'BTC'] as const).map((coinId, i) => (
                <tr key={i}>
                  <td className="py-2.5">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded-full bg-white inline-block" />
                      <span>John Doe</span>
                    </span>
                  </td>
                  <td className="py-2.5">
                    <span className="inline-flex items-center gap-1.5">
                      <CoinLogo coin={coinId} size={14} />
                      <span>
                        {coinId === 'USDT_BEP20'
                          ? 'USDT (BSC)'
                          : coinId === 'USDT_POLYGON'
                            ? 'USDT (Polygon)'
                            : 'Bitcoin'}
                      </span>
                    </span>
                  </td>
                  <td className="py-2.5 font-mono tabular-nums">288.41 USD</td>
                  <td className="py-2.5 text-right text-[#6E7870]">•••</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pt-4 text-center text-[11px] text-[#7E8980]">
          Create another deal? <span className="text-[#7CEB7E] font-medium">Click here</span>
        </div>
      </div>
    </div>
  );
}

function formatFirebaseAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled yet in Firebase Console. Enable Email/Password in Firebase Authentication or use Continue with Google below.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before finishing.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Incorrect email or password.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No account found for that email address.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with that email already exists. Switch to Log In instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  return raw.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?/i, '');
}

export function AuthPage({
  initialMode = 'login',
  firebaseUser,
  needsUsernameClaim,
  needsEmailVerification,
  onReloadAuth,
  onProfileReady,
  onSignOut,
  onBackHome,
}: AuthPageProps) {
  const [screen, setScreen] = useState<AuthScreen>('main');
  const [mode, setMode] = useState<AuthTabMode>(initialMode);

  const [username, setUsername] = useState(() => {
    if (firebaseUser) {
      return (
        sessionStorage.getItem(`pending_username_${firebaseUser.uid}`) ||
        sessionStorage.getItem('pending_username_pending') ||
        ''
      );
    }
    return '';
  });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [signupStep, setSignupStep] = useState<'details' | 'otp'>('details');
  const [resetStep, setResetStep] = useState<'email' | 'otp' | 'sent'>('email');
  const [gateOtpChallenge, setGateOtpChallenge] = useState('');

  const [otpCode, setOtpCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const googleAttemptRef = useRef(0);

  useEffect(() => {
    let active = true;
    getOtpStatus()
      .then((res) => {
        if (active) setSmtpConfigured(Boolean(res.smtpConfigured));
      })
      .catch(() => {
        if (active) setSmtpConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!googleLoading) return;
    let settleTimer: number | null = null;
    const attemptId = googleAttemptRef.current;

    const onWindowFocus = () => {
      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (googleAttemptRef.current === attemptId) {
          setGoogleLoading(false);
        }
      }, 1000);
    };

    window.addEventListener('focus', onWindowFocus);
    return () => {
      window.removeEventListener('focus', onWindowFocus);
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, [googleLoading]);

  const resetFeedback = () => {
    setError(null);
    setInfo(null);
  };

  const switchMode = (nextMode: AuthTabMode) => {
    setScreen('main');
    setMode(nextMode);
    setSignupStep('details');
    setOtpCode('');
    setChallengeToken('');
    setConfirmPassword('');
    resetFeedback();
  };

  const openForgotPassword = () => {
    setScreen('forgot_password');
    setResetStep('email');
    setOtpCode('');
    setChallengeToken('');
    resetFeedback();
  };

  const sendOtpChallenge = async (
    targetEmail: string,
    purpose: OtpPurpose,
    targetUsername?: string
  ) => {
    const res = await sendAuthOtp(targetEmail.trim(), purpose, targetUsername);
    setChallengeToken(res.challengeToken);
    setOtpCode('');
    setResendCooldown(res.resendCooldownSeconds || 60);
    return res;
  };

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();
    if (!acceptedTerms) {
      setError('Please accept all the terms and conditions and privacy policies to continue.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      await onReloadAuth();
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleStartSignupOtp = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();
    if (!acceptedTerms) {
      setError('Please accept all the terms and conditions and privacy policies to continue.');
      return;
    }
    const cleanUsername = username.trim().replace(/^@/, '');
    if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
      setError('Username can only use letters, numbers, and underscores.');
      return;
    }
    if (isReservedShortUsername(cleanUsername)) {
      setError(`Username @${cleanUsername} is already taken. Please choose another.`);
      return;
    }
    if (cleanUsername.length > 24) {
      setError('Username must be 5–24 characters using letters, numbers, and underscores.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await sendOtpChallenge(email, 'signup', cleanUsername);
      setSignupStep('otp');
      setInfo(
        `6-digit SWIFT verification code sent to ${email.trim()}. Please check your inbox and spam/junk mail folder.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteSignupWithOtp = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();
    const cleanUsername = username.trim().replace(/^@/, '');
    const cleanEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      await verifyAuthOtp({
        email: cleanEmail,
        purpose: 'signup',
        code: otpCode,
        challengeToken,
      });

      sessionStorage.setItem('swiftmm_otp_verified_email', cleanEmail);
      sessionStorage.setItem('pending_username_pending', cleanUsername);

      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      sessionStorage.setItem(`pending_username_${cred.user.uid}`, cleanUsername);

      try {
        const created = await registerUsernameProfile({
          uid: cred.user.uid,
          email: cleanEmail,
          username: cleanUsername,
          avatarUrl: cred.user.photoURL,
        });
        sessionStorage.removeItem(`pending_username_${cred.user.uid}`);
        sessionStorage.removeItem('pending_username_pending');
        onProfileReady(created);
      } catch (profileErr) {
        await onReloadAuth();
        if (profileErr instanceof Error) {
          setError(profileErr.message);
        }
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setLoading(true);
    try {
      await sendOtpChallenge(email, 'reset_password');
      setResetStep('otp');
      setInfo(
        `6-digit SWIFT recovery code sent to ${email.trim()}. Please check your inbox and spam/junk mail folder.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send recovery OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyResetOtp = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();
    const cleanEmail = email.trim();
    setLoading(true);
    try {
      await verifyAuthOtp({
        email: cleanEmail,
        purpose: 'reset_password',
        code: otpCode,
        challengeToken,
      });
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetStep('sent');
      setInfo(
        `Recovery OTP verified! We sent a secure password reset link to ${cleanEmail} — please check your inbox and spam/junk mail folder.`
      );
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendCurrentOtp = async (purpose: OtpPurpose, targetEmail: string) => {
    if (resendCooldown > 0 || loading) return;
    resetFeedback();
    setLoading(true);
    try {
      await sendOtpChallenge(
        targetEmail,
        purpose,
        purpose === 'signup' ? username.trim().replace(/^@/, '') : undefined
      );
      setInfo(
        `A fresh 6-digit SWIFT code was sent to ${targetEmail.trim()}. Check your inbox and spam/junk mail folder.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    resetFeedback();
    if (!acceptedTerms) {
      setError('Please accept all the terms and conditions and privacy policies to continue.');
      return;
    }
    const attemptId = ++googleAttemptRef.current;
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      if (googleAttemptRef.current === attemptId) {
        await onReloadAuth();
      }
    } catch (err) {
      if (googleAttemptRef.current === attemptId) {
        setError(formatFirebaseAuthError(err));
      }
    } finally {
      if (googleAttemptRef.current === attemptId) {
        setGoogleLoading(false);
      }
    }
  };

  const handleClaimUsername = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    resetFeedback();
    setLoading(true);
    try {
      const clean = username.trim().replace(/^@/, '');
      if (!/^[a-zA-Z0-9_]+$/.test(clean)) {
        throw new Error('Username can only use letters, numbers, and underscores.');
      }
      if (isReservedShortUsername(clean)) {
        throw new Error(`Username @${clean} is already taken. Please choose another.`);
      }
      const existing = await resolveUsernameToDirectory(clean);
      if (existing && existing.id !== firebaseUser.uid) {
        throw new Error(`Username @${clean} is already taken.`);
      }
      const created = await registerUsernameProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        username: clean,
        avatarUrl: firebaseUser.photoURL,
      });
      sessionStorage.removeItem(`pending_username_${firebaseUser.uid}`);
      sessionStorage.removeItem('pending_username_pending');
      onProfileReady(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save username.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendGateOtp = async () => {
    if (!firebaseUser?.email) return;
    resetFeedback();
    setLoading(true);
    try {
      const res = await sendAuthOtp(firebaseUser.email, 'signup');
      setGateOtpChallenge(res.challengeToken);
      setOtpCode('');
      setResendCooldown(res.resendCooldownSeconds || 60);
      setInfo(
        `6-digit verification code sent to ${firebaseUser.email}. Check your inbox and spam/junk mail folder.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyGateOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser?.email) return;
    resetFeedback();
    setLoading(true);
    try {
      await verifyAuthOtp({
        email: firebaseUser.email,
        purpose: 'signup',
        code: otpCode,
        challengeToken: gateOtpChallenge,
      });
      sessionStorage.setItem(
        'swiftmm_otp_verified_email',
        firebaseUser.email.trim().toLowerCase()
      );
      await onReloadAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendFirebaseLink = async () => {
    if (!firebaseUser) return;
    resetFeedback();
    setLoading(true);
    try {
      await sendEmailVerification(firebaseUser);
      setInfo(
        `Verification email resent to ${firebaseUser.email}. Check your inbox and spam/junk mail folder.`
      );
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerifiedLink = async () => {
    if (!firebaseUser) return;
    resetFeedback();
    setLoading(true);
    try {
      await firebaseUser.reload();
      await onReloadAuth();
      if (!auth.currentUser?.emailVerified) {
        setError('Your email is not marked verified yet. Check your inbox & spam folder.');
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const isBootstrapAdminUnverified = isBootstrapAdminEmail(firebaseUser?.email);

  return (
    <div className="relative min-h-screen bg-[#050505] text-[#F2F7F4] flex flex-col justify-between overflow-x-clip">
      <AuthSpectrumFloor />

      {/* Top Row: Left SWIFT Brand */}
      <div className="relative z-10 flex-1 grid lg:grid-cols-12 min-h-[calc(100vh-48px)]">
        {/* Left Form Column */}
        <div className="lg:col-span-7 flex flex-col justify-between px-6 sm:px-10 py-6">
          <div>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2.5 text-sm font-bold tracking-tight text-white hover:text-[#7CEB7E] transition-colors cursor-pointer"
            >
              <SwiftLogoMark size={20} />
              <span>SWIFT</span>
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center py-8">
            <div className="w-full max-w-[330px] space-y-5">
              {/* STEP A: Verification gate for unverified signed-in users */}
              {firebaseUser && needsEmailVerification ? (
                <div className="space-y-4">
                  <div className="text-center space-y-1.5">
                    <h1 className="text-2xl font-bold text-white tracking-tight">
                      Verify Your Email
                    </h1>
                    <p className="text-xs text-[#8C968E] leading-relaxed">
                      {isBootstrapAdminUnverified
                        ? `Verify ${firebaseUser.email} via the link in your inbox, then continue.`
                        : `Confirm ${firebaseUser.email} using a 6-digit SWIFT verification code.`}
                    </p>
                  </div>

                  {error && (
                    <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                      {error}
                    </div>
                  )}
                  {info && (
                    <div className="rounded-lg border border-[#7CEB7E]/40 bg-[#7CEB7E]/10 px-3 py-2 text-xs text-[#9BF39A]">
                      {info}
                    </div>
                  )}

                  {isBootstrapAdminUnverified ? (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleCheckVerifiedLink}
                        className="w-full py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-semibold text-xs hover:bg-[#91F393] inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        {loading ? 'Checking...' : 'I Verified My Email — Continue'}
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleResendFirebaseLink}
                        className="w-full py-2.5 rounded-md border border-[#222823] bg-[#0B0D0B] text-xs font-medium text-white cursor-pointer"
                      >
                        Resend Verification Email
                      </button>
                    </div>
                  ) : !gateOtpChallenge ? (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleSendGateOtp}
                      className="w-full py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-semibold text-xs hover:bg-[#91F393] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Sending 6-Digit Code...
                        </>
                      ) : (
                        <>
                          Send 6-Digit OTP
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  ) : (
                    <form onSubmit={handleVerifyGateOtp} className="space-y-3.5">
                      <OtpCodeInput
                        value={otpCode}
                        onChange={setOtpCode}
                        disabled={loading}
                      />
                      <p className="text-[11px] text-[#8C968E] text-center">
                        Not seeing it? Check your{' '}
                        <span className="text-white font-medium">Spam / Junk mail</span> folder.
                      </p>
                      <button
                        type="submit"
                        disabled={loading || otpCode.length !== 6}
                        className="w-full py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-semibold text-xs hover:bg-[#91F393] cursor-pointer disabled:opacity-50"
                      >
                        {loading ? 'Verifying...' : 'Verify 6-Digit Code'}
                      </button>
                      <div className="flex items-center justify-between text-[11px] text-[#6E7870]">
                        <span className="tabular-nums">
                          {resendCooldown > 0
                            ? `Resend in ${resendCooldown}s`
                            : 'Did not receive code?'}
                        </span>
                        <button
                          type="button"
                          disabled={resendCooldown > 0 || loading}
                          onClick={handleSendGateOtp}
                          className="text-[#7CEB7E] font-medium disabled:opacity-45 cursor-pointer"
                        >
                          Resend OTP
                        </button>
                      </div>
                    </form>
                  )}

                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full py-1.5 text-[11px] text-[#8C968E] hover:text-white cursor-pointer"
                  >
                    Use a different account
                  </button>
                </div>
              ) : firebaseUser && needsUsernameClaim ? (
                /* STEP B: Claim Username */
                <div className="space-y-4">
                  <div className="text-center space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7CEB7E]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Signed in as {firebaseUser.email}
                    </div>
                    <h1 className="text-2xl font-bold text-white tracking-tight">
                      Choose Username
                    </h1>
                    <p className="text-xs text-[#8C968E]">
                      Pick your unique SWIFT handle for deals and messages.
                    </p>
                  </div>

                  {error && (
                    <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleClaimUsername} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="claim-username"
                        className="block text-[11px] text-[#A5AEA7] mb-1.5"
                      >
                        Username
                      </label>
                      <input
                        id="claim-username"
                        type="text"
                        required
                        autoFocus
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Username"
                        className="w-full rounded-md bg-[#0E0E0E] border border-[#242424] px-3 py-2.5 text-xs font-mono text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                      />
                      {isReservedShortUsername(username) && /^[a-zA-Z0-9_]+$/.test(username.trim().replace(/^@/, '')) && (
                        <p className="text-[11px] text-red-300 mt-1">
                          @{username.trim().replace(/^@/, '')} is already taken.
                        </p>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-semibold text-xs hover:bg-[#91F393] cursor-pointer disabled:opacity-60"
                    >
                      {loading ? 'Creating Handle...' : 'Enter SWIFT'}
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={onSignOut}
                    className="w-full text-center text-[11px] text-[#8C968E] hover:text-white cursor-pointer"
                  >
                    Sign out and switch account
                  </button>
                </div>
              ) : screen === 'forgot_password' ? (
                /* STEP C1: Forgot Password with 6-Digit Email OTP */
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('main');
                      resetFeedback();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-[#8C968E] hover:text-white cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Log In
                  </button>

                  <div className="text-center space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-[#7CEB7E] font-medium">
                      <KeyRound className="w-3.5 h-3.5" />
                      Password Recovery
                    </div>
                    <h1 className="text-2xl font-bold text-white tracking-tight">
                      Reset Password
                    </h1>
                    <p className="text-xs text-[#8C968E]">
                      {resetStep === 'email'
                        ? 'Enter your email address to receive a 6-digit recovery code.'
                        : resetStep === 'otp'
                          ? `Enter the 6-digit code sent to ${email.trim()} (check Inbox & Spam/Junk).`
                          : 'OTP verified. Your password reset link has been sent.'}
                    </p>
                  </div>

                  <AnimatePresence mode="wait">
                    {error && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
                      >
                        {error}
                      </motion.div>
                    )}
                    {info && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="rounded-lg border border-[#7CEB7E]/40 bg-[#7CEB7E]/10 px-3 py-2 text-xs text-[#9BF39A]"
                      >
                        {info}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {smtpConfigured === false && resetStep !== 'sent' && (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                      Add <span className="font-mono">SMTP_USER</span> &amp;{' '}
                      <span className="font-mono">SMTP_APP_PASSWORD</span> in Secrets to enable email OTPs.
                    </div>
                  )}

                  {resetStep === 'email' && (
                    <form onSubmit={handleSendResetOtp} className="space-y-3.5">
                      <div>
                        <label
                          htmlFor="reset-email"
                          className="block text-[11px] text-[#A5AEA7] mb-1.5"
                        >
                          Email Address
                        </label>
                        <div className="relative">
                          <Mail className="w-3.5 h-3.5 text-[#5A655D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="reset-email"
                            type="email"
                            required
                            autoFocus
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Email Address"
                            className="w-full rounded-md bg-[#0E0E0E] border border-[#242424] pl-9 pr-3 py-2.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-semibold text-xs hover:bg-[#91F393] cursor-pointer disabled:opacity-60"
                      >
                        {loading ? 'Sending...' : 'Send Recovery OTP'}
                      </button>
                    </form>
                  )}

                  {resetStep === 'otp' && (
                    <form onSubmit={handleVerifyResetOtp} className="space-y-3.5">
                      <OtpCodeInput
                        value={otpCode}
                        onChange={setOtpCode}
                        disabled={loading}
                      />
                      <button
                        type="submit"
                        disabled={loading || otpCode.length !== 6}
                        className="w-full py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-semibold text-xs hover:bg-[#91F393] cursor-pointer disabled:opacity-50"
                      >
                        {loading ? 'Verifying...' : 'Verify OTP & Send Reset Link'}
                      </button>
                      <div className="flex items-center justify-between text-[11px] text-[#6E7870]">
                        <span className="tabular-nums">
                          {resendCooldown > 0
                            ? `Resend in ${resendCooldown}s`
                            : 'Did not receive code?'}
                        </span>
                        <button
                          type="button"
                          disabled={resendCooldown > 0 || loading}
                          onClick={() => handleResendCurrentOtp('reset_password', email)}
                          className="text-[#7CEB7E] font-medium disabled:opacity-45 cursor-pointer"
                        >
                          Resend code
                        </button>
                      </div>
                    </form>
                  )}

                  {resetStep === 'sent' && (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={async () => {
                          resetFeedback();
                          setLoading(true);
                          try {
                            await sendPasswordResetEmail(auth, email.trim());
                            setInfo(`Reset link resent to ${email.trim()}.`);
                          } catch (err) {
                            setError(formatFirebaseAuthError(err));
                          } finally {
                            setLoading(false);
                          }
                        }}
                        className="w-full py-2.5 rounded-md border border-[#222823] bg-[#0B0D0B] text-xs font-medium text-white cursor-pointer"
                      >
                        Resend Reset Link
                      </button>
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="w-full py-2.5 rounded-md bg-[#7CEB7E] text-[#051208] font-semibold text-xs hover:bg-[#91F393] cursor-pointer"
                      >
                        Return to Log In
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                /* STEP C2: Exact Login / Register Minimal Form */
                <>
                  <div className="text-center space-y-1.5">
                    <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {mode === 'login' ? 'Welcome Back' : 'Create Account'}
                    </h1>
                    <p className="text-xs text-[#8C968E]">
                      {mode === 'login'
                        ? 'Enter credentials to access account.'
                        : signupStep === 'details'
                          ? 'Enter credentials to create an account.'
                          : `Enter the 6-digit verification code sent to ${email.trim()}.`}
                    </p>
                  </div>

                  <AnimatePresence mode="wait">
                    {error && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
                      >
                        {error}
                      </motion.div>
                    )}
                    {info && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="rounded-lg border border-[#7CEB7E]/40 bg-[#7CEB7E]/10 px-3 py-2 text-xs text-[#9BF39A]"
                      >
                        {info}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {mode === 'login' ? (
                    <form onSubmit={handlePasswordLogin} className="space-y-3.5">
                      <div>
                        <label
                          htmlFor="auth-email"
                          className="block text-[11px] text-[#A5AEA7] mb-1.5"
                        >
                          Email Address
                        </label>
                        <input
                          id="auth-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Email Address"
                          className="w-full rounded-md bg-[#0E0E0E] border border-[#242424] px-3 py-2.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E] transition-colors"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="auth-password"
                          className="block text-[11px] text-[#A5AEA7] mb-1.5"
                        >
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="auth-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password"
                            className="w-full rounded-md bg-[#0E0E0E] border border-[#242424] pl-3 pr-9 py-2.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E] transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5A655D] hover:text-white cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px]">
                        <label className="inline-flex items-center gap-2 text-[#A5AEA7] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-[#2E2E2E] bg-[#0E0E0E] accent-[#7CEB7E]"
                          />
                          <span>Remember Me</span>
                        </label>
                        <button
                          type="button"
                          onClick={openForgotPassword}
                          className="text-[#7CEB7E] hover:text-[#91F393] font-medium cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>

                      <label className="flex items-start gap-2.5 text-[11px] text-[#A5AEA7] cursor-pointer select-none leading-relaxed pt-0.5">
                        <input
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => {
                            setAcceptedTerms(e.target.checked);
                            if (e.target.checked) setError(null);
                          }}
                          className="mt-0.5 w-3.5 h-3.5 shrink-0 rounded border-[#2E2E2E] bg-[#0E0E0E] accent-[#7CEB7E] cursor-pointer"
                        />
                        <span>
                          I accept all the{' '}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setLegalDoc('terms');
                            }}
                            className="text-[#7CEB7E] hover:text-[#91F393] underline underline-offset-2 cursor-pointer"
                          >
                            terms and conditions
                          </button>{' '}
                          and{' '}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setLegalDoc('privacy');
                            }}
                            className="text-[#7CEB7E] hover:text-[#91F393] underline underline-offset-2 cursor-pointer"
                          >
                            privacy policies
                          </button>
                        </span>
                      </label>

                      <button
                        type="submit"
                        disabled={loading || !acceptedTerms}
                        className="w-full py-2.5 rounded-md bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {loading ? 'Logging in...' : 'Log In'}
                      </button>
                    </form>
                  ) : signupStep === 'details' ? (
                    <form onSubmit={handleStartSignupOtp} className="space-y-3">
                      {smtpConfigured === false && (
                        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                          Email OTP requires <span className="font-mono">SMTP_USER</span> &amp;{' '}
                          <span className="font-mono">SMTP_APP_PASSWORD</span> in Secrets.
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="signup-email"
                          className="block text-[11px] text-[#A5AEA7] mb-1.5"
                        >
                          Email Address
                        </label>
                        <input
                          id="signup-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Email Address"
                          className="w-full rounded-md bg-[#0E0E0E] border border-[#242424] px-3 py-2.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E] transition-colors"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="auth-username"
                          className="block text-[11px] text-[#A5AEA7] mb-1.5"
                        >
                          Username
                        </label>
                        <input
                          id="auth-username"
                          type="text"
                          required
                          autoComplete="username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Username"
                          className="w-full rounded-md bg-[#0E0E0E] border border-[#242424] px-3 py-2.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E] transition-colors"
                        />
                        {isReservedShortUsername(username) && /^[a-zA-Z0-9_]+$/.test(username.trim().replace(/^@/, '')) && (
                          <p className="text-[11px] text-red-300 mt-1">
                            @{username.trim().replace(/^@/, '')} is already taken.
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="signup-password"
                          className="block text-[11px] text-[#A5AEA7] mb-1.5"
                        >
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="signup-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password"
                            className="w-full rounded-md bg-[#0E0E0E] border border-[#242424] pl-3 pr-9 py-2.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E] transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5A655D] hover:text-white cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="signup-confirm-password"
                          className="block text-[11px] text-[#A5AEA7] mb-1.5"
                        >
                          Confirm Password
                        </label>
                        <input
                          id="signup-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Password"
                          className="w-full rounded-md bg-[#0E0E0E] border border-[#242424] px-3 py-2.5 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E] transition-colors"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 text-[11px] text-[#A5AEA7] cursor-pointer select-none leading-relaxed pt-0.5">
                        <input
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => {
                            setAcceptedTerms(e.target.checked);
                            if (e.target.checked) setError(null);
                          }}
                          className="mt-0.5 w-3.5 h-3.5 shrink-0 rounded border-[#2E2E2E] bg-[#0E0E0E] accent-[#7CEB7E] cursor-pointer"
                        />
                        <span>
                          I accept all the{' '}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setLegalDoc('terms');
                            }}
                            className="text-[#7CEB7E] hover:text-[#91F393] underline underline-offset-2 cursor-pointer"
                          >
                            terms and conditions
                          </button>{' '}
                          and{' '}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setLegalDoc('privacy');
                            }}
                            className="text-[#7CEB7E] hover:text-[#91F393] underline underline-offset-2 cursor-pointer"
                          >
                            privacy policies
                          </button>
                        </span>
                      </label>

                      <button
                        type="submit"
                        disabled={loading || !acceptedTerms}
                        className="w-full py-2.5 rounded-md bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-1"
                      >
                        {loading ? 'Sending Verification OTP...' : 'Create Account'}
                      </button>
                    </form>
                  ) : (
                    /* Register Step 2: 6-Digit Email OTP Verification */
                    <form onSubmit={handleCompleteSignupWithOtp} className="space-y-3.5">
                      <div className="rounded-md border border-[#242424] bg-[#0E0E0E] px-3 py-2 flex items-center justify-between text-[11px]">
                        <span className="text-[#8C968E] truncate">
                          Verifying <span className="text-white">{email.trim()}</span> (@
                          {username.trim().replace(/^@/, '')})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSignupStep('details');
                            setOtpCode('');
                            resetFeedback();
                          }}
                          className="text-[#7CEB7E] font-medium ml-2 shrink-0 cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] text-[#A5AEA7] mb-1.5">
                          Enter 6-Digit Email OTP
                        </label>
                        <OtpCodeInput
                          value={otpCode}
                          onChange={setOtpCode}
                          disabled={loading}
                        />
                        <p className="text-[11px] text-[#8C968E] mt-2 text-center">
                          Not seeing the email? Check your{' '}
                          <span className="text-white font-medium">Spam / Junk mail</span> folder as well.
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={loading || otpCode.length !== 6}
                        className="w-full py-2.5 rounded-md bg-[#7CEB7E] hover:bg-[#91F393] text-[#051208] font-bold text-xs cursor-pointer disabled:opacity-50"
                      >
                        {loading ? 'Verifying & Creating...' : 'Verify OTP & Create Account'}
                      </button>

                      <div className="flex items-center justify-between text-[11px] text-[#6E7870]">
                        <span className="tabular-nums">
                          {resendCooldown > 0
                            ? `Resend in ${resendCooldown}s`
                            : 'Did not receive code?'}
                        </span>
                        <button
                          type="button"
                          disabled={resendCooldown > 0 || loading}
                          onClick={() => handleResendCurrentOtp('signup', email)}
                          className="text-[#7CEB7E] font-medium disabled:opacity-45 cursor-pointer"
                        >
                          Resend 6-digit code
                        </button>
                      </div>
                    </form>
                  )}

                  {/* OR Divider + Google Auth */}
                  <div className="space-y-3">
                    <div className="relative flex items-center">
                      <div className="flex-1 border-t border-[#1E1E1E]" />
                      <span className="px-3 text-[10px] font-medium text-[#737373] uppercase">
                        OR
                      </span>
                      <div className="flex-1 border-t border-[#1E1E1E]" />
                    </div>

                    <button
                      type="button"
                      disabled={googleLoading || loading || !acceptedTerms}
                      onClick={handleGoogleSignIn}
                      className="w-full py-2.5 px-4 rounded-md border border-[#1E241E] bg-[#0D100E] hover:border-[#2E382F] text-white font-medium text-xs transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {googleLoading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Connecting...
                        </>
                      ) : (
                        <>
                          <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              fill="#4285F4"
                              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                            />
                          </svg>
                          <span>
                            {mode === 'login' ? 'Continue with Google' : 'Sign up with Google'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                      className="text-[11px] text-[#8C968E] hover:text-white transition-colors cursor-pointer"
                    >
                      {mode === 'login' ? "Don't have an account?" : 'Have an account?'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Preview Card Column */}
        <div className="hidden lg:flex lg:col-span-5 p-6 pl-0 items-stretch">
          <RightDashboardShowcase />
        </div>
      </div>

      {/* Bottom Legal Bar */}
      <footer className="relative z-10 h-12 px-6 sm:px-10 border-t border-[#1A1A1A] bg-[#050505]/90 flex items-center justify-between text-[11px] text-[#7E8980]">
        <span>All rights reserved, SWIFT MM 2026</span>
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => setLegalDoc('terms')}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Terms &amp; Conditions
          </button>
          <button
            type="button"
            onClick={() => setLegalDoc('privacy')}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Privacy Policy
          </button>
        </div>
      </footer>

      {legalDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] rounded-2xl border border-[#242424] bg-[#0A0A0A] p-6 sm:p-8 flex flex-col shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#1E1E1E] shrink-0">
              <h3 className="text-base font-bold text-white">
                {legalDoc === 'terms' ? 'SWIFT Terms & Conditions' : 'SWIFT Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="text-[#8C968E] hover:text-white cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 pr-1 text-xs text-[#A5AEA7] space-y-4">
              {legalDoc === 'terms' ? <TermsOfServiceContent /> : <PrivacyPolicyContent />}
            </div>

            <div className="pt-4 border-t border-[#1E1E1E] shrink-0">
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="w-full py-2.5 rounded-lg bg-[#7CEB7E] text-[#051208] font-bold text-xs hover:bg-[#91F393] cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
