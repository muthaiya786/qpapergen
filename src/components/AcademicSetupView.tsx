import React, { useEffect, useState } from 'react';
import { Plus, Building2, GraduationCap, BookOpen, Calendar } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AcademicYear, Department, Programme, Regulation, Semester, Subject } from '../types';

interface AcademicPayload {
  departments: Department[];
  programmes: Programme[];
  academicYears: AcademicYear[];
  regulations: Regulation[];
  semesters: Semester[];
  subjects: Subject[];
}

export const AcademicSetupView: React.FC<{ globalSearch: string }> = ({ globalSearch }) => {
  const { apiFetch, effectiveRole, effectiveDepartmentId, refreshContext } = useAuth();
  const [data, setData] = useState<AcademicPayload | null>(null);
  const [tab, setTab] = useState<'subjects' | 'departments' | 'programmes' | 'years'>('subjects');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Forms
  const [deptForm, setDeptForm] = useState({ code: '', name: '', description: '' });
  const [progForm, setProgForm] = useState({
    departmentId: '',
    degreeType: 'B.Sc.',
    code: '',
    name: '',
    durationYears: 3,
    totalSemesters: 6,
  });
  const [subForm, setSubForm] = useState({
    departmentId: '',
    programmeId: '',
    regulationId: '',
    semesterId: '',
    code: '',
    title: '',
    credits: 4,
    courseObjectives: '',
  });
  const [yearForm, setYearForm] = useState({ label: '', isCurrent: true });
  const [regForm, setRegForm] = useState({ code: '', name: '', effectiveFromYear: '2026' });

  const loadData = async () => {
    try {
      const res = await apiFetch<AcademicPayload>('/api/academic-setup');
      setData(res);
      if (res.departments.length > 0) {
        const defaultDept = effectiveDepartmentId || res.departments[0].id;
        setProgForm((p) => ({ ...p, departmentId: p.departmentId || String(defaultDept) }));
        setSubForm((s) => ({
          ...s,
          departmentId: s.departmentId || String(defaultDept),
          programmeId: s.programmeId || String(res.programmes[0]?.id || ''),
          regulationId: s.regulationId || String(res.regulations[0]?.id || ''),
          semesterId: s.semesterId || String(res.semesters[0]?.id || ''),
        }));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load academic setup.');
    }
  };

  useEffect(() => {
    loadData();
  }, [effectiveRole, effectiveDepartmentId]);

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/api/departments', { method: 'POST', body: JSON.stringify(deptForm) });
      setDeptForm({ code: '', name: '', description: '' });
      setSuccess('Department created successfully.');
      await loadData();
      await refreshContext();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create department.');
    }
  };

  const handleToggleDept = async (d: Department) => {
    try {
      await apiFetch(`/api/departments/${d.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !d.isActive }),
      });
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update department.');
    }
  };

  const handleCreateProg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/api/programmes', { method: 'POST', body: JSON.stringify(progForm) });
      setProgForm((p) => ({ ...p, code: '', name: '' }));
      setSuccess('UG Programme added successfully.');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create programme.');
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/api/subjects', { method: 'POST', body: JSON.stringify(subForm) });
      setSubForm((s) => ({ ...s, code: '', title: '', courseObjectives: '' }));
      setSuccess('Subject created and mapped.');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create subject.');
    }
  };

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/academic-years', { method: 'POST', body: JSON.stringify(yearForm) });
      setYearForm({ label: '', isCurrent: true });
      setSuccess('Academic year saved.');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add academic year.');
    }
  };

  const handleCreateReg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/regulations', { method: 'POST', body: JSON.stringify(regForm) });
      setRegForm({ code: '', name: '', effectiveFromYear: '2026' });
      setSuccess('Regulation added.');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add regulation.');
    }
  };

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading academic structure...</div>;
  }

  const deptMap = new Map(data.departments.map((d) => [d.id, d]));
  const progMap = new Map(data.programmes.map((p) => [p.id, p]));
  const semMap = new Map(data.semesters.map((s) => [s.id, s]));
  const regMap = new Map(data.regulations.map((r) => [r.id, r]));

  const q = globalSearch.toLowerCase();
  const filteredSubjects = data.subjects.filter(
    (s) => !q || s.code.toLowerCase().includes(q) || s.title.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Departments, Programmes &amp; Subjects
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {effectiveRole === 'FACULTY'
              ? 'View your assigned undergraduate subjects and curriculum metadata.'
              : 'Configure academic departments, UG degrees, regulations, semesters, and courses.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('subjects')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'subjects'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Subjects ({data.subjects.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('programmes')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'programmes'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            UG Programmes ({data.programmes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('departments')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'departments'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Departments ({data.departments.length})
          </button>
          {effectiveRole === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setTab('years')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'years'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Years &amp; Regulations
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
          {success}
        </div>
      )}

      {tab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${effectiveRole === 'FACULTY' ? 'lg:col-span-12' : 'lg:col-span-8'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {effectiveRole === 'FACULTY' ? 'My Assigned Subjects' : 'Course & Subject Directory'}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Code</th>
                    <th className="px-5 py-3 font-semibold">Subject Title</th>
                    <th className="px-5 py-3 font-semibold">Programme</th>
                    <th className="px-5 py-3 font-semibold">Semester</th>
                    <th className="px-5 py-3 font-semibold text-right">Credits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSubjects.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-slate-500 text-sm">
                        No subjects found for your current access scope.
                      </td>
                    </tr>
                  ) : (
                    filteredSubjects.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3.5 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                          {s.code}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-slate-900 dark:text-white">{s.title}</div>
                          <div className="text-xs text-slate-500 truncate max-w-md">{s.courseObjectives}</div>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                          {deptMap.get(s.departmentId)?.code} · {progMap.get(s.programmeId)?.degreeType}{' '}
                          {progMap.get(s.programmeId)?.name}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                          {s.semesterId ? semMap.get(s.semesterId)?.label : '—'} ·{' '}
                          {s.regulationId ? regMap.get(s.regulationId)?.code : '—'}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-right tabular-nums">{s.credits}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {(effectiveRole === 'ADMIN' || effectiveRole === 'HOD') && (
            <form
              onSubmit={handleCreateSubject}
              className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 self-start"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Add Subject</h3>
              {effectiveRole === 'ADMIN' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Department</label>
                  <select
                    value={subForm.departmentId}
                    onChange={(e) => setSubForm({ ...subForm, departmentId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    required
                  >
                    {data.departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">UG Programme</label>
                <select
                  value={subForm.programmeId}
                  onChange={(e) => setSubForm({ ...subForm, programmeId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                >
                  {data.programmes.map((p) => (
                    <option key={p.id} value={p.id}>{p.degreeType} {p.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Semester</label>
                  <select
                    value={subForm.semesterId}
                    onChange={(e) => setSubForm({ ...subForm, semesterId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {data.semesters.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Regulation</label>
                  <select
                    value={subForm.regulationId}
                    onChange={(e) => setSubForm({ ...subForm, regulationId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {data.regulations.map((r) => (
                      <option key={r.id} value={r.id}>{r.code}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Subject Code</label>
                  <input
                    type="text"
                    value={subForm.code}
                    onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
                    placeholder="CS3501"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Credits</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={subForm.credits}
                    onChange={(e) => setSubForm({ ...subForm, credits: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Subject Title</label>
                <input
                  type="text"
                  value={subForm.title}
                  onChange={(e) => setSubForm({ ...subForm, title: e.target.value })}
                  placeholder="Computer Networks"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Course Objectives</label>
                <textarea
                  rows={2}
                  value={subForm.courseObjectives}
                  onChange={(e) => setSubForm({ ...subForm, courseObjectives: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Subject</span>
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'programmes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${effectiveRole === 'FACULTY' ? 'lg:col-span-12' : 'lg:col-span-8'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-indigo-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">UG Programmes</h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.programmes.map((p) => (
                <div key={p.id} className="px-6 py-4 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">
                      {p.degreeType} {p.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Code: {p.code} · Department: {deptMap.get(p.departmentId)?.name}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    {p.durationYears} Years · {p.totalSemesters} Semesters
                  </div>
                </div>
              ))}
            </div>
          </div>

          {(effectiveRole === 'ADMIN' || effectiveRole === 'HOD') && (
            <form
              onSubmit={handleCreateProg}
              className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 self-start"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Add UG Programme</h3>
              {effectiveRole === 'ADMIN' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Department</label>
                  <select
                    value={progForm.departmentId}
                    onChange={(e) => setProgForm({ ...progForm, departmentId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    required
                  >
                    {data.departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Degree Type</label>
                  <select
                    value={progForm.degreeType}
                    onChange={(e) => setProgForm({ ...progForm, degreeType: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="B.Sc.">B.Sc.</option>
                    <option value="B.E.">B.E.</option>
                    <option value="B.Tech.">B.Tech.</option>
                    <option value="B.C.A.">B.C.A.</option>
                    <option value="B.Com.">B.Com.</option>
                    <option value="B.B.A.">B.B.A.</option>
                    <option value="B.A.">B.A.</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Programme Code</label>
                  <input
                    type="text"
                    value={progForm.code}
                    onChange={(e) => setProgForm({ ...progForm, code: e.target.value })}
                    placeholder="BCA-AI"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Programme Name</label>
                <input
                  type="text"
                  value={progForm.name}
                  onChange={(e) => setProgForm({ ...progForm, name: e.target.value })}
                  placeholder="Computer Applications"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Duration (Years)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={progForm.durationYears}
                    onChange={(e) => setProgForm({ ...progForm, durationYears: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Total Semesters</label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={progForm.totalSemesters}
                    onChange={(e) => setProgForm({ ...progForm, totalSemesters: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Programme</span>
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'departments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`${effectiveRole === 'ADMIN' ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden`}>
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">Academic Departments</h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.departments.map((d) => (
                <div key={d.id} className="px-6 py-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">
                      {d.code} — {d.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{d.description || 'Undergraduate academic department'}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-semibold ${d.isActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                      {d.isActive ? 'Active' : 'Inactive'}
                    </span>
                    {effectiveRole === 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() => handleToggleDept(d)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {d.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {effectiveRole === 'ADMIN' && (
            <form
              onSubmit={handleCreateDept}
              className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 self-start"
            >
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">New Department</h3>
              <div>
                <label className="block text-xs font-medium mb-1">Department Code</label>
                <input
                  type="text"
                  value={deptForm.code}
                  onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                  placeholder="MAT"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Department Name</label>
                <input
                  type="text"
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                  placeholder="Department of Mathematics"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  value={deptForm.description}
                  onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Department</span>
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'years' && effectiveRole === 'ADMIN' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-600" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Academic Years</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.academicYears.map((y) => (
                <div key={y.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-mono font-medium">{y.label}</span>
                  <span className="text-xs text-slate-500">{y.isCurrent ? 'Current Active Year' : 'Archived'}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleCreateYear} className="flex gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={yearForm.label}
                onChange={(e) => setYearForm({ ...yearForm, label: e.target.value })}
                placeholder="2027-2028"
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium cursor-pointer">
                Add Year
              </button>
            </form>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Curriculum Regulations</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.regulations.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 mr-2">{r.code}</span>
                    <span>{r.name}</span>
                  </div>
                  <span className="text-xs text-slate-500">From {r.effectiveFromYear}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleCreateReg} className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={regForm.code}
                onChange={(e) => setRegForm({ ...regForm, code: e.target.value })}
                placeholder="R2027"
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
              <input
                type="text"
                value={regForm.name}
                onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                placeholder="Regulation Title"
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium cursor-pointer">
                Add Regulation
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
