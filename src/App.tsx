import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginScreen } from './components/LoginScreen';
import { Layout, type NavKey } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { AcademicSetupView } from './components/AcademicSetupView';
import { UsersAndAllocationsView } from './components/UsersAndAllocationsView';
import { SyllabusView } from './components/SyllabusView';
import { QuestionBankView } from './components/QuestionBankView';
import { AiGeneratorView } from './components/AiGeneratorView';
import { PatternsView } from './components/PatternsView';
import { PaperBuilderView } from './components/PaperBuilderView';
import { PapersAndReviewView } from './components/PapersAndReviewView';
import { AuditLogsView, ReportsView, SettingsView } from './components/ReportsAndAuditView';
import type { PaperItem, QuestionPaper } from './types';

const SharedPaperPreview: React.FC<{ token: string; onExit: () => void }> = ({ token, onExit }) => {
  const { apiFetch } = useAuth();
  const [payload, setPayload] = useState<{
    paper: QuestionPaper;
    items: PaperItem[];
    expiresAt: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ paper: QuestionPaper; items: PaperItem[]; expiresAt: string }>(`/api/shared/${token}`)
      .then(setPayload)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Unable to open shared link.'));
  }, [token]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 p-6">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="flex items-center justify-between no-print">
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer"
          >
            Back to Workspace
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
          >
            Print A4
          </button>
        </div>

        {error ? (
          <div className="p-6 bg-white dark:bg-slate-900 border border-red-200 rounded-xl text-sm text-red-600">
            {error}
          </div>
        ) : !payload ? (
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 rounded-xl text-sm text-slate-500">
            Verifying access to shared question paper...
          </div>
        ) : (
          <div className="print-paper-sheet bg-white text-slate-900 border border-slate-200 rounded-xl p-8 space-y-5">
            <div className="text-center border-b border-slate-200 pb-4">
              <div className="text-xs text-slate-500">
                Secure Shared Paper (Answer Keys Excluded · Expires {new Date(payload.expiresAt).toLocaleString()})
              </div>
              <h1 className="text-xl font-bold mt-1">{payload.paper.title}</h1>
              <div className="text-xs text-slate-600 mt-1">
                {payload.paper.examType} · {payload.paper.setLabel} · Duration: {payload.paper.durationMinutes} Mins · Max Marks: {payload.paper.totalMarks}
              </div>
            </div>
            {payload.paper.instructions && (
              <p className="text-xs italic text-slate-700">{payload.paper.instructions}</p>
            )}
            <div className="space-y-3">
              {payload.items.map((it, idx) => (
                <div key={idx} className="text-sm flex justify-between gap-4">
                  <div>
                    <span className="font-bold mr-2">{it.questionNumberLabel}.</span>
                    <span>{it.questionText}</span>
                  </div>
                  <span className="font-mono text-xs font-semibold shrink-0">[{it.marks}M]</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const MainWorkspace: React.FC = () => {
  const { firebaseUser, dbUser, loading, authError } = useAuth();
  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [editingPaperId, setEditingPaperId] = useState<number | null>(null);
  const [shareToken, setShareToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('share');
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading ExamCraft Workspace...</div>
      </div>
    );
  }

  if (!firebaseUser || !dbUser || authError) {
    return <LoginScreen />;
  }

  if (shareToken) {
    return (
      <SharedPaperPreview
        token={shareToken}
        onExit={() => {
          window.history.replaceState({}, '', '/');
          setShareToken(null);
        }}
      />
    );
  }

  const handleSelectNav = (key: NavKey) => {
    if (key !== 'builder') {
      setEditingPaperId(null);
    }
    setActiveNav(key);
  };

  return (
    <Layout
      activeNav={activeNav}
      onSelectNav={handleSelectNav}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
    >
      {activeNav === 'dashboard' && <DashboardView onNavigate={handleSelectNav} />}
      {activeNav === 'academic' && <AcademicSetupView globalSearch={globalSearch} />}
      {activeNav === 'users' && <UsersAndAllocationsView />}
      {activeNav === 'syllabus' && <SyllabusView />}
      {activeNav === 'questions' && <QuestionBankView globalSearch={globalSearch} />}
      {activeNav === 'ai-generator' && <AiGeneratorView />}
      {activeNav === 'patterns' && <PatternsView />}
      {activeNav === 'builder' && (
        <PaperBuilderView
          editingPaperId={editingPaperId}
          onSaved={() => {
            setEditingPaperId(null);
            setActiveNav('papers');
          }}
        />
      )}
      {activeNav === 'papers' && (
        <PapersAndReviewView
          reviewOnly={false}
          globalSearch={globalSearch}
          onEditPaper={(id) => {
            setEditingPaperId(id);
            setActiveNav('builder');
          }}
        />
      )}
      {activeNav === 'reviews' && (
        <PapersAndReviewView
          reviewOnly={true}
          globalSearch={globalSearch}
          onEditPaper={(id) => {
            setEditingPaperId(id);
            setActiveNav('builder');
          }}
        />
      )}
      {activeNav === 'reports' && <ReportsView />}
      {activeNav === 'audit' && <AuditLogsView />}
      {activeNav === 'settings' && <SettingsView />}
    </Layout>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <MainWorkspace />
    </AuthProvider>
  );
}
