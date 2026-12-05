import React, { useEffect, useState } from 'react';
import { Link2, Trash2, UserPlus, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { Department, FacultyAllocation, Subject, UserProfile } from '../types';

export const UsersAndAllocationsView: React.FC = () => {
  const { apiFetch, effectiveRole, effectiveDepartmentId } = useAuth();
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [allocations, setAllocations] = useState<FacultyAllocation[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [newUser, setNewUser] = useState({
    email: '',
    fullName: '',
    role: 'FACULTY',
    departmentId: '',
    designation: 'Assistant Professor',
  });

  const [allocForm, setAllocForm] = useState({ facultyUserId: '', subjectId: '' });

  const loadAll = async () => {
    try {
      const [uRes, acRes] = await Promise.all([
        apiFetch<{ users: UserProfile[]; allocations: FacultyAllocation[] }>('/api/users'),
        apiFetch<{ departments: Department[]; subjects: Subject[] }>('/api/academic-setup'),
      ]);
      setUsersList(uRes.users);
      setAllocations(uRes.allocations);
      setDepartments(acRes.departments);
      setSubjects(acRes.subjects);

      if (acRes.departments.length > 0 && !newUser.departmentId) {
        setNewUser((u) => ({
          ...u,
          departmentId: String(effectiveDepartmentId || acRes.departments[0].id),
        }));
      }
      if (uRes.users.length > 0 && !allocForm.facultyUserId) {
        const fac = uRes.users.find((x) => x.role === 'FACULTY') || uRes.users[0];
        setAllocForm((a) => ({ ...a, facultyUserId: String(fac.id) }));
      }
      if (acRes.subjects.length > 0 && !allocForm.subjectId) {
        setAllocForm((a) => ({ ...a, subjectId: String(acRes.subjects[0].id) }));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load staff directory.');
    }
  };

  useEffect(() => {
    loadAll();
  }, [effectiveRole, effectiveDepartmentId]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/api/users', { method: 'POST', body: JSON.stringify(newUser) });
      setNewUser((u) => ({ ...u, email: '', fullName: '' }));
      setSuccess('Staff account provisioned. They will receive this role upon Google Sign-In.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to provision user.');
    }
  };

  const handleToggleActive = async (u: UserProfile) => {
    setError(null);
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    }
  };

  const handleRoleChange = async (u: UserProfile, nextRole: string) => {
    setError(null);
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ role: nextRole }),
      });
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/api/allocations', { method: 'POST', body: JSON.stringify(allocForm) });
      setSuccess('Subject allocated to faculty member.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to assign subject.');
    }
  };

  const handleRemoveAlloc = async (id: number) => {
    try {
      await apiFetch(`/api/allocations/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove allocation.');
    }
  };

  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const userMap = new Map(usersList.map((u) => [u.id, u]));
  const subMap = new Map(subjects.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          HOD, Faculty &amp; Subject Allocations
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Manage department accounts, activate or deactivate access, and assign teaching subjects to faculty.
        </p>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Users Table */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Staff &amp; Role Directory ({usersList.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Name &amp; Email</th>
                  <th className="px-5 py-3 font-semibold">Role</th>
                  <th className="px-5 py-3 font-semibold">Department</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {usersList.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900 dark:text-white">{u.fullName || 'Pending Sign-In'}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      {effectiveRole === 'ADMIN' ? (
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        >
                          <option value="ADMIN">ADMIN</option>
                          <option value="HOD">HOD</option>
                          <option value="FACULTY">FACULTY</option>
                        </select>
                      ) : (
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{u.role}</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      {u.departmentId ? deptMap.get(u.departmentId)?.code || 'Dept' : 'All'}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`text-xs font-semibold ${u.isActive ? 'text-emerald-600' : 'text-red-600'}`}>
                        {u.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(u)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Invite User Form */}
        <form
          onSubmit={handleCreateUser}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 self-start"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-indigo-600" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Add HOD or Faculty Account
            </h3>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Institutional Email</label>
            <input
              type="email"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              placeholder="faculty@college.edu"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input
              type="text"
              value={newUser.fullName}
              onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
              placeholder="Dr. Kavitha Raman"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Role</label>
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="FACULTY">Faculty</option>
                {effectiveRole === 'ADMIN' && <option value="HOD">HOD</option>}
                {effectiveRole === 'ADMIN' && <option value="ADMIN">Admin</option>}
              </select>
            </div>
            {effectiveRole === 'ADMIN' && (
              <div>
                <label className="block text-xs font-medium mb-1">Department</label>
                <select
                  value={newUser.departmentId}
                  onChange={(e) => setNewUser({ ...newUser, departmentId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.code}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Designation</label>
            <input
              type="text"
              value={newUser.designation}
              onChange={(e) => setNewUser({ ...newUser, designation: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            Provision Account
          </button>
        </form>
      </div>

      {/* Subject Allocations */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-indigo-600" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Faculty Subject Allocations
            </h2>
          </div>

          <form onSubmit={handleAllocate} className="flex flex-wrap items-center gap-2.5">
            <select
              value={allocForm.facultyUserId}
              onChange={(e) => setAllocForm({ ...allocForm, facultyUserId: e.target.value })}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {usersList.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName || u.email} ({u.role})
                </option>
              ))}
            </select>
            <select
              value={allocForm.subjectId}
              onChange={(e) => setAllocForm({ ...allocForm, subjectId: e.target.value })}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.title}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Assign Subject
            </button>
          </form>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {allocations.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">No subject allocations configured yet.</div>
          ) : (
            allocations.map((a) => {
              const fac = userMap.get(a.facultyUserId);
              const sub = subMap.get(a.subjectId);
              if (!fac && !sub) return null;
              return (
                <div key={a.id} className="py-3 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {fac?.fullName || fac?.email || `User #${a.facultyUserId}`}
                    </span>
                    <span className="mx-2 text-slate-400">→</span>
                    <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400 mr-1.5">
                      {sub?.code}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">{sub?.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAlloc(a.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label="Remove allocation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
