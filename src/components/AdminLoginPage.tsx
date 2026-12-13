import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { sendAuthOtp, verifyAuthOtp } from '../lib/api';
import { auth, googleProvider } from '../lib/firebase';
import {
  isBootstrapAdminEmail,
  registerUsernameProfile,
  resolveUsernameToDirectory,
} from '../lib/store';
import type { PublicUser } from '../shared/types';
import { OtpCodeInput } from './OtpCodeInput';

interface AdminLoginPageProps {
  firebaseUser: User | null;
  currentProfile: PublicUser | null;
  needsUsernameClaim: boolean;
  needsEmailVerification: boolean;
  onReloadAuth: () => Promise<void>;
  onSuccess: (user: PublicUser) => void;
  onSignOut: () => void;
  onBackHome: () => void;
}

export function AdminLoginPage({
  firebaseUser,
  currentProfile,
  needsUsernameClaim,
  needsEmailVerification,
  onReloadAuth,
  onSuccess,
  onSignOut,
  onBackHome,
}: AdminLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminUsername, setAdminUsername] = useState('admin');
  const [forgotMode, setForgotMode] = useState(false);
  const [resetStep, setResetStep] = useState<'email' | 'otp' | 'sent'>('email');
  const [otpCode, setOtpCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleAttemptRef = useRef(0);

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

  const handleGoogleAdminSignIn = async () => {
    if (googleLoading) return;
    setError(null);
    setInfo(null);
    const attemptId = ++googleAttemptRef.current;
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      if (googleAttemptRef.current === attemptId) {
        await onReloadAuth();
      }
    } catch (err) {
      if (googleAttemptRef.current === attemptId) {
        setError(
          err instanceof Error ? err.message : 'Google Admin sign-in failed.'
        );
      }
    } finally {
      if (googleAttemptRef.current === attemptId) {
        setGoogleLoading(false);
      }
    }
  };

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      await onReloadAuth();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Admin email sign-in failed. Try Continue with Admin Google below.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendAdminResetOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await sendAuthOtp(email.trim(), 'reset_password');
      setChallengeToken(res.challengeToken);
      setOtpCode('');
      setResendCooldown(res.resendCooldownSeconds || 60);
      setResetStep('otp');
      setInfo(
        `6-digit recovery OTP sent to ${email.trim()}. Please check your inbox and spam/junk mail folder.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send recovery OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAdminResetOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await verifyAuthOtp({
        email: email.trim(),
        purpose: 'reset_password',
        code: otpCode,
        challengeToken,
      });
      await sendPasswordResetEmail(auth, email.trim());
      setResetStep('sent');
      setInfo(
        `Recovery OTP verified! Password reset link sent to ${email.trim()} — check your inbox and spam/junk mail folder.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP code.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimAdminUsername = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    setLoading(true);
    try {
      const clean = adminUsername.trim().replace(/^@/, '');
      const existing = await resolveUsernameToDirectory(clean);
      if (existing && existing.id !== firebaseUser.uid) {
        throw new Error(`Username @${clean} is already claimed by another user.`);
      }
      const created = await registerUsernameProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        username: clean,
        avatarUrl: firebaseUser.photoURL,
      });
      onSuccess(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create admin profile.');
    } finally {
      setLoading(false);
    }
  };

  const isNonAdminSignedIn =
    firebaseUser && currentProfile && currentProfile.role !== 'admin';

  return (
    <div className="min-h-screen bg-[#050605] text-[#F2F7F4] flex flex-col justify-between p-6">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm text-[#8C9B8F] hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Swift MM
        </button>
        <span className="text-xs font-mono text-[#76E875]">
          Swift MM Admin
        </span>
      </div>

      <div className="w-full max-w-md mx-auto my-10">
        <div className="rounded-2xl border border-[#1E3323] bg-[#0A120E] p-7 space-y-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#76E875]/10 border border-[#76E875]/35 flex items-center justify-center text-[#76E875]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">
                Swift MM Admin Login
              </h1>
              <p className="text-xs text-[#8C9B8F]">
                Authorized middleman administrators only.
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}
          {info && (
            <div className="rounded-xl border border-[#76E875]/40 bg-[#76E875]/10 px-3.5 py-2.5 text-xs text-[#9BF39A]">
              {info}
            </div>
          )}

          {firebaseUser && needsEmailVerification ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#1A291C] bg-[#060B08] p-3.5 text-xs text-[#A7B8AC]">
                Verify <strong>{firebaseUser.email}</strong> via the link sent to your inbox, then continue.
              </div>
              <button
                type="button"
                onClick={async () => {
                  await firebaseUser.reload();
                  await onReloadAuth();
                }}
                className="w-full py-2.5 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-xs hover:bg-[#8AF089] cursor-pointer"
              >
                I Verified My Email
              </button>
              <button
                type="button"
                onClick={async () => {
                  await sendEmailVerification(firebaseUser);
                  setInfo('Verification email resent.');
                }}
                className="w-full py-2 rounded-xl border border-[#1D3022] text-xs text-[#8C9B8F] hover:text-white cursor-pointer"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-2 text-xs text-[#6F8273] hover:text-white cursor-pointer"
              >
                Sign out
              </button>
            </div>
          ) : firebaseUser && needsUsernameClaim ? (
            <form onSubmit={handleClaimAdminUsername} className="space-y-4">
              <div className="rounded-xl border border-[#76E875]/35 bg-[#060B08] p-3 text-xs text-[#9BF39A] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#76E875]" />
                <span>
                  Authenticated as {firebaseUser.email}
                  {isBootstrapAdminEmail(firebaseUser.email) ? ' (Admin Verified)' : ''}
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A7B8AC] mb-1.5">
                  Admin Handle
                </label>
                <input
                  type="text"
                  required
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full rounded-xl bg-[#060B08] border border-[#1D3022] px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-[#76E875]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-sm hover:bg-[#8AF089] cursor-pointer shadow-[0_0_24px_rgba(118,232,117,0.2)]"
              >
                {loading ? 'Entering...' : 'Complete Admin Setup & Enter'}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-2 text-xs text-[#6F8273] hover:text-white cursor-pointer"
              >
                Switch account
              </button>
            </form>
          ) : isNonAdminSignedIn ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 leading-relaxed">
                Signed in as @{currentProfile.username} ({currentProfile.email}), which is a standard trader account. Sign out and sign in with your administrator account.
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-2.5 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-xs hover:bg-[#8AF089] cursor-pointer"
              >
                Sign Out &amp; Switch Account
              </button>
            </div>
          ) : forgotMode ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setResetStep('email');
                  setError(null);
                  setInfo(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-[#8C9B8F] hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Admin Sign In
              </button>

              <div className="flex items-center gap-2 text-xs font-semibold text-[#76E875]">
                <KeyRound className="w-4 h-4" />
                Admin Password Recovery (6-Digit OTP)
              </div>

              {resetStep === 'email' && (
                <form onSubmit={handleSendAdminResetOtp} className="space-y-3.5">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@domain.com"
                    className="w-full rounded-xl bg-[#060B08] border border-[#1D3022] px-3.5 py-2.5 text-sm text-white placeholder-[#5A6E5E] focus:outline-none focus:border-[#76E875]"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-sm hover:bg-[#8AF089] disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? 'Sending OTP...' : 'Send 6-Digit Recovery OTP'}
                  </button>
                </form>
              )}

              {resetStep === 'otp' && (
                <form onSubmit={handleVerifyAdminResetOtp} className="space-y-4">
                  <OtpCodeInput
                    value={otpCode}
                    onChange={setOtpCode}
                    disabled={loading}
                  />
                  <p className="text-[11px] text-[#8C9B8F]">
                    Check your <span className="text-white font-medium">Inbox and Spam / Junk mail</span> folder if you don&apos;t see the code.
                  </p>
                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6}
                    className="w-full py-2.5 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-sm hover:bg-[#8AF089] disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? 'Verifying...' : 'Verify OTP & Send Reset Link'}
                  </button>
                  <div className="flex items-center justify-between text-xs text-[#6F8273]">
                    <span className="font-mono tabular-nums">
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : ''}
                    </span>
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || loading}
                      onClick={handleSendAdminResetOtp}
                      className="text-[#76E875] hover:text-[#8AF089] disabled:opacity-45 cursor-pointer"
                    >
                      Resend OTP
                    </button>
                  </div>
                </form>
              )}

              {resetStep === 'sent' && (
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setResetStep('email');
                    setInfo(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-sm hover:bg-[#8AF089] cursor-pointer"
                >
                  Return to Admin Sign In
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <form onSubmit={handleEmailSignIn} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#A7B8AC] mb-1.5">
                    Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@domain.com"
                    className="w-full rounded-xl bg-[#060B08] border border-[#1D3022] px-3.5 py-2.5 text-sm text-white placeholder-[#5A6E5E] focus:outline-none focus:border-[#76E875]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-[#A7B8AC]">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setResetStep('email');
                        setError(null);
                        setInfo(null);
                      }}
                      className="text-xs text-[#76E875] hover:text-[#8AF089] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl bg-[#060B08] border border-[#1D3022] px-3.5 py-2.5 text-sm text-white placeholder-[#5A6E5E] focus:outline-none focus:border-[#76E875]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-[#76E875] text-[#051308] font-semibold text-sm hover:bg-[#8AF089] disabled:opacity-60 transition-colors cursor-pointer shadow-[0_0_24px_rgba(118,232,117,0.2)]"
                >
                  {loading ? 'Verifying...' : 'Sign In to Admin Console'}
                </button>
              </form>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-[#1A291C]" />
                <span className="px-3 text-[11px] text-[#6F8273]">
                  or continue with Google
                </span>
                <div className="flex-1 border-t border-[#1A291C]" />
              </div>

              <button
                type="button"
                disabled={googleLoading || loading}
                onClick={handleGoogleAdminSignIn}
                className="w-full py-2.5 px-4 rounded-xl border border-[#1D3022] bg-[#060B08] hover:bg-[#0D1812] hover:border-[#2B4631] text-[#D1DBD5] hover:text-white font-medium text-xs transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
              >
                {googleLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Waiting for Google...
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
                    Continue with Admin Google Account
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="text-center text-xs text-[#6F8273]">
        Swift MM Escrow Administration
      </div>
    </div>
  );
}
