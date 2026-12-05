import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Edit3,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BLOOMS_LEVELS, QUESTION_TYPES, type Question, type Subject, type Syllabus } from '../types';

export const QuestionBankView: React.FC<{ globalSearch: string }> = ({ globalSearch }) => {
  const { apiFetch, apiDownload } = useAuth();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [syllabi, setSyllabi] = useState<Syllabus[]>([]);
  const [questionsList, setQuestionsList] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filters
  const [subjectFilter, setSubjectFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [diffFilter, setDiffFilter] = useState('');
  const [localSearch, setLocalSearch] = useState('');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [duplicates, setDuplicates] = useState<Array<{ id: number; questionText: string; similarity: number }>>([]);
  const [form, setForm] = useState({
    subjectId: '',
    syllabusUnitId: '',
    topic: '',
    learningOutcome: '',
    questionType: 'SHORT_ANSWER',
    questionText: '',
    optionsText: '',
    correctAnswer: '',
    modelAnswer: '',
    markingPoints: '',
    marks: 2,
    difficulty: 'MEDIUM',
    bloomsLevel: 'UNDERSTAND',
  });

  // Excel import preview
  const [importPreview, setImportPreview] = useState<{
    validRows: Array<Record<string, unknown>>;
    invalidRows: Array<{ rowNumber: number; error: string; rawText: string }>;
  } | null>(null);
  const [importSubjectId, setImportSubjectId] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [ac, sy, qRows] = await Promise.all([
        apiFetch<{ subjects: Subject[] }>('/api/academic-setup'),
        apiFetch<Syllabus[]>('/api/syllabi'),
        apiFetch<Question[]>('/api/questions'),
      ]);
      setSubjects(ac.subjects);
      setSyllabi(sy);
      setQuestionsList(qRows);
      if (ac.subjects.length > 0) {
        setForm((f) => ({ ...f, subjectId: f.subjectId || String(ac.subjects[0].id) }));
        setImportSubjectId((prev) => prev || String(ac.subjects[0].id));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load question bank.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const checkDuplicates = async (subjectId: string, text: string) => {
    if (!subjectId || text.trim().length < 15) {
      setDuplicates([]);
      return;
    }
    try {
      const res = await apiFetch<{ duplicates: Array<{ id: number; questionText: string; similarity: number }> }>(
        '/api/questions/duplicate-check',
        {
          method: 'POST',
          body: JSON.stringify({ subjectId: Number(subjectId), questionText: text }),
        }
      );
      setDuplicates(res.duplicates.filter((d) => d.id !== editingId));
    } catch {
      // silent
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    setDuplicates([]);
    setForm({
      subjectId: subjectFilter || String(subjects[0]?.id || ''),
      syllabusUnitId: '',
      topic: '',
      learningOutcome: '',
      questionType: 'SHORT_ANSWER',
      questionText: '',
      optionsText: '',
      correctAnswer: '',
      modelAnswer: '',
      markingPoints: '',
      marks: 2,
      difficulty: 'MEDIUM',
      bloomsLevel: 'UNDERSTAND',
    });
    setShowModal(true);
  };

  const openEditModal = (q: Question) => {
    setEditingId(q.id);
    setDuplicates([]);
    setForm({
      subjectId: String(q.subjectId),
      syllabusUnitId: q.syllabusUnitId ? String(q.syllabusUnitId) : '',
      topic: q.topic || '',
      learningOutcome: q.learningOutcome || '',
      questionType: q.questionType,
      questionText: q.questionText,
      optionsText: (q.options || []).join(' | '),
      correctAnswer: q.correctAnswer || '',
      modelAnswer: q.modelAnswer || '',
      markingPoints: q.markingPoints || '',
      marks: q.marks,
      difficulty: q.difficulty,
      bloomsLevel: q.bloomsLevel,
    });
    setShowModal(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const options = form.optionsText
      ? form.optionsText.split('|').map((s) => s.trim()).filter(Boolean)
      : null;

    const payload = {
      subjectId: Number(form.subjectId),
      syllabusUnitId: form.syllabusUnitId ? Number(form.syllabusUnitId) : null,
      topic: form.topic,
      learningOutcome: form.learningOutcome,
      questionType: form.questionType,
      questionText: form.questionText,
      options,
      correctAnswer: form.correctAnswer || null,
      modelAnswer: form.modelAnswer || null,
      markingPoints: form.markingPoints || null,
      marks: Number(form.marks),
      difficulty: form.difficulty,
      bloomsLevel: form.bloomsLevel,
    };

    try {
      if (editingId) {
        await apiFetch(`/api/questions/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
        setSuccess('Question updated.');
      } else {
        await apiFetch('/api/questions', { method: 'POST', body: JSON.stringify(payload) });
        setSuccess('Question added to bank.');
      }
      setShowModal(false);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save question.');
    }
  };

  const handleDuplicateQuestion = async (q: Question) => {
    try {
      await apiFetch('/api/questions', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: q.subjectId,
          syllabusUnitId: q.syllabusUnitId,
          topic: q.topic,
          learningOutcome: q.learningOutcome,
          questionType: q.questionType,
          questionText: `${q.questionText} (Copy)`,
          options: q.options,
          correctAnswer: q.correctAnswer,
          modelAnswer: q.modelAnswer,
          marks: q.marks,
          difficulty: q.difficulty,
          bloomsLevel: q.bloomsLevel,
        }),
      });
      setSuccess('Question duplicated.');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to duplicate.');
    }
  };

  const handleDeleteQuestion = async (q: Question) => {
    if (!window.confirm(`Delete this ${q.marks}-mark question permanently?`)) return;
    try {
      await apiFetch(`/api/questions/${q.id}`, { method: 'DELETE' });
      setSuccess('Question deleted.');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete question.');
    }
  };

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !importSubjectId) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiFetch<{
          validRows: Array<Record<string, unknown>>;
          invalidRows: Array<{ rowNumber: number; error: string; rawText: string }>;
        }>('/api/questions/parse-excel', {
          method: 'POST',
          body: JSON.stringify({ base64File: reader.result, subjectId: Number(importSubjectId) }),
        });
        setImportPreview(res);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Excel parse failed.');
      }
    };
    reader.readAsDataURL(file);
  };

  const commitExcelImport = async () => {
    if (!importPreview || importPreview.validRows.length === 0) return;
    try {
      await apiFetch('/api/questions/bulk', {
        method: 'POST',
        body: JSON.stringify({ items: importPreview.validRows }),
      });
      setSuccess(`Imported ${importPreview.validRows.length} questions from Excel.`);
      setImportPreview(null);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save imported rows.');
    }
  };

  const subMap = new Map(subjects.map((s) => [s.id, s]));
  const combinedSearch = (localSearch || globalSearch).toLowerCase();

  const filtered = questionsList.filter((q) => {
    if (subjectFilter && String(q.subjectId) !== subjectFilter) return false;
    if (typeFilter && q.questionType !== typeFilter) return false;
    if (diffFilter && q.difficulty !== diffFilter) return false;
    if (
      combinedSearch &&
      !q.questionText.toLowerCase().includes(combinedSearch) &&
      !q.topic.toLowerCase().includes(combinedSearch)
    ) {
      return false;
    }
    return true;
  });

  const activeSubjectUnits = syllabi
    .filter((sy) => String(sy.subjectId) === form.subjectId)
    .flatMap((sy) => sy.units);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Question Bank</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Search, create, import, verify, and reuse syllabus-mapped questions across examination papers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => apiDownload('/api/questions/template-excel', 'ExamCraft_Question_Bank_Template.xlsx')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Excel Template</span>
          </button>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Import .xlsx</span>
            <input type="file" accept=".xlsx" onChange={handleExcelFile} className="hidden" />
          </label>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Question</span>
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

      {/* Excel Import Preview Panel */}
      {importPreview && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Excel Import Validation Preview
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {importPreview.validRows.length} valid rows · {importPreview.invalidRows.length} invalid rows
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={importSubjectId}
                onChange={(e) => setImportSubjectId(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.code} — {s.title}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importPreview.validRows.length === 0}
                onClick={commitExcelImport}
                className="px-4 py-1.5 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                Save {importPreview.validRows.length} Valid Questions
              </button>
            </div>
          </div>

          {importPreview.invalidRows.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-semibold">Rows with errors (excluded):</div>
              {importPreview.invalidRows.map((r) => (
                <div key={r.rowNumber}>
                  Row {r.rowNumber}: {r.error} {r.rawText ? `(${r.rawText.slice(0, 40)}...)` : ''}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search question text or topic..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <option value="">All Subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>{s.code} — {s.title}</option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <option value="">All Question Types</option>
          {QUESTION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <select
          value={diffFilter}
          onChange={(e) => setDiffFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <option value="">All Difficulties</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>
      </div>

      {/* Question Bank Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>Showing {filtered.length} questions</span>
          <span>Click edit to modify or verify model answers</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading questions...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No questions match the selected filters. Add a question manually or use the AI Question Generator.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((q) => {
              const sub = subMap.get(q.subjectId);
              return (
                <div key={q.id} className="p-5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        {sub?.code}
                      </span>
                      <span>·</span>
                      <span>{q.questionType.replace(/_/g, ' ')}</span>
                      <span>·</span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                        {q.marks} Marks
                      </span>
                      <span>·</span>
                      <span>{q.difficulty}</span>
                      <span>·</span>
                      <span>{q.bloomsLevel}</span>
                      {q.topic && (
                        <>
                          <span>·</span>
                          <span>Topic: {q.topic}</span>
                        </>
                      )}
                      {q.isAiGenerated && (
                        <>
                          <span>·</span>
                          <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                            AI-Assisted {q.facultyVerified ? '(Verified)' : '(Unverified)'}
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-sm font-medium text-slate-900 dark:text-white leading-relaxed">
                      {q.questionText}
                    </p>

                    {q.options && q.options.length > 0 && (
                      <div className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                        Options: {q.options.join('  |  ')}
                      </div>
                    )}

                    {(q.correctAnswer || q.modelAnswer) && (
                      <div className="text-xs text-emerald-700 dark:text-emerald-400 pt-1 flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <span>{[q.correctAnswer, q.modelAnswer].filter(Boolean).join(' — ')}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(q)}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Edit question"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateQuestion(q)}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Duplicate question"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuestion(q)}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      title="Delete question"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Question Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveQuestion}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Question' : 'Create Question'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Subject</label>
                <select
                  value={form.subjectId}
                  onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.code} — {s.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Syllabus Unit</label>
                <select
                  value={form.syllabusUnitId}
                  onChange={(e) => setForm({ ...form, syllabusUnitId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="">General / Unmapped</option>
                  {activeSubjectUnits.map((u) => (
                    <option key={u.id} value={u.id}>Unit {u.unitNumber}: {u.title}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium mb-1">Question Type</label>
                <select
                  value={form.questionType}
                  onChange={(e) => setForm({ ...form, questionType: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {QUESTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Marks</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={form.marks}
                  onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Difficulty</label>
                <select
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Bloom&apos;s Taxonomy Level</label>
                <select
                  value={form.bloomsLevel}
                  onChange={(e) => setForm({ ...form, bloomsLevel: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {BLOOMS_LEVELS.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Topic / Keyword</label>
                <input
                  type="text"
                  value={form.topic}
                  onChange={(e) => setForm({ ...form, topic: e.target.value })}
                  placeholder="Normalization, BCNF"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Question Text</label>
              <textarea
                rows={3}
                value={form.questionText}
                onChange={(e) => setForm({ ...form, questionText: e.target.value })}
                onBlur={() => checkDuplicates(form.subjectId, form.questionText)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
            </div>

            {duplicates.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Similar existing question(s) detected in this subject:</span>
                </div>
                {duplicates.map((d) => (
                  <div key={d.id}>
                    {d.similarity}% match: &quot;{d.questionText.slice(0, 90)}...&quot;
                  </div>
                ))}
              </div>
            )}

            {(form.questionType === 'MCQ' || form.questionType === 'TRUE_FALSE') && (
              <div>
                <label className="block text-xs font-medium mb-1">Options (separated by |)</label>
                <input
                  type="text"
                  value={form.optionsText}
                  onChange={(e) => setForm({ ...form, optionsText: e.target.value })}
                  placeholder="Option A | Option B | Option C | Option D"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Correct Answer Key (Optional)</label>
                <input
                  type="text"
                  value={form.correctAnswer}
                  onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Model Answer / Marking Points</label>
                <input
                  type="text"
                  value={form.modelAnswer}
                  onChange={(e) => setForm({ ...form, modelAnswer: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                Save Question
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
