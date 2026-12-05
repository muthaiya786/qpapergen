import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onIdTokenChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { Department, Institution, UserProfile, UserRole } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  loading: boolean;
  authError: string | null;
  dbUser: UserProfile | null;
  effectiveRole: UserRole;
  effectiveDepartmentId: number | null;
  canSimulateRoles: boolean;
  institution: Institution | null;
  departments: Department[];
  assignedSubjectIds: number[];
  unreadNotifications: number;
  darkMode: boolean;
  toggleDarkMode: () => void;
  setSimulatedRole: (role: UserRole, deptId?: number | null) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshContext: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  apiDownload: (url: string, filename: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [dbUser, setDbUser] = useState<UserProfile | null>(null);
  const [effectiveRole, setEffectiveRole] = useState<UserRole>('FACULTY');
  const [effectiveDepartmentId, setEffectiveDepartmentId] = useState<number | null>(null);
  const [canSimulateRoles, setCanSimulateRoles] = useState(false);
  const [simRoleOverride, setSimRoleOverride] = useState<UserRole | null>(null);
  const [simDeptOverride, setSimDeptOverride] = useState<number | null>(null);

  const [institution, setInstitution] = useState<Institution | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [assignedSubjectIds, setAssignedSubjectIds] = useState<number[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [darkMode, setDarkMode] = useState(false);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      return next;
    });
  }, []);

  const buildHeaders = useCallback(
    (token: string, extra?: HeadersInit): Headers => {
      const headers = new Headers(extra);
      headers.set('Authorization', `Bearer ${token}`);
      if (simRoleOverride) {
        headers.set('X-View-As-Role', simRoleOverride);
      }
      if (simDeptOverride !== null) {
        headers.set('X-View-As-Dept', String(simDeptOverride));
      }
      return headers;
    },
    [simRoleOverride, simDeptOverride]
  );

  const fetchMe = useCallback(
    async (token: string) => {
      try {
        const res = await fetch('/api/me', {
          headers: buildHeaders(token),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to authenticate workspace profile.');
        }
        setDbUser(data.user);
        setEffectiveRole(data.effectiveRole);
        setEffectiveDepartmentId(data.effectiveDepartmentId);
        setCanSimulateRoles(Boolean(data.canSimulateRoles));
        setInstitution(data.institution);
        setDepartments(data.departments || []);
        setAssignedSubjectIds(data.assignedSubjectIds || []);
        setUnreadNotifications(data.unreadNotifications || 0);
        setAuthError(null);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Authentication failed.';
        setAuthError(msg);
      }
    },
    [buildHeaders]
  );

  useEffect(() => {
    const unsub = onIdTokenChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const token = await user.getIdToken();
        setIdToken(token);
        await fetchMe(token);
      } else {
        setIdToken(null);
        setDbUser(null);
        setInstitution(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [fetchMe]);

  useEffect(() => {
    if (idToken && firebaseUser) {
      fetchMe(idToken);
    }
  }, [simRoleOverride, simDeptOverride, idToken, firebaseUser, fetchMe]);

  const setSimulatedRole = useCallback((role: UserRole, deptId?: number | null) => {
    setSimRoleOverride(role);
    setSimDeptOverride(deptId ?? null);
  }, []);

  const refreshContext = useCallback(async () => {
    if (firebaseUser) {
      const token = await firebaseUser.getIdToken();
      setIdToken(token);
      await fetchMe(token);
    }
  }, [firebaseUser, fetchMe]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
    }
  }, []);

  const logout = useCallback(async () => {
    setSimRoleOverride(null);
    setSimDeptOverride(null);
    await signOut(auth);
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      if (!firebaseUser) {
        throw new Error('You must be signed in to perform this action.');
      }
      const token = await firebaseUser.getIdToken();
      const headers = buildHeaders(token, options.headers);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(url, { ...options, headers });
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = { error: text || 'Unexpected server response' };
      }
      if (!res.ok) {
        throw new Error(String(json.error || `Request failed (${res.status})`));
      }
      return json as T;
    },
    [firebaseUser, buildHeaders]
  );

  const apiDownload = useCallback(
    async (url: string, filename: string) => {
      if (!firebaseUser) throw new Error('Authentication required.');
      const token = await firebaseUser.getIdToken();
      const headers = buildHeaders(token);
      const res = await fetch(url, { headers });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Download failed.' }));
        throw new Error(err.error || 'Download failed.');
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    },
    [firebaseUser, buildHeaders]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        loading,
        authError,
        dbUser,
        effectiveRole,
        effectiveDepartmentId,
        canSimulateRoles,
        institution,
        departments,
        assignedSubjectIds,
        unreadNotifications,
        darkMode,
        toggleDarkMode,
        setSimulatedRole,
        loginWithGoogle,
        logout,
        refreshContext,
        apiFetch,
        apiDownload,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
