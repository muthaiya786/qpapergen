import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileText,
  History,
  KeyRound,
  Layers,
  Mail,
  MessageSquareShare,
  Printer,
  RotateCcw,
  Share2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { exportPaperToPdf } from '../utils/pdfExport';
import type { Department, Programme, QuestionPaper, Regulation, Semester, Subject } from '../types';

interface PapersViewProps {
  reviewOnly?: boolean;
  globalSearch: string;
  onEditPaper: (paperId: number) => void;
}

export const PapersAndReviewView: React.FC<PapersViewProps> = ({
  reviewOnly = false,
  globalSearch,
  onEditPaper,
}) => {
  const { apiFetch, apiDownload, effectiveRole, institution, dbUser } = useAuth();
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);

  const [statusFilter, setStatusFilter] = useState(reviewOnly ? 'SUBMITTED' : 'ALL');
  const [selectedPaper, setSelectedPaper] = useState<QuestionPaper | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [showAnswerKeyInPreview, setShowAnswerKeyInPreview] = useState(false);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareResult, setShareResult] = useState<{ url: string; expiresAt: string } | null>(null);
  const [shareChannel, setShareChannel] = useState<'LINK' | 'WHATSAPP' | 'EMAIL'>('LINK');
  const [shareExpiryHours, setShareExpiryHours] = useState(48);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadPapers = async () => {
    try {
      const [pList, ac] = await Promise.all([
        apiFetch<QuestionPaper[]>('/api/papers'),
        apiFetch<{
          subjects: Subject[];
          departments: Department[];
          programmes: Programme[];
          regulations: Regulation[];
          semesters: Semester[];
        }>('/api/academic-setup'),
      ]);
      setPapers(pList);
      setSubjects(ac.subjects);
      setDepartments(ac.departments);
      setProgrammes(ac.programmes);
      setRegulations(ac.regulations);
      setSemesters(ac.semesters);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load question papers.');
    }
  };

  useEffect(() => {
    setStatusFilter(reviewOnly ? 'SUBMITTED' : 'ALL');
    loadPapers();
  }, [reviewOnly, effectiveRole]);

  const openPaperDetails = async (id: number) => {
    setError(null);
    setShowAnswerKeyInPreview(false);
    try {
      const detail = await apiFetch<QuestionPaper>(`/api/papers/${id}`);
      setSelectedPaper(detail);
      setReviewComment('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to open paper.');
    }
  };

  const handleReviewDecision = async (action: 'APPROVED' | 'RETURNED' | 'REJECTED') => {
    if (!selectedPaper) return;
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(`/api/papers/${selectedPaper.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action, comments: reviewComment }),
      });
      setSuccess(`Paper marked as ${action}.`);
      await loadPapers();
      await openPaperDetails(selectedPaper.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Review submission failed.');
    }
  };

  const handleCreateSet = async (paper: QuestionPaper) => {
    const nextLabel = paper.setLabel === 'Set A' ? 'Set B' : paper.setLabel === 'Set B' ? 'Set C' : 'Set D';
    setError(null);
    setSuccess(null);
    try {
      const res = await apiFetch<{ paper: QuestionPaper; overlapCount: number; warning: string | null }>(
        `/api/papers/${paper.id}/create-set`,
        {
          method: 'POST',
          body: JSON.stringify({ setLabel: nextLabel }),
        }
      );
      setSuccess(
        res.warning
          ? `Created ${nextLabel}. Warning: ${res.warning}`
          : `Created alternate ${nextLabel} with zero repeated questions.`
      );
      await loadPapers();
      await openPaperDetails(res.paper.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create alternate set.');
    }
  };

  const handleDuplicate = async (paper: QuestionPaper) => {
    try {
      const copy = await apiFetch<QuestionPaper>(`/api/papers/${paper.id}/duplicate`, {
        method: 'POST',
      });
      setSuccess(`Duplicated paper as Draft "${copy.title}".`);
      await loadPapers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to duplicate paper.');
    }
  };

  const handleExportPdf = (includeAnswerKey: boolean) => {
    if (!selectedPaper) return;
    const sub = subjects.find((s) => s.id === selectedPaper.subjectId);
    const dept = departments.find((d) => d.id === selectedPaper.departmentId);
    const prog = programmes.find((p) => p.id === selectedPaper.programmeId);
    const reg = regulations.find((r) => r.id === selectedPaper.regulationId);
    const sem = semesters.find((s) => s.id === selectedPaper.semesterId);

    exportPaperToPdf({
      paper: selectedPaper,
      items: selectedPaper.items || [],
      institution,
      departmentName: dept?.name || 'Department',
      programmeName: prog ? `${prog.degreeType} ${prog.name}` : 'UG Programme',
      regulationCode: reg?.code || 'R2023',
      semesterLabel: sem?.label || 'Semester',
      subjectCode: sub?.code || 'COURSE',
      subjectTitle: sub?.title || selectedPaper.title,
      includeAnswerKey,
    });
  };

  const handleCreateShareLink = async () => {
    if (!selectedPaper) return;
    setError(null);
    try {
      const res = await apiFetch<{ token: string; expiresAt: string }>(
        `/api/papers/${selectedPaper.id}/share`,
        {
          method: 'POST',
          body: JSON.stringify({ shareChannel, expiresInHours: shareExpiryHours }),
        }
      );
      const url = `${window.location.origin}/?share=${res.token}`;
      setShareResult({ url, expiresAt: res.expiresAt });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create share link.');
    }
  };

  const q = globalSearch.toLowerCase();
  const filteredPapers = papers.filter((p) => {
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (
      q &&
      !p.title.toLowerCase().includes(q) &&
      !(p.subject?.code || '').toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const canViewAnswerKey =
    selectedPaper &&
    (effectiveRole === 'ADMIN' ||
      effectiveRole === 'HOD' ||
      selectedPaper.createdByUserId === dbUser?.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {reviewOnly ? 'HOD Paper Review & Approval Queue' : 'Question Papers, Export & Sharing'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {reviewOnly
              ? 'Verify pattern compliance, review questions, and approve or return papers with comments.'
              : 'Preview A4 formatted papers, create Set A/B variants, export PDF/Word, and share securely.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start overflow-x-auto">
          {['ALL', 'SUBMITTED', 'APPROVED', 'RETURNED', 'DRAFT'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 no-print">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 no-print">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Paper List */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden no-print">
          <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500">
            {filteredPapers.length} Question Papers
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
            {filteredPapers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No papers match this filter.</div>
            ) : (
              filteredPapers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openPaperDetails(p.id)}
                  className={`w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer ${
                    selectedPaper?.id === p.id ? 'bg-indigo-50/60 dark:bg-indigo-950/30' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                      {p.title}
                    </span>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        p.status === 'APPROVED'
                          ? 'text-emerald-600'
                          : p.status === 'SUBMITTED'
                            ? 'text-amber-600'
                            : p.status === 'RETURNED' || p.status === 'REJECTED'
                              ? 'text-red-600'
                              : 'text-slate-500'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {p.subject?.code || ''} · {p.setLabel} · v{p.version} · {p.totalMarks} Marks · By {p.creatorName}
                  </div>
                  {p.reviewComments && (
                    <div className="text-xs text-amber-700 dark:text-amber-400 mt-1.5 truncate">
                      HOD Note: {p.reviewComments}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Selected Paper Workspace & A4 Print Preview */}
        <div className="lg:col-span-7 space-y-5">
          {!selectedPaper ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-sm text-slate-500 no-print">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              Select a question paper on the left to preview, review, export, or create alternate sets.
            </div>
          ) : (
            <>
              {/* Action Toolbar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 no-print">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportPdf(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        apiDownload(
                          `/api/papers/${selectedPaper.id}/export/docx?includeAnswerKey=false`,
                          `${selectedPaper.setLabel.replace(/\s+/g, '_')}_Paper.docx`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Word (.docx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print A4</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShareResult(null);
                        setShareModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEditPaper(selectedPaper.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Edit / Revise
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateSet(selectedPaper)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Create Alt Set</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(selectedPaper)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate</span>
                    </button>
                  </div>
                </div>

                {/* Confidential Answer Key Export Bar */}
                {canViewAnswerKey && (
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                      <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                      <span>Restricted Answer Key Controls:</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAnswerKeyInPreview((p) => !p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>{showAnswerKeyInPreview ? 'Hide Keys' : 'Show Keys in Preview'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportPdf(true)}
                        className="px-2.5 py-1 rounded bg-slate-800 text-white hover:bg-slate-900 cursor-pointer"
                      >
                        Answer Key PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          apiDownload(
                            `/api/papers/${selectedPaper.id}/export/docx?includeAnswerKey=true`,
                            `${selectedPaper.setLabel.replace(/\s+/g, '_')}_AnswerKey.docx`
                          )
                        }
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Answer Key .docx
                      </button>
                    </div>
                  </div>
                )}

                {/* HOD Review Decision Panel */}
                {(effectiveRole === 'HOD' || effectiveRole === 'ADMIN') &&
                  selectedPaper.status === 'SUBMITTED' && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                        HOD Review &amp; Approval Decision
                      </label>
                      <textarea
                        rows={2}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Enter verification notes or correction instructions (required for Return / Reject)..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleReviewDecision('APPROVED')}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Paper</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewDecision('RETURNED')}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Return for Correction</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewDecision('REJECTED')}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  )}
              </div>

              {/* A4 Print-Ready Document Sheet */}
              <div className="print-paper-sheet bg-white text-slate-900 border border-slate-200 rounded-xl p-8 sm:p-10 shadow-sm space-y-6">
                <div className="text-right text-[11px] font-mono text-slate-500">
                  {selectedPaper.confidentialityLabel} · {selectedPaper.setLabel} · Version {selectedPaper.version}
                </div>

                <div className="text-center space-y-1">
                  <div className="text-base font-bold uppercase tracking-wide">
                    {institution?.name || 'College Examination Cell'}
                  </div>
                  {institution?.address && (
                    <div className="text-xs text-slate-600">
                      {[institution.address, institution.city, institution.state].filter(Boolean).join(', ')}
                    </div>
                  )}
                  <div className="text-sm font-bold pt-1">
                    {selectedPaper.headerText || selectedPaper.examType}
                    {showAnswerKeyInPreview ? ' — CONFIDENTIAL ANSWER KEY' : ''}
                  </div>
                </div>

                <div className="border border-slate-300 rounded text-xs grid grid-cols-1 sm:grid-cols-2">
                  <div className="p-2.5 border-b sm:border-r border-slate-300">
                    <strong>Department:</strong>{' '}
                    {departments.find((d) => d.id === selectedPaper.departmentId)?.name || 'Department'}
                  </div>
                  <div className="p-2.5 border-b border-slate-300">
                    <strong>Programme:</strong>{' '}
                    {programmes.find((p) => p.id === selectedPaper.programmeId)?.name || 'UG Degree'}
                  </div>
                  <div className="p-2.5 border-b sm:border-r border-slate-300">
                    <strong>Subject:</strong>{' '}
                    {subjects.find((s) => s.id === selectedPaper.subjectId)?.code} —{' '}
                    {subjects.find((s) => s.id === selectedPaper.subjectId)?.title}
                  </div>
                  <div className="p-2.5 border-b border-slate-300">
                    <strong>Semester / Reg:</strong>{' '}
                    {semesters.find((s) => s.id === selectedPaper.semesterId)?.label || 'Semester'} (
                    {regulations.find((r) => r.id === selectedPaper.regulationId)?.code || 'R2023'})
                  </div>
                  <div className="p-2.5 sm:border-r border-slate-300">
                    <strong>Date:</strong> {selectedPaper.examDate || 'TBD'} · <strong>{selectedPaper.setLabel}</strong>
                  </div>
                  <div className="p-2.5">
                    <strong>Duration:</strong> {selectedPaper.durationMinutes} Mins ·{' '}
                    <strong>Max Marks:</strong> {selectedPaper.totalMarks}
                  </div>
                </div>

                {selectedPaper.instructions && (
                  <p className="text-xs text-slate-700">
                    <strong>General Instructions:</strong> {selectedPaper.instructions}
                  </p>
                )}

                {/* Sections */}
                <div className="space-y-5">
                  {Array.from(
                    (selectedPaper.items || []).reduce((map, it) => {
                      const list = map.get(it.sectionIndex) || [];
                      list.push(it);
                      map.set(it.sectionIndex, list);
                      return map;
                    }, new Map<number, typeof selectedPaper.items>())
                  )
                    .sort((a, b) => a[0] - b[0])
                    .map(([secIdx, secItems]) => (
                      <div key={secIdx} className="space-y-3 pt-3 border-t border-slate-200">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">{secItems?.[0]?.sectionName}</h4>
                          {secItems?.[0]?.sectionDescription && (
                            <p className="text-xs italic text-slate-600">{secItems[0].sectionDescription}</p>
                          )}
                        </div>

                        <div className="space-y-3">
                          {secItems?.map((it, i) => {
                            const prev = i > 0 ? secItems[i - 1] : null;
                            const showOrDivider =
                              it.isOrChoice && prev && prev.orGroupKey && it.orGroupKey === prev.orGroupKey;
                            return (
                              <React.Fragment key={it.id || i}>
                                {showOrDivider && (
                                  <div className="text-center text-xs font-bold text-slate-500 py-0.5">— OR —</div>
                                )}
                                <div className="text-sm flex justify-between gap-4">
                                  <div className="space-y-1">
                                    <p>
                                      <span className="font-bold mr-2">{it.questionNumberLabel}.</span>
                                      {it.questionText}
                                    </p>
                                    {it.options && it.options.length > 0 && (
                                      <div className="pl-5 text-xs text-slate-700 flex flex-wrap gap-x-5 gap-y-1">
                                        {it.options.map((opt, oIdx) => (
                                          <span key={oIdx}>
                                            ({String.fromCharCode(97 + oIdx)}) {opt}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    {showAnswerKeyInPreview && (it.correctAnswer || it.modelAnswer) && (
                                      <div className="pl-5 text-xs text-emerald-700 font-medium">
                                        Answer Key: {[it.correctAnswer, it.modelAnswer].filter(Boolean).join(' — ')}
                                      </div>
                                    )}
                                  </div>
                                  <span className="font-mono text-xs font-semibold text-slate-700 shrink-0 tabular-nums">
                                    [{it.marks}M]
                                  </span>
                                </div>
                              </React.Fragment>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                </div>

                <div className="pt-4 border-t border-slate-200 text-center text-[11px] text-slate-500">
                  {selectedPaper.footerText}
                </div>
              </div>

              {/* Revision & Approval History */}
              {selectedPaper.reviews && selectedPaper.reviews.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 no-print">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <History className="w-4 h-4 text-indigo-600" />
                    <span>Revision &amp; Approval History</span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {selectedPaper.reviews.map((rev) => (
                      <div key={rev.id} className="py-2.5 flex items-start justify-between gap-4">
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">{rev.action}</span>{' '}
                          <span className="text-slate-500">by {rev.reviewerName} (v{rev.versionSnapshot})</span>
                          {rev.comments && <p className="text-slate-600 dark:text-slate-400 mt-0.5">{rev.comments}</p>}
                        </div>
                        <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                          {new Date(rev.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Secure Sharing Modal */}
      {shareModalOpen && selectedPaper && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Secure Paper Sharing
              </h3>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              Generate an authenticated, time-limited link. Answer keys are never included in shared paper links. Note: External platforms such as WhatsApp apply their own messaging privacy controls.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Share Channel</label>
                <select
                  value={shareChannel}
                  onChange={(e) => setShareChannel(e.target.value as 'LINK' | 'WHATSAPP' | 'EMAIL')}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="LINK">Copy Secure Link</option>
                  <option value="WHATSAPP">WhatsApp Share</option>
                  <option value="EMAIL">Email Share</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Expires In</label>
                <select
                  value={shareExpiryHours}
                  onChange={(e) => setShareExpiryHours(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value={24}>24 Hours</option>
                  <option value={48}>48 Hours</option>
                  <option value={168}>7 Days</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreateShareLink}
              className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              Generate Expiring Secure Link
            </button>

            {shareResult && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="text-xs font-mono break-all text-slate-800 dark:text-slate-200">
                  {shareResult.url}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(shareResult.url)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-900 text-white text-xs cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy Link</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `ExamCraft Question Paper (${selectedPaper.title}): ${shareResult.url}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 text-white text-xs"
                  >
                    <MessageSquareShare className="w-3 h-3" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={`mailto:?subject=${encodeURIComponent(selectedPaper.title)}&body=${encodeURIComponent(
                      `Access the authorized question paper link (authentication required, expires ${new Date(shareResult.expiresAt).toLocaleString()}): ${shareResult.url}`
                    )}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 text-xs"
                  >
                    <Mail className="w-3 h-3" />
                    <span>Email</span>
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
