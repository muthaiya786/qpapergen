import React, { useEffect, useState } from 'react';
import { BarChart3, Download, History, Save, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AuditLogItem, Institution } from '../types';

interface ReportsPayload {
  departmentStats: Array<{
    id: number;
    code: string;
    name: string;
    subjects: number;
    questions: number;
    papers: number;
    approvedPapers: number;
    pendingPapers: number;
  }>;
  facultyStats: Array<{
    id: number;
    name: string;
    email: string;
    role: string;
    department: string;
    questionsCreated: number;
    papersCreated: number;
  }>;
  subjectStats: Array<{
    id: number;
    code: string;
    title: string;
    questionCount: number;
    aiCount: number;
    paperCount: number;
  }>;
  aiStats: Array<{
    id: number;
    date: string;
    model: string;
    actionType: string;
    requested: number;
    generated: number;
    status: string;
  }>;
}

export const ReportsView: React.FC = () => {
  const { apiFetch, apiDownload } = useAuth();
  const [data, setData] = useState<ReportsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ReportsPayload>('/api/reports')
      .then(setData)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load reports.'));
  }, []);

  if (error) return <div className="p-6 text-sm text-red-600">{error}</div>;
  if (!data) return <div className="p-6 text-sm text-slate-500">Generating analytics reports...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Institutional Reports &amp; AI Usage
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Department, faculty, subject question bank, and Gemini AI generation analytics.
          </p>
        </div>
        <button
          type="button"
          onClick={() => apiDownload('/api/reports/export-excel', 'ExamCraft_Institutional_Reports.xlsx')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer self-start"
        >
          <Download className="w-4 h-4" />
          <span>Export Reports (.xlsx)</span>
        </button>
      </div>

      {/* Department Summary */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-indigo-600" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Department-Wise Examination Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3 text-right">Subjects</th>
                <th className="px-5 py-3 text-right">Question Bank</th>
                <th className="px-5 py-3 text-right">Total Papers</th>
                <th className="px-5 py-3 text-right">Approved</th>
                <th className="px-5 py-3 text-right">Pending Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.departmentStats.map((d) => (
                <tr key={d.id}>
                  <td className="px-5 py-3 font-medium">
                    <span className="font-mono text-xs text-indigo-600 mr-2">{d.code}</span>
                    {d.name}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">{d.subjects}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">{d.questions}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">{d.papers}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-emerald-600 font-semibold">
                    {d.approvedPapers}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-amber-600">{d.pendingPapers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Faculty Activity Report
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {data.facultyStats.map((f) => (
              <div key={f.id} className="px-6 py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-white">{f.name}</div>
                  <div className="text-slate-500">{f.role} · {f.department}</div>
                </div>
                <div className="font-mono text-right tabular-nums">
                  <div>{f.questionsCreated} questions</div>
                  <div className="text-slate-500">{f.papersCreated} papers</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recent AI Usage Log
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {data.aiStats.length === 0 ? (
              <div className="p-6 text-center text-slate-500">No AI generation requests logged yet.</div>
            ) : (
              data.aiStats.slice(0, 12).map((a) => (
                <div key={a.id} className="px-6 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {a.actionType} · {a.model}
                    </div>
                    <div className="text-slate-500 font-mono">{a.date}</div>
                  </div>
                  <div className="font-mono text-right tabular-nums">
                    <span className={a.status === 'SUCCESS' ? 'text-emerald-600' : 'text-red-600'}>
                      {a.generated}/{a.requested} ({a.status})
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AuditLogsView: React.FC = () => {
  const { apiFetch } = useAuth();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);

  useEffect(() => {
    apiFetch<AuditLogItem[]>('/api/audit-logs').then(setLogs).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Security &amp; Audit Logs</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Immutable trail of account changes, AI generation, paper approvals, exports, and sharing actions.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-600" />
          <span className="font-display text-base font-bold">Recent Events ({logs.length})</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500">
              <tr>
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-5 py-3">User &amp; Role</th>
                <th className="px-5 py-3">Action</th>
                <th className="px-5 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-5 py-3 font-mono text-slate-500 whitespace-nowrap tabular-nums">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="px-5 py-3">
                    <div className="font-medium text-slate-900 dark:text-white">{l.userEmail}</div>
                    <div className="text-slate-500">{l.userRole}</div>
                  </td>
                  <td className="px-5 py-3 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                    {l.action}
                  </td>
                  <td className="px-5 py-3 text-slate-700 dark:text-slate-300">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const SettingsView: React.FC = () => {
  const { dbUser, effectiveRole, institution, apiFetch, refreshContext } = useAuth();
  const [profile, setProfile] = useState({
    fullName: dbUser?.fullName || '',
    designation: dbUser?.designation || '',
    phone: dbUser?.phone || '',
  });
  const [instForm, setInstForm] = useState<Partial<Institution>>(institution || {});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (institution) setInstForm(institution);
  }, [institution]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/api/me/profile', { method: 'PUT', body: JSON.stringify(profile) });
      await refreshContext();
      setMessage('Personal profile updated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  const saveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/api/institution', { method: 'PUT', body: JSON.stringify(instForm) });
      await refreshContext();
      setMessage('Institution profile and governance policies saved.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save institution settings.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Profile &amp; Institution Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Manage your profile details{effectiveRole === 'ADMIN' ? ' and college-wide paper governance settings' : ''}.
        </p>
      </div>

      {message && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <form
        onSubmit={saveProfile}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-w-2xl"
      >
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">My Profile</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input
              type="text"
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Designation</label>
            <input
              type="text"
              value={profile.designation}
              onChange={(e) => setProfile({ ...profile, designation: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save Profile</span>
        </button>
      </form>

      {effectiveRole === 'ADMIN' && (
        <form
          onSubmit={saveInstitution}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-indigo-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Institution Profile &amp; Governance Policies
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium mb-1">Institution Name</label>
              <input
                type="text"
                value={instForm.name || ''}
                onChange={(e) => setInstForm({ ...instForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Short Code</label>
              <input
                type="text"
                value={instForm.shortName || ''}
                onChange={(e) => setInstForm({ ...instForm, shortName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Default Paper Header</label>
              <input
                type="text"
                value={instForm.defaultHeaderText || ''}
                onChange={(e) => setInstForm({ ...instForm, defaultHeaderText: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Default Footer Text</label>
              <input
                type="text"
                value={instForm.defaultFooterText || ''}
                onChange={(e) => setInstForm({ ...instForm, defaultFooterText: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Daily AI Generation Limit</label>
              <input
                type="number"
                min={1}
                value={instForm.aiDailyLimit || 50}
                onChange={(e) => setInstForm({ ...instForm, aiDailyLimit: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(instForm.allowHodManageFaculty)}
                onChange={(e) => setInstForm({ ...instForm, allowHodManageFaculty: e.target.checked })}
              />
              <span>Allow HODs to manage department faculty &amp; subject allocations</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(instForm.allowHodManageSyllabus)}
                onChange={(e) => setInstForm({ ...instForm, allowHodManageSyllabus: e.target.checked })}
              />
              <span>Allow HODs to manage department subjects &amp; syllabi</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(instForm.allowFacultySelfApprove)}
                onChange={(e) => setInstForm({ ...instForm, allowFacultySelfApprove: e.target.checked })}
              />
              <span>Allow faculty to self-approve papers (not recommended)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(instForm.requireApprovalForAll)}
                onChange={(e) => setInstForm({ ...instForm, requireApprovalForAll: e.target.checked })}
              />
              <span>Require HOD approval before final exam distribution</span>
            </label>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Institution Settings</span>
          </button>
        </form>
      )}
    </div>
  );
};
