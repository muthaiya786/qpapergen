import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type {
  ExaminationPattern,
  PaperItem,
  Question,
  QuestionPaper,
  Subject,
} from '../types';

interface PaperBuilderProps {
  editingPaperId: number | null;
  onSaved: () => void;
}

export const PaperBuilderView: React.FC<PaperBuilderProps> = ({ editingPaperId, onSaved }) => {
  const { apiFetch, institution } = useAuth();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [patterns, setPatterns] = useState<ExaminationPattern[]>([]);
  const [bankQuestions, setBankQuestions] = useState<Question[]>([]);

  const [mode, setMode] = useState<'manual' | 'ai'>('ai');
  const [subjectId, setSubjectId] = useState('');
  const [patternId, setPatternId] = useState('');
  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState('Internal Assessment I');
  const [examDate, setExamDate] = useState('2026-12-28');
  const [setLabel, setSetLabel] = useState('Set A');
  const [totalMarks, setTotalMarks] = useState(50);
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [instructions, setInstructions] = useState('');
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('');

  const [items, setItems] = useState<PaperItem[]>([]);
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [pickerSectionIdx, setPickerSectionIdx] = useState(0);
  const [showPreview, setShowPreview] = useState(false);

  const [assembling, setAssembling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ subjects: Subject[] }>('/api/academic-setup'),
      apiFetch<ExaminationPattern[]>('/api/patterns'),
      apiFetch<Question[]>('/api/questions'),
    ])
      .then(async ([ac, pat, qList]) => {
        setSubjects(ac.subjects);
        setPatterns(pat);
        setBankQuestions(qList);

        if (editingPaperId) {
          const existing = await apiFetch<QuestionPaper>(`/api/papers/${editingPaperId}`);
          setSubjectId(String(existing.subjectId));
          setPatternId(existing.patternId ? String(existing.patternId) : '');
          setTitle(existing.title);
          setExamType(existing.examType);
          setExamDate(existing.examDate || '');
          setSetLabel(existing.setLabel);
          setTotalMarks(existing.totalMarks);
          setDurationMinutes(existing.durationMinutes);
          setInstructions(existing.instructions);
          setHeaderText(existing.headerText);
          setFooterText(existing.footerText);
          setItems(existing.items || []);
        } else {
          if (ac.subjects.length > 0) {
            setSubjectId(String(ac.subjects[0].id));
            setTitle(`${ac.subjects[0].code} ${ac.subjects[0].title} — Internal Assessment I`);
          }
          if (pat.length > 0) {
            setPatternId(String(pat[0].id));
            setExamType(pat[0].examType);
            setTotalMarks(pat[0].totalMarks);
            setDurationMinutes(pat[0].durationMinutes);
            setInstructions(pat[0].instructions);
          }
          setHeaderText(institution?.defaultHeaderText || '');
          setFooterText(institution?.defaultFooterText || '');
        }
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to initialize builder.');
      });
  }, [editingPaperId]);

  const handlePatternChange = (newPatId: string) => {
    setPatternId(newPatId);
    const pat = patterns.find((p) => String(p.id) === newPatId);
    if (pat) {
      setExamType(pat.examType);
      setTotalMarks(pat.totalMarks);
      setDurationMinutes(pat.durationMinutes);
      setInstructions(pat.instructions);
    }
  };

  const handleAiAssemble = async () => {
    if (!subjectId || !patternId) {
      setError('Select both a subject and an examination pattern first.');
      return;
    }
    setAssembling(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await apiFetch<{
        items: PaperItem[];
        bankMatchesCount: number;
        aiFilledCount: number;
      }>('/api/papers/ai-assemble', {
        method: 'POST',
        body: JSON.stringify({ subjectId: Number(subjectId), patternId: Number(patternId) }),
      });
      setItems(res.items);
      setSuccess(
        `Assembled paper: ${res.bankMatchesCount} from Question Bank, ${res.aiFilledCount} AI-drafted. Review all items below before saving.`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to assemble paper.');
    } finally {
      setAssembling(false);
    }
  };

  const addQuestionFromBank = (q: Question) => {
    const selectedPat = patterns.find((p) => String(p.id) === patternId);
    const sec = selectedPat?.sections[pickerSectionIdx];
    const nextItem: PaperItem = {
      sectionIndex: pickerSectionIdx,
      sectionName: sec?.name || `Part ${String.fromCharCode(65 + pickerSectionIdx)}`,
      sectionDescription: sec?.description || '',
      orderIndex: items.length,
      questionNumberLabel: String(items.length + 1),
      isOrChoice: false,
      orGroupKey: null,
      questionId: q.id,
      questionText: q.questionText,
      questionType: q.questionType,
      options: q.options,
      correctAnswer: q.correctAnswer,
      modelAnswer: q.modelAnswer,
      marks: q.marks,
      difficulty: q.difficulty,
      bloomsLevel: q.bloomsLevel,
      topic: q.topic,
    };
    setItems([...items, nextItem]);
    setShowBankPicker(false);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const temp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = temp;
    setItems(copy.map((it, i) => ({ ...it, orderIndex: i })));
  };

  // Compute effective marks (counting one option per OR group)
  const seenOr = new Set<string>();
  let effectiveMarks = 0;
  for (const it of items) {
    if (it.isOrChoice && it.orGroupKey) {
      if (!seenOr.has(it.orGroupKey)) {
        seenOr.add(it.orGroupKey);
        effectiveMarks += Number(it.marks || 0);
      }
    } else {
      effectiveMarks += Number(it.marks || 0);
    }
  }
  const marksMatch = effectiveMarks === Number(totalMarks);

  const savePaper = async (andSubmit: boolean) => {
    setError(null);
    setSuccess(null);
    if (!title.trim() || !subjectId) {
      setError('Paper title and subject are required.');
      return;
    }
    if (items.length === 0) {
      setError('Add at least one question to the paper.');
      return;
    }
    if (andSubmit && !marksMatch) {
      setError(`Effective paper marks (${effectiveMarks}) must equal configured Total Marks (${totalMarks}) before submitting to HOD.`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title,
        examType,
        examDate,
        subjectId: Number(subjectId),
        patternId: patternId ? Number(patternId) : null,
        setLabel,
        totalMarks,
        durationMinutes,
        instructions,
        headerText,
        footerText,
        items,
      };

      let savedId = editingPaperId;
      if (editingPaperId) {
        await apiFetch(`/api/papers/${editingPaperId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        const created = await apiFetch<QuestionPaper>('/api/papers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        savedId = created.id;
      }

      if (andSubmit && savedId) {
        await apiFetch(`/api/papers/${savedId}/submit`, { method: 'POST', body: JSON.stringify({}) });
        setSuccess('Question paper saved and submitted for HOD review.');
      } else {
        setSuccess('Question paper draft saved.');
      }
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save paper.');
    } finally {
      setSaving(false);
    }
  };

  const subjectBank = bankQuestions.filter((q) => !subjectId || String(q.subjectId) === subjectId);
  const selectedPattern = patterns.find((p) => String(p.id) === patternId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {editingPaperId ? 'Revise Question Paper' : 'Question Paper Builder'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Assemble examination papers manually or with AI assistance, validate pattern marks, and submit for HOD approval.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setMode('ai')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              mode === 'ai'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            AI-Assisted Builder
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              mode === 'manual'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Manual Builder
          </button>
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

      {/* Paper Header Configuration */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Examination Pattern</label>
            <select
              value={patternId}
              onChange={(e) => handlePatternChange(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">Custom Pattern</option>
              {patterns.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.totalMarks}M)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Paper Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Exam Type</label>
            <input
              type="text"
              value={examType}
              onChange={(e) => setExamType(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Exam Date</label>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Paper Set</label>
            <select
              value={setLabel}
              onChange={(e) => setSetLabel(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="Set A">Set A</option>
              <option value="Set B">Set B</option>
              <option value="Set C">Set C</option>
            </select>
          </div>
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
            <label className="block text-xs font-medium mb-1">Duration (Mins)</label>
            <input
              type="number"
              min={10}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Paper Instructions</label>
          <input
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2.5">
            {mode === 'ai' && (
              <button
                type="button"
                disabled={assembling || !patternId}
                onClick={handleAiAssemble}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>{assembling ? 'Assembling Proposed Paper...' : 'Auto-Assemble From Bank + AI'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowBankPicker(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-indigo-600" />
              <span>Pick Question From Bank</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4 text-slate-500" />
              <span>{showPreview ? 'Hide Preview' : 'Preview Layout'}</span>
            </button>
          </div>

          <div
            className={`text-xs font-medium flex items-center gap-1.5 ${
              marksMatch ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {marksMatch ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            <span>
              Paper Marks: <strong className="font-mono tabular-nums">{effectiveMarks}</strong> /{' '}
              <strong className="font-mono tabular-nums">{totalMarks}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Inline Question Items Editor */}
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
            No questions in this paper yet. Click &quot;Auto-Assemble From Bank + AI&quot; or &quot;Pick Question From Bank&quot;.
          </div>
        ) : (
          items.map((it, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="text"
                    value={it.questionNumberLabel}
                    onChange={(e) => {
                      const copy = [...items];
                      copy[idx].questionNumberLabel = e.target.value;
                      setItems(copy);
                    }}
                    className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold text-center"
                    title="Question number"
                  />
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">{it.sectionName}</span>
                  <span>·</span>
                  <span>{it.bloomsLevel}</span>
                  <span>·</span>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={it.isOrChoice}
                      onChange={(e) => {
                        const copy = [...items];
                        copy[idx].isOrChoice = e.target.checked;
                        copy[idx].orGroupKey = e.target.checked ? `grp-${Math.floor(idx / 2)}` : null;
                        setItems(copy);
                      }}
                    />
                    <span>OR Choice</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-xs">
                    <span>Marks:</span>
                    <input
                      type="number"
                      min={1}
                      value={it.marks}
                      onChange={(e) => {
                        const copy = [...items];
                        copy[idx].marks = Number(e.target.value);
                        setItems(copy);
                      }}
                      className="w-14 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setItems(items.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    title="Remove item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <textarea
                rows={2}
                value={it.questionText}
                onChange={(e) => {
                  const copy = [...items];
                  copy[idx].questionText = e.target.value;
                  setItems(copy);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          ))
        )}
      </div>

      {/* Bottom Save / Submit Bar */}
      {items.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Save as Draft to continue editing later, or Submit to HOD when total marks match the pattern.
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => savePaper(false)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Draft</span>
            </button>
            <button
              type="button"
              disabled={saving || !marksMatch}
              onClick={() => savePaper(true)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Submit for HOD Review</span>
            </button>
          </div>
        </div>
      )}

      {/* Bank Question Picker Modal */}
      {showBankPicker && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[85vh] flex flex-col space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Select Question From Bank
              </h3>
              <div className="flex items-center gap-3">
                {selectedPattern && (
                  <select
                    value={pickerSectionIdx}
                    onChange={(e) => setPickerSectionIdx(Number(e.target.value))}
                    className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {selectedPattern.sections.map((s, idx) => (
                      <option key={s.id} value={idx}>Add to: {s.name}</option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setShowBankPicker(false)}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {subjectBank.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No approved questions in bank for this subject yet.
                </div>
              ) : (
                subjectBank.map((q) => (
                  <div key={q.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="text-xs space-y-1">
                      <div className="text-slate-500">
                        {q.questionType} · <strong className="font-mono">{q.marks}M</strong> · {q.difficulty} · {q.bloomsLevel}
                      </div>
                      <p className="text-sm text-slate-900 dark:text-white">{q.questionText}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addQuestionFromBank(q)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick Layout Preview */}
      {showPreview && (
        <div className="bg-white text-slate-900 border border-slate-300 rounded-xl p-8 max-w-4xl mx-auto shadow-sm space-y-5">
          <div className="text-center border-b border-slate-200 pb-4">
            <div className="text-xs font-semibold text-slate-500 uppercase">{institution?.name}</div>
            <h3 className="text-lg font-bold mt-1">{headerText || title}</h3>
            <div className="text-xs text-slate-600 mt-2 flex justify-between max-w-xl mx-auto">
              <span>Set: {setLabel}</span>
              <span>Duration: {durationMinutes} Mins</span>
              <span>Max Marks: {totalMarks}</span>
            </div>
          </div>
          {instructions && <p className="text-xs italic text-slate-700">{instructions}</p>}
          <div className="space-y-3">
            {items.map((it, idx) => (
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
  );
};
