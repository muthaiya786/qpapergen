import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileText,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { NavKey } from './Layout';
import type { AuditLogItem, QuestionPaper } from '../types';

interface DashboardData {
  summary: {
    departmentsCount: number;
    subjectsCount: number;
    questionsCount: number;
    aiQuestionsCount: number;
    papersCount: number;
    pendingReviewCount: number;
    approvedCount: number;
    returnedCount: number;
  };
  statusCounts: Record<string, number>;
  difficultyCounts: Record<string, number>;
  deptBreakdown: Array<{
    code: string;
    name: string;
    questions: number;
    papers: number;
    approved: number;
  }>;
  recentPapers: QuestionPaper[];
  aiUsageCount: number;
  recentAudit: AuditLogItem[];
}

export const DashboardView: React.FC<{ onNavigate: (nav: NavKey) => void }> = ({ onNavigate }) => {
  const { apiFetch, effectiveRole, dbUser } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardData>('/api/dashboard')
      .then((res) => {
        if (active) {
          setData(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch, effectiveRole]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl" />
          <div className="lg:col-span-4 h-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl text-sm text-red-700 dark:text-red-300">
        {error || 'Unable to load dashboard metrics.'}
      </div>
    );
  }

  const { summary, statusCounts, difficultyCounts, deptBreakdown, recentPapers, recentAudit } = data;
  const totalPapers = summary.papersCount || 1;
  const approvedPct = Math.round((summary.approvedCount / totalPapers) * 100);
  const submittedPct = Math.round((summary.pendingReviewCount / totalPapers) * 100);
  const returnedPct = Math.round((summary.returnedCount / totalPapers) * 100);
  const draftPct = Math.max(0, 100 - approvedPct - submittedPct - returnedPct);

  // Donut stroke-dasharray math (circumference = 2 * pi * 58 ≈ 364.4)
  const C = 364.4;
  const seg1 = (approvedPct / 100) * C;
  const seg2 = (submittedPct / 100) * C;
  const seg3 = (returnedPct / 100) * C;
  const seg4 = Math.max(0, C - seg1 - seg2 - seg3);

  // Spline Chart points from deptBreakdown
  const chartDepts = deptBreakdown.length > 0 ? deptBreakdown : [{ code: 'UG', name: 'All', questions: 0, papers: 0, approved: 0 }];
  const maxVal = Math.max(10, ...chartDepts.map((d) => Math.max(d.questions, d.papers * 3)));

  return (
    <div className="space-y-6">
      {/* Header Welcome & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {effectiveRole === 'ADMIN'
              ? 'Institution Examination Overview'
              : effectiveRole === 'HOD'
                ? 'Department Academic Overview'
                : 'Faculty Preparation Workspace'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Signed in as {dbUser?.fullName || dbUser?.email} · {effectiveRole} Access
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('ai-generator')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Generate Questions</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate(effectiveRole === 'HOD' ? 'reviews' : 'builder')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{effectiveRole === 'HOD' ? 'Open Review Queue' : 'Build Question Paper'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Assigned Subjects</p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {summary.subjectsCount}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {summary.departmentsCount} Active Departments
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Question Bank</p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {summary.questionsCount}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {summary.aiQuestionsCount} AI-Assisted · {summary.questionsCount - summary.aiQuestionsCount} Manual
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Awaiting HOD Review</p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {summary.pendingReviewCount}
            </p>
            <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
              {summary.returnedCount} Returned for Revision
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Approved Papers</p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {summary.approvedCount}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Out of {summary.papersCount} Total Papers
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Analytics Row (Vristo-inspired 8/4 Split) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Department Question Bank vs Papers Bar & Trend Comparison */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Department Readiness &amp; Bank Coverage
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Question bank items vs. prepared examination papers across UG departments
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 inline-block" />
                Questions
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                Approved Papers
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {chartDepts.map((d) => {
              const qWidth = Math.min(100, Math.round((d.questions / maxVal) * 100));
              const pWidth = Math.min(100, Math.round(((d.approved * 3) / maxVal) * 100));
              return (
                <div key={d.code} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {d.code} — {d.name}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {d.questions} questions · {d.papers} papers ({d.approved} approved)
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex gap-0.5">
                    <div
                      className="h-full bg-indigo-600 rounded-full transition-all"
                      style={{ width: `${Math.max(4, qWidth)}%` }}
                    />
                    {d.approved > 0 && (
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all"
                        style={{ width: `${Math.max(3, pWidth)}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Difficulty Distribution Summary Bar */}
          <div className="mt-7 pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Easy Questions</div>
              <div className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {difficultyCounts.EASY || 0}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Medium Questions</div>
              <div className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {difficultyCounts.MEDIUM || 0}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Hard Questions</div>
              <div className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {difficultyCounts.HARD || 0}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Paper Workflow Donut Ring */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Papers By Workflow Status
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Current examination review pipeline
            </p>
          </div>

          <div className="my-5 flex items-center justify-center">
            <div className="relative w-44 h-44 flex items-center justify-center">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                <circle cx="70" cy="70" r="58" fill="none" stroke="currentColor" strokeWidth="14" className="text-slate-100 dark:text-slate-800" />
                {summary.papersCount > 0 && (
                  <>
                    <circle
                      cx="70"
                      cy="70"
                      r="58"
                      fill="none"
                      stroke="#16A34A"
                      strokeWidth="14"
                      strokeDasharray={`${seg1} ${C}`}
                      strokeDashoffset={0}
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r="58"
                      fill="none"
                      stroke="#D97706"
                      strokeWidth="14"
                      strokeDasharray={`${seg2} ${C}`}
                      strokeDashoffset={-seg1}
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r="58"
                      fill="none"
                      stroke="#DC2626"
                      strokeWidth="14"
                      strokeDasharray={`${seg3} ${C}`}
                      strokeDashoffset={-(seg1 + seg2)}
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r="58"
                      fill="none"
                      stroke="#4F46E5"
                      strokeWidth="14"
                      strokeDasharray={`${seg4} ${C}`}
                      strokeDashoffset={-(seg1 + seg2 + seg3)}
                    />
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs text-slate-500 dark:text-slate-400">Total</span>
                <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {summary.papersCount}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Approved</span>
              <span className="font-mono font-semibold text-emerald-600 tabular-nums">{statusCounts.APPROVED || 0}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Submitted</span>
              <span className="font-mono font-semibold text-amber-600 tabular-nums">{statusCounts.SUBMITTED || 0}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Returned</span>
              <span className="font-mono font-semibold text-red-600 tabular-nums">{statusCounts.RETURNED || 0}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Draft ({draftPct}%)</span>
              <span className="font-mono font-semibold text-indigo-600 tabular-nums">{statusCounts.DRAFT || 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Papers & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recent Question Papers
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('papers')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              View All Papers
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentPapers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No question papers created yet. Start by opening the Paper Builder.
              </div>
            ) : (
              recentPapers.map((p) => (
                <div key={p.id} className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {p.title}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {p.examType} · {p.setLabel} · v{p.version} · {p.totalMarks} Marks
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      p.status === 'APPROVED'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : p.status === 'SUBMITTED'
                          ? 'text-amber-600 dark:text-amber-400'
                          : p.status === 'RETURNED' || p.status === 'REJECTED'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recent Audit Trail
            </h2>
            {(effectiveRole === 'ADMIN' || effectiveRole === 'HOD') && (
              <button
                type="button"
                onClick={() => onNavigate('audit')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Full Log
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentAudit.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No audit events recorded yet.</div>
            ) : (
              recentAudit.slice(0, 6).map((log) => (
                <div key={log.id} className="px-6 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{log.action}</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {new Date(log.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5 truncate">{log.details}</p>
                  <p className="text-slate-400 mt-0.5">{log.userEmail} · {log.userRole}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
