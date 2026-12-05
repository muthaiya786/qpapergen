import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BLOOMS_LEVELS, QUESTION_TYPES, type Subject, type Syllabus } from '../types';

interface DraftAiQuestion {
  questionText: string;
  questionType: string;
  options: string[];
  correctAnswer: string;
  modelAnswer: string;
  markingPoints: string;
  marks: number;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  bloomsLevel: string;
  suggestedUnitTitle: string;
  suggestedTopic: string;
  syllabusGrounded: boolean;
  verified: boolean;
}

export const AiGeneratorView: React.FC = () => {
  const { apiFetch } = useAuth();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [syllabi, setSyllabi] = useState<Syllabus[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedUnitIds, setSelectedUnitIds] = useState<number[]>([]);
  const [customSyllabusText, setCustomSyllabusText] = useState('');

  const [questionType, setQuestionType] = useState('SHORT_ANSWER');
  const [count, setCount] = useState(5);
  const [marksPerQuestion, setMarksPerQuestion] = useState(2);
  const [difficulty, setDifficulty] = useState('MIXED');
  const [bloomsLevel, setBloomsLevel] = useState('');
  const [language, setLanguage] = useState('English');
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [additionalInstructions, setAdditionalInstructions] = useState('');

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regeneratingIdx, setRegeneratingIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftAiQuestion[]>([]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ subjects: Subject[] }>('/api/academic-setup'),
      apiFetch<Syllabus[]>('/api/syllabi'),
    ])
      .then(([ac, sy]) => {
        setSubjects(ac.subjects);
        setSyllabi(sy);
        if (ac.subjects.length > 0) {
          setSelectedSubjectId(String(ac.subjects[0].id));
        }
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load subjects.');
      });
  }, []);

  const subjectSyllabi = syllabi.filter((sy) => String(sy.subjectId) === selectedSubjectId);
  const activeUnits = subjectSyllabi[0]?.units || [];

  const toggleUnit = (id: number) => {
    setSelectedUnitIds((prev) =>
      prev.includes(id) ? prev.filter((u) => u !== id) : [...prev, id]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setGenerating(true);

    try {
      const res = await apiFetch<{
        disclaimer: string;
        questions: Array<Omit<DraftAiQuestion, 'verified'>>;
      }>('/api/ai/generate-questions', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: Number(selectedSubjectId),
          unitIds: selectedUnitIds,
          customSyllabusText,
          questionType,
          count,
          marksPerQuestion,
          difficulty,
          bloomsLevel: bloomsLevel || undefined,
          language,
          additionalInstructions,
          includeAnswerKey,
        }),
      });

      setDrafts(res.questions.map((q) => ({ ...q, verified: true })));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerateOne = async (idx: number) => {
    setRegeneratingIdx(idx);
    setError(null);
    try {
      const excludeTexts = drafts.map((d) => d.questionText);
      const res = await apiFetch<{
        questions: Array<Omit<DraftAiQuestion, 'verified'>>;
      }>('/api/ai/generate-questions', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: Number(selectedSubjectId),
          unitIds: selectedUnitIds,
          customSyllabusText,
          questionType: drafts[idx].questionType || questionType,
          count: 1,
          marksPerQuestion: drafts[idx].marks || marksPerQuestion,
          difficulty,
          bloomsLevel: bloomsLevel || undefined,
          language,
          additionalInstructions,
          includeAnswerKey,
          excludeTexts,
        }),
      });

      if (res.questions.length > 0) {
        const copy = [...drafts];
        copy[idx] = { ...res.questions[0], verified: true };
        setDrafts(copy);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate question.');
    } finally {
      setRegeneratingIdx(null);
    }
  };

  const handleSaveToBank = async () => {
    const selected = drafts.filter((d) => d.verified && d.questionText.trim().length > 0);
    if (selected.length === 0) {
      setError('Select at least one verified question to save.');
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch('/api/questions/bulk', {
        method: 'POST',
        body: JSON.stringify({
          items: selected.map((d) => ({
            subjectId: Number(selectedSubjectId),
            questionType: d.questionType,
            questionText: d.questionText,
            options: d.options,
            correctAnswer: d.correctAnswer,
            modelAnswer: d.modelAnswer,
            markingPoints: d.markingPoints,
            marks: d.marks,
            difficulty: d.difficulty,
            bloomsLevel: d.bloomsLevel,
            topic: d.suggestedTopic || d.suggestedUnitTitle,
            isAiGenerated: true,
            facultyVerified: true,
            status: 'APPROVED',
          })),
        }),
      });
      setSuccess(`Saved ${selected.length} verified questions to the Question Bank.`);
      setDrafts([]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save questions.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          AI Syllabus Question Generator
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Generate syllabus-grounded draft questions mapped to units and Bloom&apos;s Taxonomy. Review and edit every draft before saving.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Guided Input Form */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Generation Parameters
          </h2>

          <div>
            <label className="block text-xs font-medium mb-1">Subject</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => {
                setSelectedSubjectId(e.target.value);
                setSelectedUnitIds([]);
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              required
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.title}</option>
              ))}
            </select>
          </div>

          {activeUnits.length > 0 && (
            <div>
              <label className="block text-xs font-medium mb-1.5">
                Select Syllabus Units (leave unchecked for all units)
              </label>
              <div className="space-y-1.5 max-h-44 overflow-y-auto p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                {activeUnits.map((u) => (
                  <label key={u.id || u.unitNumber} className="flex items-start gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={u.id ? selectedUnitIds.includes(u.id) : false}
                      onChange={() => u.id && toggleUnit(u.id)}
                      className="mt-0.5 rounded border-slate-300 text-indigo-600"
                    />
                    <span className="text-slate-700 dark:text-slate-300">
                      Unit {u.unitNumber}: {u.title}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">
              Additional / Override Syllabus Text (Optional)
            </label>
            <textarea
              rows={2}
              value={customSyllabusText}
              onChange={(e) => setCustomSyllabusText(e.target.value)}
              placeholder="Paste specific unit topics or focus text..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Question Type</label>
              <select
                value={questionType}
                onChange={(e) => setQuestionType(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {QUESTION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="MIXED">Mixed</option>
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Count</label>
              <input
                type="number"
                min={1}
                max={15}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Marks Each</label>
              <input
                type="number"
                min={1}
                max={50}
                value={marksPerQuestion}
                onChange={(e) => setMarksPerQuestion(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Language</label>
              <input
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Bloom&apos;s Taxonomy Target (Optional)</label>
            <select
              value={bloomsLevel}
              onChange={(e) => setBloomsLevel(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">Auto-match based on question type &amp; difficulty</option>
              {BLOOMS_LEVELS.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Additional Instructions</label>
            <input
              type="text"
              value={additionalInstructions}
              onChange={(e) => setAdditionalInstructions(e.target.value)}
              placeholder="e.g., Focus on practical SQL joins or real-world scenarios"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAnswerKey}
              onChange={(e) => setIncludeAnswerKey(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Generate answer keys / model answers (for faculty review)</span>
          </label>

          <button
            type="submit"
            disabled={generating || !selectedSubjectId}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{generating ? 'Generating Syllabus Questions...' : 'Generate Draft Questions'}</span>
          </button>
        </form>

        {/* Generated Drafts Review Panel */}
        <div className="lg:col-span-7 space-y-4">
          {drafts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
              <Sparkles className="w-8 h-8 text-indigo-500 mx-auto" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Ready for Syllabus-Grounded Generation
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Configure your subject, units, question type, and marks on the left. AI-generated drafts are strictly marked for faculty verification and remain fully editable.
              </p>
            </div>
          ) : (
            <>
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-amber-800 dark:text-amber-200">
                  <strong>Faculty Verification Required:</strong> AI-generated drafts are not guaranteed error-free. Review, edit, or regenerate items before saving.
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveToBank}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : `Save Verified (${drafts.filter((d) => d.verified).length})`}</span>
                </button>
              </div>

              {drafts.map((d, idx) => (
                <div
                  key={idx}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        Draft #{idx + 1}
                      </span>
                      <span>·</span>
                      <span>{d.suggestedUnitTitle || 'Syllabus Unit'}</span>
                      <span>·</span>
                      <span>{d.difficulty} · {d.bloomsLevel}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={regeneratingIdx === idx}
                        onClick={() => handleRegenerateOne(idx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${regeneratingIdx === idx ? 'animate-spin' : ''}`} />
                        <span>Regenerate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrafts(drafts.filter((_, i) => i !== idx))}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Remove from batch"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={d.questionText}
                    onChange={(e) => {
                      const copy = [...drafts];
                      copy[idx].questionText = e.target.value;
                      setDrafts(copy);
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />

                  {d.options && d.options.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {d.options.map((opt, oIdx) => (
                        <input
                          key={oIdx}
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const copy = [...drafts];
                            copy[idx].options[oIdx] = e.target.value;
                            setDrafts(copy);
                          }}
                          className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      ))}
                    </div>
                  )}

                  {includeAnswerKey && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Answer Key</label>
                        <input
                          type="text"
                          value={d.correctAnswer}
                          onChange={(e) => {
                            const copy = [...drafts];
                            copy[idx].correctAnswer = e.target.value;
                            setDrafts(copy);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Model Answer / Rubric</label>
                        <input
                          type="text"
                          value={d.modelAnswer}
                          onChange={(e) => {
                            const copy = [...drafts];
                            copy[idx].modelAnswer = e.target.value;
                            setDrafts(copy);
                          }}
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2 text-xs">
                      <label className="flex items-center gap-1">
                        <span>Marks:</span>
                        <input
                          type="number"
                          min={1}
                          value={d.marks}
                          onChange={(e) => {
                            const copy = [...drafts];
                            copy[idx].marks = Number(e.target.value);
                            setDrafts(copy);
                          }}
                          className="w-14 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                        />
                      </label>
                      <select
                        value={d.bloomsLevel}
                        onChange={(e) => {
                          const copy = [...drafts];
                          copy[idx].bloomsLevel = e.target.value;
                          setDrafts(copy);
                        }}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        {BLOOMS_LEVELS.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const copy = [...drafts];
                        copy[idx].verified = !copy[idx].verified;
                        setDrafts(copy);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        d.verified
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{d.verified ? 'Verified for Save' : 'Excluded'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
