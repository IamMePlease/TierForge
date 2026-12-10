import React, { useState } from 'react';
import { ArrowLeft, KeyRound, MailCheck, UserPlus, X } from 'lucide-react';
import { setAuthSession } from '../lib/authClient.ts';
import { useToast } from './ToastProvider.tsx';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onSuccess?: () => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  onClose,
  onSuccess,
}: AuthModalProps) {
  const { showToast } = useToast();
  const [step, setStep] = useState<'login' | 'register' | 'verify'>(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [verifyEmail, setVerifyEmail] = useState('');
  const [code, setCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const json = await res.json();
      if (res.status === 403 && json.requiresVerification) {
        setVerifyEmail(json.email);
        setPreviewCode(json.previewCode ?? null);
        setStep('verify');
        showToast('Verification code sent to your email', 'info');
        return;
      }
      if (!res.ok) {
        setError(json.error || 'Failed to sign in.');
        return;
      }
      setAuthSession(json.token, json.user);
      showToast(`Signed in as @${json.user.username}`, 'success');
      onSuccess?.();
      onClose();
    } catch {
      setError('Network error while signing in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, username, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to create account.');
        return;
      }
      setVerifyEmail(json.email);
      setPreviewCode(json.previewCode ?? null);
      setCode('');
      setStep('verify');
      showToast('Verification code sent to your email', 'info');
    } catch {
      setError('Network error while creating account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verifyEmail, code }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Verification failed.');
        return;
      }
      setAuthSession(json.token, json.user);
      showToast(`Email verified — welcome @${json.user.username}`, 'success');
      onSuccess?.();
      onClose();
    } catch {
      setError('Network error while verifying code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/resend-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verifyEmail }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not resend code.');
        return;
      }
      setPreviewCode(json.previewCode ?? null);
      showToast('Sent a fresh 6-digit verification code', 'info');
    } catch {
      setError('Network error while resending code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h2 className="text-lg font-display font-semibold">
            {step === 'verify'
              ? 'Verify Your Email'
              : step === 'register'
                ? 'Create Account'
                : 'Sign In'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {step !== 'verify' && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep('login');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  step === 'login'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep('register');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                  step === 'register'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-950/70 border border-red-800/80 text-xs text-red-200">
              {error}
            </div>
          )}

          {step === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label htmlFor="login-ident" className="block text-xs font-medium text-slate-300 mb-1">
                  Email or Username
                </label>
                <input
                  id="login-ident"
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com or creator_name"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div>
                <label htmlFor="login-pass" className="block text-xs font-medium text-slate-300 mb-1">
                  Password
                </label>
                <input
                  id="login-pass"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold text-sm disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4" />
                {submitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          )}

          {step === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div>
                <label htmlFor="reg-username" className="block text-xs font-medium text-slate-300 mb-1">
                  Username
                </label>
                <input
                  id="reg-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={24}
                  pattern="[a-zA-Z0-9_]{3,24}"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="tier_architect"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  3–24 characters using letters, numbers, or underscores.
                </p>
              </div>

              <div>
                <label htmlFor="reg-pass" className="block text-xs font-medium text-slate-300 mb-1">
                  Password
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold text-sm disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                {submitting ? 'Sending Code...' : 'Create Account & Send Code'}
              </button>
            </form>
          )}

          {step === 'verify' && (
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <MailCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-300 space-y-1">
                  <p>
                    Enter the 6-digit verification code sent to{' '}
                    <span className="font-semibold text-white">{verifyEmail}</span>.
                  </p>
                  <p className="text-slate-500">Code expires in 15 minutes.</p>
                </div>
              </div>

              {previewCode && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs text-amber-200 flex items-center justify-between gap-2">
                  <span>Email delivery preview code:</span>
                  <button
                    type="button"
                    onClick={() => setCode(previewCode)}
                    className="font-mono font-bold text-sm text-amber-300 tracking-widest hover:underline"
                    title="Click to fill verification code"
                  >
                    {previewCode}
                  </button>
                </div>
              )}

              <div>
                <label htmlFor="verify-code" className="block text-xs font-medium text-slate-300 mb-1">
                  6-Digit Verification Code
                </label>
                <input
                  id="verify-code"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-4 py-3 text-center font-mono text-xl tracking-[0.4em] text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || code.length !== 6}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold text-sm disabled:opacity-50"
              >
                {submitting ? 'Verifying...' : 'Verify & Sign In'}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep('register');
                  }}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleResend}
                  className="text-amber-400 hover:text-amber-300 font-medium"
                >
                  Resend code
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
