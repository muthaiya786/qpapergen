import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Sliders, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { QUESTION_TYPES, type ExaminationPattern, type PatternSection } from '../types';

export const PatternsView: React.FC = () => {
  const { apiFetch, effectiveRole } = useAuth();
  const [patterns, setPatterns] = useState<ExaminationPattern[]>([]);
  const [showBuilder, setShowBuilder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [examType, setExamType] = useState('Internal Assessment I');
  const [totalMarks, setTotalMarks] = useState(50);
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [instructions, setInstructions] = useState('Answer all questions in Part A. Answer two questions from Part B using internal choice.');
  const [allowShuffle, setAllowShuffle] = useState(true);
  const [sections, setSections] = useState<PatternSection[]>([
    {
      id: 'sec-1',
      name: 'Part A — Objective & Short Answer',
      description: 'Answer all 10 questions (2 marks each).',
      questionTypes: ['MCQ', 'SHORT_ANSWER'],
      questionCount: 10,
      compulsoryCount: 10,
      marksPerQuestion: 2,
      hasInternalChoice: false,
    },
    {
      id: 'sec-2',
      name: 'Part B — Essay & Numerical (Either / OR)',
      description: 'Answer 2 questions choosing (a) OR (b). Each carries 15 marks.',
      questionTypes: ['ESSAY', 'NUMERICAL', 'CASE_STUDY'],
      questionCount: 2,
      compulsoryCount: 2,
      marksPerQuestion: 15,
      hasInternalChoice: true,
    },
  ]);

  const loadPatterns = async () => {
    try {
      const list = await apiFetch<ExaminationPattern[]>('/api/patterns');
      setPatterns(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load examination patterns.');
    }
  };

  useEffect(() => {
    loadPatterns();
  }, []);

  const computedTotal = sections.reduce(
    (sum, s) => sum + Number(s.compulsoryCount || 0) * Number(s.marksPerQuestion || 0),
    0
  );
  const isTotalValid = computedTotal === Number(totalMarks) && Number(totalMarks) > 0;

  const handleSavePattern = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!isTotalValid) {
      setError(`Section compulsory marks (${computedTotal}) must equal configured Total Marks (${totalMarks}).`);
      return;
    }

    try {
      await apiFetch('/api/patterns', {
        method: 'POST',
        body: JSON.stringify({
          name,
          examType,
          totalMarks,
          durationMinutes,
          instructions,
          allowQuestionShuffle: allowShuffle,
          sections,
        }),
      });
      setSuccess('Examination pattern saved and validated.');
      setShowBuilder(false);
      setName('');
      await loadPatterns();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save pattern.');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this examination pattern?')) return;
    try {
      await apiFetch(`/api/patterns/${id}`, { method: 'DELETE' });
      await loadPatterns();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete pattern.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Examination Patterns &amp; Templates
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Configure section structures, marks allocation, compulsory counts, and Either/Or internal choices.
          </p>
        </div>

        {(effectiveRole === 'ADMIN' || effectiveRole === 'HOD') && (
          <button
            type="button"
            onClick={() => setShowBuilder((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap self-start"
          >
            <Plus className="w-4 h-4" />
            <span>{showBuilder ? 'Close Builder' : 'New Pattern'}</span>
          </button>
        )}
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

      {showBuilder && (
        <form
          onSubmit={handleSavePattern}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Pattern Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Model Exam Pattern (75 Marks)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Exam Type</label>
              <input
                type="text"
                value={examType}
                onChange={(e) => setExamType(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium mb-1">Total Marks</label>
                <input
                  type="number"
                  min={1}
                  value={totalMarks}
                  onChange={(e) => setTotalMarks(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Mins</label>
                <input
                  type="number"
                  min={10}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">General Instructions</label>
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          {/* Sections */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Section Structure</h3>
              <button
                type="button"
                onClick={() =>
                  setSections([
                    ...sections,
                    {
                      id: `sec-${Date.now()}`,
                      name: `Part ${String.fromCharCode(65 + sections.length)}`,
                      description: '',
                      questionTypes: ['SHORT_ANSWER'],
                      questionCount: 5,
                      compulsoryCount: 5,
                      marksPerQuestion: 2,
                      hasInternalChoice: false,
                    },
                  ])
                }
                className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
              >
                + Add Section
              </button>
            </div>

            {sections.map((sec, idx) => (
              <div
                key={sec.id}
                className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium mb-1">Section Name</label>
                    <input
                      type="text"
                      value={sec.name}
                      onChange={(e) => {
                        const copy = [...sections];
                        copy[idx].name = e.target.value;
                        setSections(copy);
                      }}
                      className="w-full px-2.5 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium mb-1">Compulsory Qs</label>
                    <input
                      type="number"
                      min={1}
                      value={sec.compulsoryCount}
                      onChange={(e) => {
                        const copy = [...sections];
                        const val = Number(e.target.value);
                        copy[idx].compulsoryCount = val;
                        if (copy[idx].questionCount < val) copy[idx].questionCount = val;
                        setSections(copy);
                      }}
                      className="w-full px-2.5 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium mb-1">Marks Each</label>
                    <input
                      type="number"
                      min={1}
                      value={sec.marksPerQuestion}
                      onChange={(e) => {
                        const copy = [...sections];
                        copy[idx].marksPerQuestion = Number(e.target.value);
                        setSections(copy);
                      }}
                      className="w-full px-2.5 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-end pb-1.5">
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sec.hasInternalChoice}
                        onChange={(e) => {
                          const copy = [...sections];
                          copy[idx].hasInternalChoice = e.target.checked;
                          setSections(copy);
                        }}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>Internal Choice (a OR b)</span>
                    </label>
                  </div>
                  <div className="sm:col-span-1 flex items-end justify-end">
                    {sections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSections(sections.filter((_, i) => i !== idx))}
                        className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Section Instructions</label>
                    <input
                      type="text"
                      value={sec.description}
                      onChange={(e) => {
                        const copy = [...sections];
                        copy[idx].description = e.target.value;
                        setSections(copy);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Allowed Question Type</label>
                    <select
                      value={sec.questionTypes[0] || 'SHORT_ANSWER'}
                      onChange={(e) => {
                        const copy = [...sections];
                        copy[idx].questionTypes = [e.target.value];
                        setSections(copy);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {QUESTION_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div
            className={`p-3.5 rounded-lg border text-xs flex items-center justify-between ${
              isTotalValid
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              {isTotalValid ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              <span>
                Section Marks Total: <strong className="font-mono">{computedTotal}</strong> / Pattern Total:{' '}
                <strong className="font-mono">{totalMarks}</strong>
              </span>
            </div>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={allowShuffle}
                onChange={(e) => setAllowShuffle(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>Allow shuffling</span>
            </label>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isTotalValid}
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              Save Validated Pattern
            </button>
          </div>
        </form>
      )}

      {/* Existing Patterns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {patterns.map((p) => (
          <div
            key={p.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-indigo-600 shrink-0" />
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">{p.name}</h3>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {p.examType} · <span className="font-mono font-semibold">{p.totalMarks} Marks</span> ·{' '}
                  <span className="font-mono">{p.durationMinutes} Mins</span>
                </div>
              </div>
              {(effectiveRole === 'ADMIN' || effectiveRole === 'HOD') && (
                <button
                  type="button"
                  onClick={() => handleDelete(p.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  title="Delete pattern"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="space-y-2">
              {p.sections.map((s) => (
                <div
                  key={s.id}
                  className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{s.name}</div>
                    <div className="text-slate-500 mt-0.5">
                      {s.compulsoryCount} × {s.marksPerQuestion}M {s.hasInternalChoice ? '(Either/Or Pair)' : '(Compulsory)'}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {s.compulsoryCount * s.marksPerQuestion}M
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
