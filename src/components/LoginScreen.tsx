import React from 'react';
import { ShieldCheck, FileText, Sparkles, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginScreen: React.FC = () => {
  const { loginWithGoogle, authError, loading } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        {/* Left Academic Overview */}
        <div className="lg:col-span-7 p-8 lg:p-10 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shrink-0">
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 3L2 8l10 5 10-5-10-5z" />
                  <path d="M6 10.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-5.5" />
                </svg>
              </div>
              <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                ExamCraft
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight mb-3">
              Centralized UG Question Paper &amp; Examination Management
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed mb-8">
              Prepare syllabus-aligned examination papers, collaborate across departments, enforce pattern rules, and manage HOD review approvals in one workspace.
            </p>

            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Syllabus-Grounded Question Generation</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Generate draft questions mapped to units, topics, and Bloom&apos;s Taxonomy with mandatory faculty verification.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Pattern Validation &amp; HOD Approval</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Automatic verification of section totals, internal Either/Or choices, multi-set papers, and audit trails.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Print-Ready PDF, Editable Word &amp; Secure Sharing</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Export A4 formatted papers and separate permission-restricted answer keys.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Admin · Head of Department (HOD) · Faculty Workspaces
          </div>
        </div>

        {/* Right Sign-In Card */}
        <div className="lg:col-span-5 p-8 lg:p-10 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Institutional Access</span>
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-2">
            Sign in to your account
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            Use your authorized Google institutional account to access your assigned departments, question banks, and papers.
          </p>

          {authError && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={loginWithGoogle}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <svg className="w-4 h-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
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
            <span>{loading ? 'Connecting...' : 'Sign in with Google'}</span>
          </button>

          <p className="mt-6 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            First-time institution owners are automatically provisioned as Administrator. Invited HOD and Faculty emails inherit their configured role upon sign-in.
          </p>
        </div>
      </div>
    </div>
  );
};
