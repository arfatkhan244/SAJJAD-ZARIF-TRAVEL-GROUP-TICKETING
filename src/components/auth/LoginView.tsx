import { useEffect, useState, type FormEvent } from 'react';
import {
  Plane,
  Lock,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Mail,
  CheckCircle2,
  AlertTriangle,
  Building2,
} from 'lucide-react';
import {
  loginWithEmailAndPassword,
  loginWithGoogle,
  registerNewAgency,
  resolveCurrentPortalUser,
  sendFirebasePasswordReset,
} from '../../services/firebasePortal.ts';
import type { PortalUser } from '../../types/portal.ts';

interface LoginViewProps {
  missingEnvVars?: string[];
  firebaseReady?: boolean;
  firebaseError?: string | null;
  pendingGoogleProfile?: { email: string; name: string } | null;
  onCancelGoogleOnboarding?: () => void;
  onAuthenticated: (user: PortalUser) => void;
}

type AuthTab = 'login' | 'register' | 'forgot';

export function LoginView({
  missingEnvVars = [],
  firebaseReady = true,
  firebaseError = null,
  pendingGoogleProfile = null,
  onCancelGoogleOnboarding,
  onAuthenticated,
}: LoginViewProps) {
  const [tab, setTab] = useState<AuthTab>(pendingGoogleProfile ? 'register' : 'login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Login State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Registration State
  const [regForm, setRegForm] = useState({
    agencyName: '',
    ownerName: pendingGoogleProfile?.name || '',
    email: pendingGoogleProfile?.email || '',
    phone: '',
    whatsapp: '',
    businessAddress: '',
    username: pendingGoogleProfile?.email ? pendingGoogleProfile.email.split('@')[0] : '',
    password: '',
  });

  // Forgot Password State
  const [forgotEmail, setForgotEmail] = useState('');

  useEffect(() => {
    if (pendingGoogleProfile) {
      setTab('register');
      setRegForm((prev) => ({
        ...prev,
        ownerName: prev.ownerName || pendingGoogleProfile.name,
        email: pendingGoogleProfile.email || prev.email,
        username:
          prev.username ||
          (pendingGoogleProfile.email ? pendingGoogleProfile.email.split('@')[0] : ''),
      }));
    }
  }, [pendingGoogleProfile]);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const user = await loginWithEmailAndPassword(email, password);
      onAuthenticated(user);
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await loginWithGoogle();
      if (res.status === 'authenticated' && res.user) {
        onAuthenticated(res.user);
        return;
      }
      setTab('register');
      setRegForm((prev) => ({
        ...prev,
        email: res.googleEmail || prev.email,
        ownerName: res.googleName || prev.ownerName,
        username: res.googleEmail ? res.googleEmail.split('@')[0] : prev.username,
      }));
      setSuccessMsg(
        'Google account verified. Complete your travel agency details below to submit your Pending Approval registration.'
      );
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const useGoogleSession = Boolean(pendingGoogleProfile);
      const res = await registerNewAgency({
        ...regForm,
        useExistingSignedInUser: useGoogleSession,
      });

      if (useGoogleSession) {
        const user = await resolveCurrentPortalUser();
        if (user) {
          onAuthenticated(user);
          return;
        }
      }

      setSuccessMsg(res.message);
      setRegForm({
        agencyName: '',
        ownerName: '',
        email: '',
        phone: '',
        whatsapp: '',
        businessAddress: '',
        username: '',
        password: '',
      });
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await sendFirebasePasswordReset(forgotEmail);
      setSuccessMsg(res.message);
    } catch (err: any) {
      setError(err.message || 'Failed to send password reset email.');
    } finally {
      setLoading(false);
    }
  };

  const flightArcPattern = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='140' viewBox='0 0 180 140' fill='none'%3E%3Cpath d='M16 106C54 58 118 54 162 96' stroke='%2394A3B8' stroke-opacity='0.18' stroke-width='1.2' stroke-dasharray='4 4'/%3E%3Ccircle cx='16' cy='106' r='2' fill='%2394A3B8' fill-opacity='0.22'/%3E%3Ccircle cx='162' cy='96' r='2' fill='%2394A3B8' fill-opacity='0.22'/%3E%3C/svg%3E")`;

  if (tab === 'forgot') {
    return (
      <div
        className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden"
        style={{
          backgroundImage: `radial-gradient(circle at 12% 14%, rgba(219, 234, 254, 0.55) 0%, transparent 42%), radial-gradient(circle at 88% 88%, rgba(226, 232, 240, 0.5) 0%, transparent 45%), ${flightArcPattern}`,
          backgroundSize: '100% 100%, 100% 100%, 180px 140px',
        }}
      >
        <main className="w-full max-w-[440px]">
          <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_14px_40px_rgba(11,25,44,0.06)] px-7 py-8 sm:px-9 sm:py-9">
            {/* Brand Header */}
            <div className="text-center pb-6 border-b border-[#E2E8F0]">
              <div className="w-11 h-11 rounded-lg bg-[#0B192C] text-white flex items-center justify-center mx-auto mb-3.5">
                <Plane className="w-5 h-5" />
              </div>
              <h1 className="font-display text-lg font-bold tracking-tight text-[#0B192C] uppercase">
                GROUP TICKETING PORTAL
              </h1>
              <p className="text-xs text-[#64748B] mt-1">
                Manage your group bookings with ease.
              </p>
            </div>

            {/* Reset Password Body */}
            <div className="pt-7 text-center">
              <div className="w-11 h-11 rounded-lg bg-[#EFF6FF] border border-[#DBEAFE] text-[#1E3E62] flex items-center justify-center mx-auto mb-4">
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                  <rect x="9.5" y="11" width="5" height="4" rx="1" />
                  <path d="M10.5 11V9.8a1.5 1.5 0 0 1 3 0V11" />
                </svg>
              </div>

              <h2 className="font-display text-2xl font-bold text-[#0B192C] tracking-tight text-balance">
                Forgot Password?
              </h2>
              <p className="text-xs sm:text-[13px] text-[#64748B] leading-relaxed mt-2 max-w-[310px] mx-auto">
                Don&apos;t worry! Enter your registered email address and we&apos;ll send you instructions to reset your password.
              </p>
            </div>

            {error && (
              <div className="mt-5 p-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] text-xs flex items-start gap-2 text-left">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {successMsg && (
              <div className="mt-5 p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-xs flex items-start gap-2 text-left">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleForgotRequest} className="mt-6 space-y-4 text-left">
              <div>
                <label
                  htmlFor="forgot-email"
                  className="block text-xs font-semibold text-[#0B192C] mb-1.5"
                >
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Enter your registered email address"
                    className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm text-[#0B192C] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0B192C] focus:ring-2 focus:ring-[#0B192C]/10 transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg bg-[#0B192C] text-white text-xs sm:text-[13px] font-semibold hover:bg-[#1E3E62] disabled:opacity-60 transition-colors flex items-center justify-center cursor-pointer"
              >
                {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
              </button>
            </form>

            {/* Back to Login */}
            <div className="mt-6 pt-5 border-t border-[#E2E8F0] text-center">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                  setSuccessMsg(null);
                }}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#1E3E62] hover:text-[#0B192C] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Login
              </button>
            </div>
          </div>

          <footer className="mt-6 text-center text-xs text-[#64748B]">
            &copy; 2026 Sajjad Zarif Group Ticketing Portal. All rights reserved.
          </footer>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Bar */}
      <header className="bg-[#0B192C] text-white border-b border-[#1E3E62] px-6 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-[#10B981] flex items-center justify-center text-white shrink-0">
            <Plane className="w-4 h-4" />
          </div>
          <span className="font-display font-bold tracking-tight text-sm sm:text-base whitespace-nowrap">
            SAJJAD ZARIF GROUP TICKETING PORTAL
          </span>
        </div>
        <div className="text-xs text-[#CBD5E1] font-medium whitespace-nowrap">
          LIVE B2B DISTRIBUTION · FIREBASE
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Executive Portal Overview */}
        <section className="lg:col-span-6 space-y-6">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#059669] mb-2">
              B2B Airline Seat Allocation &amp; Group Desk
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B192C] leading-tight text-balance">
              Commercial Group Inventory, Reservations &amp; Ticketing Control
            </h1>
            <p className="text-sm text-[#475569] mt-3 leading-relaxed max-w-xl">
              Registered travel agencies access allocated Umrah, Middle East, UK, and international group seat blocks
              with atomic seat holds, real-time expiry countdowns, and unified financial ledgers.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B192C] mb-1">
                <ShieldCheck className="w-4 h-4 text-[#059669]" />
                Server-Authoritative Holds
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Seat deductions, fare calculations, and expiry sweeps run inside atomic Cloud Firestore transactions.
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B192C] mb-1">
                <Building2 className="w-4 h-4 text-[#1E3E62]" />
                Agency Ledger &amp; E-Tickets
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Track partial deposits, print A4 agency confirmations, and download airline-issued e-ticket PDFs.
              </p>
            </div>
          </div>

          {/* Firebase Connectivity / Env Alert (only shown if offline or missing vars) */}
          {(!firebaseReady || missingEnvVars.length > 0 || firebaseError) && (
            <div className="bg-white border border-[#FDE68A] rounded-lg p-5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                <h2 className="text-sm font-bold text-[#0B192C] font-display">Firebase Configuration Notice</h2>
                <span className="px-2 py-0.5 rounded border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] text-[10px] font-semibold uppercase">
                  Check Required
                </span>
              </div>
              {firebaseError && (
                <div className="text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded p-2.5 font-mono text-[11px]">
                  {firebaseError}
                </div>
              )}
              {missingEnvVars.length > 0 && (
                <div className="text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded p-2.5">
                  <span className="font-semibold text-[#0B192C]">Missing environment variables:</span>{' '}
                  <span className="font-mono text-[#1E3E62]">{missingEnvVars.join(', ')}</span>
                </div>
              )}
            </div>
          )}

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-2.5 text-xs">
            <div className="font-bold text-[#0B192C] font-display text-sm">
              Portal Authentication &amp; Approval Policy
            </div>
            <p className="text-[#475569] leading-relaxed">
              New travel agencies register in <strong>Pending Approval</strong> status. Once verified and approved by the
              administrator desk, agencies can submit live group seat reservations.
            </p>
            <div className="text-[11px] text-[#64748B]">
              Sign in with Google or Email/Password (ensure Email/Password is enabled under Firebase Console →
              Authentication → Sign-in method).
            </div>
          </div>
        </section>

        {/* Right: Auth Card */}
        <section className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          {/* Segmented Tabs */}
          <div className="flex border-b border-[#E2E8F0] bg-[#F8FAFC]">
            {[
              { id: 'login' as AuthTab, label: 'Portal Sign In' },
              { id: 'register' as AuthTab, label: 'Agency Registration' },
              { id: 'forgot' as AuthTab, label: 'Reset Password' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={`flex-1 py-3 px-4 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'border-[#0B192C] text-[#0B192C] bg-white'
                    : 'border-transparent text-[#64748B] hover:text-[#0B192C]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="p-6">
            {error && (
              <div className="mb-4 p-3 rounded border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {successMsg && (
              <div className="mb-4 p-3 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {tab === 'login' && (
              <div className="space-y-4">
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="bookings@agency.com"
                      className="w-full h-10 px-3 rounded border border-[#CBD5E1] text-sm text-[#0B192C] focus:outline-none focus:border-[#1E3E62]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1.5">Password</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your portal password"
                      className="w-full h-10 px-3 rounded border border-[#CBD5E1] text-sm text-[#0B192C] focus:outline-none focus:border-[#1E3E62]"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSuccessMsg(null);
                        if (email.trim() && !forgotEmail) {
                          setForgotEmail(email.trim());
                        }
                        setTab('forgot');
                      }}
                      className="text-[#1E3E62] hover:underline font-medium cursor-pointer"
                    >
                      Forgot password?
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('register')}
                      className="text-[#059669] hover:underline font-semibold cursor-pointer"
                    >
                      Register new travel agency
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 rounded bg-[#0B192C] text-white text-xs font-semibold hover:bg-[#1E3E62] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    {loading ? 'Signing In...' : 'Sign In to Portal'}
                  </button>
                </form>

                <div className="relative py-1 flex items-center">
                  <div className="flex-grow border-t border-[#E2E8F0]" />
                  <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-[#64748B]">or</span>
                  <div className="flex-grow border-t border-[#E2E8F0]" />
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="w-full h-10 rounded border border-[#CBD5E1] bg-white text-[#0B192C] text-xs font-semibold hover:bg-[#F8FAFC] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                  Continue with Google (Admin / Agent)
                </button>
              </div>
            )}

            {tab === 'register' && (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="text-xs text-[#64748B]">
                    New travel agencies remain in <strong>Pending Approval</strong> status until verified by an administrator.
                  </div>
                  {pendingGoogleProfile && onCancelGoogleOnboarding && (
                    <button
                      type="button"
                      onClick={onCancelGoogleOnboarding}
                      className="text-[11px] text-[#D42026] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Switch Account
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1">Agency Name *</label>
                    <input
                      type="text"
                      required
                      value={regForm.agencyName}
                      onChange={(e) => setRegForm({ ...regForm, agencyName: e.target.value })}
                      placeholder="Safina Tours & Travels"
                      className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1">Owner / Agent Name *</label>
                    <input
                      type="text"
                      required
                      value={regForm.ownerName}
                      onChange={(e) => setRegForm({ ...regForm, ownerName: e.target.value })}
                      placeholder="Muhammad Tariq"
                      className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      disabled={Boolean(pendingGoogleProfile)}
                      value={regForm.email}
                      onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                      placeholder="desk@safinatours.com"
                      className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs disabled:bg-[#F1F5F9]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1">Username *</label>
                    <input
                      type="text"
                      required
                      value={regForm.username}
                      onChange={(e) => setRegForm({ ...regForm, username: e.target.value })}
                      placeholder="safina_tours"
                      className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1">Phone Number *</label>
                    <input
                      type="tel"
                      required
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                      placeholder="+92 51 1234567"
                      className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1">WhatsApp Number *</label>
                    <input
                      type="tel"
                      required
                      value={regForm.whatsapp}
                      onChange={(e) => setRegForm({ ...regForm, whatsapp: e.target.value })}
                      placeholder="+92 300 1234567"
                      className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0B192C] mb-1">Business Address *</label>
                  <input
                    type="text"
                    required
                    value={regForm.businessAddress}
                    onChange={(e) => setRegForm({ ...regForm, businessAddress: e.target.value })}
                    placeholder="Office #12, Blue Area, Islamabad"
                    className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs"
                  />
                </div>

                {!pendingGoogleProfile && (
                  <div>
                    <label className="block text-xs font-semibold text-[#0B192C] mb-1">Password (min 6 chars) *</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={regForm.password}
                      onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                      placeholder="Create a secure password"
                      className="w-full h-9 px-3 rounded border border-[#CBD5E1] text-xs"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-10 rounded bg-[#10B981] text-white text-xs font-semibold hover:bg-[#059669] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? 'Submitting Registration...' : 'Submit Agency Registration'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            )}

          </div>
        </section>
      </main>
    </div>
  );
}
