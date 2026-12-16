import { FormEvent, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Crown,
  Eye,
  EyeOff,
  GraduationCap,
  Landmark,
  Lock,
  MapPin,
  Sparkles,
  User,
} from 'lucide-react';
import type {
  AdminRole,
  AdminSessionData,
  PortalSession,
  StudentSessionData,
} from '../types/portal';
import { PortalBackground3D } from './three/PortalBackground3D';

interface PortalLoginProps {
  metaError: string | null;
  onLoginSuccess: (session: PortalSession) => void;
}

type LoginDivision = 'student' | 'admin';

const ADMIN_ROLE_OPTIONS: Array<{
  id: AdminRole;
  label: string;
  activeClass: string;
  icon: typeof Building2;
}> = [
  {
    id: 'school',
    label: 'School',
    activeClass:
      'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-md shadow-teal-600/20',
    icon: Building2,
  },
  {
    id: 'block',
    label: 'Block',
    activeClass:
      'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20',
    icon: MapPin,
  },
  {
    id: 'collector_ceo',
    label: 'Collector / CEO',
    activeClass:
      'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md shadow-amber-600/20',
    icon: Crown,
  },
];

export function PortalLogin({ metaError, onLoginSuccess }: PortalLoginProps) {
  const [activeDivision, setActiveDivision] = useState<LoginDivision>('student');

  // Student Division State
  const [studentUserId, setStudentUserId] = useState('');
  const [studentPassword, setStudentPassword] = useState('');
  const [showStudentPass, setShowStudentPass] = useState(false);
  const [studentLoading, setStudentLoading] = useState(false);
  const [studentError, setStudentError] = useState<string | null>(null);

  // Administrator Division State
  const [adminRole, setAdminRole] = useState<AdminRole>('school');
  const [adminUserId, setAdminUserId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const handleStudentSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStudentError(null);

    const uid = studentUserId.trim();
    const pwd = studentPassword.trim();
    if (!uid || !pwd) {
      setStudentError('Enter EMIS Student ID and Password.');
      return;
    }

    setStudentLoading(true);
    try {
      const res = await fetch('/api/login/student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uid, password: pwd }),
      });
      const body = (await res.json()) as StudentSessionData & { error?: string };
      if (!res.ok) {
        setStudentError(body.error ?? 'Invalid Student User ID or Password.');
        return;
      }
      onLoginSuccess(body);
    } catch {
      setStudentError('Unable to reach portal server.');
    } finally {
      setStudentLoading(false);
    }
  };

  const handleAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAdminError(null);

    const uid = adminUserId.trim();
    const pwd = adminPassword.trim();
    if (!uid || !pwd) {
      setAdminError('Enter User ID and Password.');
      return;
    }

    setAdminLoading(true);
    try {
      const res = await fetch('/api/login/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: adminRole, userId: uid, password: pwd }),
      });
      const body = (await res.json()) as AdminSessionData & { error?: string };
      if (!res.ok) {
        setAdminError(body.error ?? 'Invalid Administrator credentials.');
        return;
      }
      onLoginSuccess(body);
    } catch {
      setAdminError('Unable to reach portal server.');
    } finally {
      setAdminLoading(false);
    }
  };

  const isStudent = activeDivision === 'student';

  return (
    <div className="min-h-screen w-full relative overflow-hidden bg-[#dde9f8]">
      <PortalBackground3D activeDivision={activeDivision} />

      <div className="relative z-10 min-h-screen w-full flex items-center justify-center px-4 py-10 pointer-events-none">
        {/* Centered Colorful Semi-Light Login Card */}
        <div className="w-full max-w-[464px] bg-white rounded-2xl overflow-hidden shadow-[0_30px_80px_-16px_rgba(15,35,80,0.34)] ring-1 ring-white/90 pointer-events-auto">
          {/* Rainbow Academic Civic Top Accent Strip */}
          <div
            className="h-2 w-full"
            style={{
              background:
                'linear-gradient(90deg, #f59e0b 0%, #2563eb 35%, #10b981 70%, #7c3aed 100%)',
            }}
          />

          {/* Rich Illustrated Gradient Header Inside Login Card */}
          <div className="relative overflow-hidden bg-gradient-to-br from-[#162f5c] via-[#214685] to-[#0f6b64] px-6 pt-7 pb-6 text-center text-white">
            {/* Subtle Decorative Geometric Academic Motifs */}
            <svg
              aria-hidden="true"
              viewBox="0 0 400 180"
              className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
              preserveAspectRatio="none"
            >
              <circle
                cx="38"
                cy="28"
                r="52"
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.5"
              />
              <circle
                cx="365"
                cy="145"
                r="64"
                fill="none"
                stroke="#6ee7b7"
                strokeWidth="1.5"
              />
              <path
                d="M 290 12 L 325 32 L 290 52 L 255 32 Z"
                fill="none"
                stroke="#93c5fd"
                strokeWidth="1.5"
              />
              <path
                d="M 65 130 Q 190 95 335 140"
                fill="none"
                stroke="#fde68a"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
            </svg>

            <div className="relative z-10">
              <div className="w-20 h-20 mx-auto mb-3.5 rounded-full bg-white p-1.5 flex items-center justify-center ring-4 ring-amber-400/70 shadow-[0_10px_28px_-4px_rgba(0,0,0,0.35)] overflow-hidden">
                <img
                  src="/assets/aistudio/Tamilnadu-Government-Color_bd6d735c.png"
                  alt="Tamil Nadu Government Emblem"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>

              <h1 className="text-xl sm:text-[22px] font-bold tracking-tight text-white drop-shadow-sm">
                Thoothukudi District Administration
              </h1>
              <p className="text-[11px] font-semibold tracking-[0.16em] text-amber-300 mt-1.5 uppercase">
                Student Result &amp; Analytics Portal
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-md bg-white/10 border border-white/15 text-[11px] text-sky-100">
                <Sparkles className="w-3 h-3 text-amber-300" />
                <span>Academic Assessment — 2026</span>
              </div>
            </div>
          </div>

          {/* Colorful Two-Tab Division Switcher */}
          <div
            role="tablist"
            aria-label="Login division"
            className="grid grid-cols-2 bg-slate-100/90 p-1.5 gap-1.5 border-b border-slate-200/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isStudent}
              onClick={() => setActiveDivision('student')}
              className={`h-11 px-3 rounded-lg text-xs sm:text-[13px] flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                isStudent
                  ? 'bg-gradient-to-r from-[#1b3b6f] to-[#2563eb] text-white font-semibold shadow-md shadow-blue-900/20'
                  : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              <GraduationCap
                className={`w-4 h-4 shrink-0 ${
                  isStudent ? 'text-amber-300' : 'text-blue-600'
                }`}
              />
              <span>Student Login</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={!isStudent}
              onClick={() => setActiveDivision('admin')}
              className={`h-11 px-3 rounded-lg text-xs sm:text-[13px] flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                !isStudent
                  ? 'bg-gradient-to-r from-[#0f766e] to-[#059669] text-white font-semibold shadow-md shadow-emerald-900/20'
                  : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-white/70'
              }`}
            >
              <Landmark
                className={`w-4 h-4 shrink-0 ${
                  !isStudent ? 'text-amber-200' : 'text-emerald-600'
                }`}
              />
              <span>Administrator Login</span>
            </button>
          </div>

          {/* Colorful Form Body */}
          <div className="p-6 sm:p-7 bg-gradient-to-b from-white via-[#f9fbff] to-[#f1f6fd]">
            {metaError && (
              <div
                role="alert"
                className="mb-4 px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800"
              >
                {metaError}
              </div>
            )}

            {isStudent ? (
              <form onSubmit={handleStudentSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="student-userid"
                    className="block text-xs font-semibold text-[#1b3b6f] mb-1.5"
                  >
                    EMIS Student ID
                  </label>
                  <div className="relative">
                    <div className="w-8 h-8 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      id="student-userid"
                      type="text"
                      autoComplete="username"
                      value={studentUserId}
                      onChange={(e) => setStudentUserId(e.target.value)}
                      placeholder="Enter 10-digit EMIS ID"
                      className="w-full h-11 pl-11 pr-3.5 text-sm bg-white border border-blue-200/90 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600 font-mono transition-colors shadow-xs"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="student-password"
                    className="block text-xs font-semibold text-[#1b3b6f] mb-1.5"
                  >
                    Password (கடவுச்சொல்)
                  </label>
                  <div className="relative">
                    <div className="w-8 h-8 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="student-password"
                      type={showStudentPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={studentPassword}
                      onChange={(e) => setStudentPassword(e.target.value)}
                      placeholder="last4ofEMIS@birthYear"
                      className="w-full h-11 pl-11 pr-10 text-sm bg-white border border-blue-200/90 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-600 font-mono transition-colors shadow-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowStudentPass((v) => !v)}
                      aria-label={showStudentPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-blue-700 cursor-pointer"
                    >
                      {showStudentPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 rounded-lg bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 border border-emerald-200/90 text-xs text-emerald-900 font-medium leading-relaxed">
                  Password format: Last 4 digits of EMIS @ Birth Year
                </div>

                {studentError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
                  >
                    {studentError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={studentLoading}
                  className="w-full h-11 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#1b3b6f] via-[#2563eb] to-[#0284c7] hover:brightness-110 rounded-lg shadow-lg shadow-blue-700/25 transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <span>
                    {studentLoading
                      ? 'Checking...'
                      : 'View Result (முடிவுகளைப் பார்க்க)'}
                  </span>
                  {!studentLoading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminSubmit} className="space-y-4">
                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Division
                  </span>
                  <div
                    role="tablist"
                    aria-label="Administrator role"
                    className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/70"
                  >
                    {ADMIN_ROLE_OPTIONS.map((opt) => {
                      const active = adminRole === opt.id;
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setAdminRole(opt.id);
                            setAdminError(null);
                          }}
                          className={`py-2 px-2 text-xs rounded-lg transition-all whitespace-nowrap truncate cursor-pointer flex items-center justify-center gap-1.5 ${
                            active
                              ? `${opt.activeClass} font-semibold`
                              : 'text-slate-600 font-medium hover:text-slate-900 hover:bg-white/70'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-userid"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    User ID (பயனர் ஐடி)
                  </label>
                  <div className="relative">
                    <div className="w-8 h-8 rounded-md bg-teal-50 text-teal-700 flex items-center justify-center absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      id="admin-userid"
                      type="text"
                      autoComplete="username"
                      value={adminUserId}
                      onChange={(e) => setAdminUserId(e.target.value)}
                      placeholder={`Enter ${
                        ADMIN_ROLE_OPTIONS.find((r) => r.id === adminRole)?.label
                      } ID`}
                      className="w-full h-11 pl-11 pr-3.5 text-sm bg-white border border-teal-200/90 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600 font-mono transition-colors shadow-xs"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    Password (கடவுச்சொல்)
                  </label>
                  <div className="relative">
                    <div className="w-8 h-8 rounded-md bg-violet-50 text-violet-600 flex items-center justify-center absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      id="admin-password"
                      type={showAdminPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full h-11 pl-11 pr-10 text-sm bg-white border border-teal-200/90 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/25 focus:border-teal-600 font-mono transition-colors shadow-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPass((v) => !v)}
                      aria-label={showAdminPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-teal-700 cursor-pointer"
                    >
                      {showAdminPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {adminError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
                  >
                    {adminError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={adminLoading}
                  className="w-full h-11 px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#0f766e] via-[#059669] to-[#2563eb] hover:brightness-110 rounded-lg shadow-lg shadow-emerald-700/25 transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <span>{adminLoading ? 'Signing in...' : 'Open Dashboard'}</span>
                  {!adminLoading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
