import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, FileUp, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { Subject, Syllabus, SyllabusUnit } from '../types';

export const SyllabusView: React.FC = () => {
  const { apiFetch } = useAuth();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [syllabi, setSyllabi] = useState<Syllabus[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [formTitle, setFormTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [sourceFileName, setSourceFileName] = useState('');
  const [isVerified, setIsVerified] = useState(true);
  const [units, setUnits] = useState<SyllabusUnit[]>([
    { unitNumber: 1, title: '', hours: 9, learningOutcome: '', contentText: '', topics: [] },
  ]);

  const loadData = async () => {
    try {
      const [ac, sy] = await Promise.all([
        apiFetch<{ subjects: Subject[] }>('/api/academic-setup'),
        apiFetch<Syllabus[]>('/api/syllabi'),
      ]);
      setSubjects(ac.subjects);
      setSyllabi(sy);
      if (ac.subjects.length > 0 && !selectedSubjectId) {
        setSelectedSubjectId(String(ac.subjects[0].id));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load syllabi.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceFileName(file.name);
    const text = await file.text();
    setRawText(text);
    setIsVerified(false);

    // Smart auto-split by "Unit X" headings so faculty can review & correct before saving
    const unitChunks = text.split(/(?=Unit\s+\d+\s*[:.-])/i).filter((c) => c.trim().length > 0);
    if (unitChunks.length > 1) {
      const parsed: SyllabusUnit[] = unitChunks.map((chunk, idx) => {
        const lines = chunk.trim().split('\n');
        const firstLine = lines[0].replace(/^Unit\s+\d+\s*[:.-]\s*/i, '').trim();
        const body = lines.slice(1).join(' ').trim() || firstLine;
        return {
          unitNumber: idx + 1,
          title: firstLine || `Unit ${idx + 1}`,
          hours: 9,
          learningOutcome: '',
          contentText: body,
          topics: body
            .split(/[,;]/)
            .map((t) => t.trim())
            .filter((t) => t.length > 2)
            .slice(0, 6),
        };
      });
      setUnits(parsed);
    }
  };

  const openNewSyllabus = () => {
    const sub = subjects.find((s) => String(s.id) === selectedSubjectId);
    setEditingId(null);
    setFormTitle(sub ? `${sub.code} — ${sub.title} Syllabus` : 'New Syllabus');
    setRawText('');
    setSourceFileName('');
    setIsVerified(true);
    setUnits([
      { unitNumber: 1, title: '', hours: 9, learningOutcome: '', contentText: '', topics: [] },
    ]);
    setShowEditor(true);
  };

  const openEditSyllabus = (sy: Syllabus) => {
    setEditingId(sy.id);
    setSelectedSubjectId(String(sy.subjectId));
    setFormTitle(sy.title);
    setRawText(sy.rawExtractedText);
    setSourceFileName(sy.sourceFileName);
    setIsVerified(sy.isVerified);
    setUnits(
      sy.units.length > 0
        ? sy.units
        : [{ unitNumber: 1, title: '', hours: 9, learningOutcome: '', contentText: '', topics: [] }]
    );
    setShowEditor(true);
  };

  const handleSaveSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        subjectId: Number(selectedSubjectId),
        title: formTitle,
        rawExtractedText: rawText,
        sourceFileName,
        isVerified,
        units,
      };
      if (editingId) {
        await apiFetch(`/api/syllabi/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
        setSuccess('Syllabus updated and saved.');
      } else {
        await apiFetch('/api/syllabi', { method: 'POST', body: JSON.stringify(payload) });
        setSuccess('New syllabus version created.');
      }
      setShowEditor(false);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save syllabus.');
    }
  };

  const subMap = new Map(subjects.map((s) => [s.id, s]));
  const visibleSyllabi = selectedSubjectId
    ? syllabi.filter((sy) => String(sy.subjectId) === selectedSubjectId)
    : syllabi;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Syllabus &amp; Unit Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Upload, extract, verify, and version unit-wise syllabus content used by the AI question generator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="">All Accessible Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={openNewSyllabus}
            disabled={!selectedSubjectId}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Syllabus</span>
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

      {showEditor && (
        <form
          onSubmit={handleSaveSyllabus}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {editingId ? 'Edit & Verify Syllabus' : 'Create Syllabus Version'}
            </h2>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer">
              <FileUp className="w-4 h-4 text-indigo-600" />
              <span>Upload Syllabus (.txt / .md / .csv)</span>
              <input type="file" accept=".txt,.md,.csv" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Syllabus Title</label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={isVerified}
                  onChange={(e) => setIsVerified(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>I have reviewed and verified the extracted syllabus text</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Extracted Syllabus Text (Editable before AI generation)
            </label>
            <textarea
              rows={3}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste or upload syllabus text to review..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Syllabus Units</h3>
              <button
                type="button"
                onClick={() =>
                  setUnits([
                    ...units,
                    {
                      unitNumber: units.length + 1,
                      title: '',
                      hours: 9,
                      learningOutcome: '',
                      contentText: '',
                      topics: [],
                    },
                  ])
                }
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                + Add Unit
              </button>
            </div>

            {units.map((u, idx) => (
              <div key={idx} className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium mb-1">Unit #</label>
                    <input
                      type="number"
                      min={1}
                      value={u.unitNumber}
                      onChange={(e) => {
                        const copy = [...units];
                        copy[idx].unitNumber = Number(e.target.value);
                        setUnits(copy);
                      }}
                      className="w-full px-2.5 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-7">
                    <label className="block text-[11px] font-medium mb-1">Unit Title</label>
                    <input
                      type="text"
                      value={u.title}
                      onChange={(e) => {
                        const copy = [...units];
                        copy[idx].title = e.target.value;
                        setUnits(copy);
                      }}
                      placeholder="Entity-Relationship Model & Relational Algebra"
                      className="w-full px-2.5 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium mb-1">Hours</label>
                    <input
                      type="number"
                      min={1}
                      value={u.hours}
                      onChange={(e) => {
                        const copy = [...units];
                        copy[idx].hours = Number(e.target.value);
                        setUnits(copy);
                      }}
                      className="w-full px-2.5 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-1 flex items-end justify-end">
                    {units.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setUnits(units.filter((_, i) => i !== idx))}
                        className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Learning Outcome (CO)</label>
                    <input
                      type="text"
                      value={u.learningOutcome}
                      onChange={(e) => {
                        const copy = [...units];
                        copy[idx].learningOutcome = e.target.value;
                        setUnits(copy);
                      }}
                      placeholder="CO1: Design normalized ER schemas"
                      className="w-full px-2.5 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Topics (comma separated)</label>
                    <input
                      type="text"
                      value={(u.topics || []).join(', ')}
                      onChange={(e) => {
                        const copy = [...units];
                        copy[idx].topics = e.target.value
                          .split(',')
                          .map((t) => t.trim())
                          .filter(Boolean);
                        setUnits(copy);
                      }}
                      placeholder="ER Diagrams, Weak Entities, Keys"
                      className="w-full px-2.5 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium mb-1">Unit Content / Syllabus Text</label>
                  <textarea
                    rows={2}
                    value={u.contentText}
                    onChange={(e) => {
                      const copy = [...units];
                      copy[idx].contentText = e.target.value;
                      setUnits(copy);
                    }}
                    className="w-full px-2.5 py-1.5 text-sm rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    required
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
            >
              Save Syllabus
            </button>
          </div>
        </form>
      )}

      {/* Existing Syllabi List */}
      <div className="space-y-4">
        {visibleSyllabi.length === 0 ? (
          <div className="p-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center text-sm text-slate-500">
            No syllabus records found for this filter. Click &quot;Add Syllabus&quot; to create one.
          </div>
        ) : (
          visibleSyllabi.map((sy) => {
            const sub = subMap.get(sy.subjectId);
            return (
              <div
                key={sy.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {sy.title}
                      </h3>
                    </div>
                    <div className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                      <span>{sub?.code} · Version {sy.version}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {sy.isVerified ? 'Faculty Verified' : 'Needs Review'}
                      </span>
                      {sy.sourceFileName && (
                        <>
                          <span>·</span>
                          <span>Source: {sy.sourceFileName}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditSyllabus(sy)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer self-start"
                  >
                    Edit Units
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {sy.units.map((u) => (
                    <div
                      key={u.id || u.unitNumber}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        <span>Unit {u.unitNumber}</span>
                        <span className="font-mono tabular-nums text-slate-500">{u.hours} hrs</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mt-1">{u.title}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{u.contentText}</p>
                      {u.topics && u.topics.length > 0 && (
                        <div className="text-[11px] text-slate-500 mt-2">
                          Topics: {u.topics.join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
