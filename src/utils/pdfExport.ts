import { jsPDF } from 'jspdf';
import type { Institution, PaperItem, QuestionPaper } from '../types';

export function exportPaperToPdf(params: {
  paper: QuestionPaper;
  items: PaperItem[];
  institution: Institution | null;
  departmentName: string;
  programmeName: string;
  regulationCode: string;
  semesterLabel: string;
  subjectCode: string;
  subjectTitle: string;
  includeAnswerKey: boolean;
}) {
  const {
    paper,
    items,
    institution,
    departmentName,
    programmeName,
    regulationCode,
    semesterLabel,
    subjectCode,
    subjectTitle,
    includeAnswerKey,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 20) {
      doc.addPage();
      y = 18;
    }
  };

  // Confidentiality top label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${paper.confidentialityLabel || 'CONFIDENTIAL'} · ${paper.setLabel} · v${paper.version}`,
    pageWidth - margin,
    10,
    { align: 'right' }
  );

  // Institution Title
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.text((institution?.name || 'COLLEGE EXAMINATION CELL').toUpperCase(), pageWidth / 2, y, {
    align: 'center',
  });
  y += 5.5;

  if (institution?.address) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text([institution.address, institution.city, institution.state].filter(Boolean).join(', '), pageWidth / 2, y, {
      align: 'center',
    });
    y += 5.5;
  }

  // Exam Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${paper.headerText || paper.examType}${includeAnswerKey ? ' — CONFIDENTIAL ANSWER KEY' : ''}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 7;

  // Metadata Box
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, contentWidth, 21);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);

  doc.text(`Department: ${departmentName}`, margin + 3, y + 5.5);
  doc.text(`Programme: ${programmeName}`, margin + contentWidth / 2 + 2, y + 5.5);

  doc.text(`Course: ${subjectCode} — ${subjectTitle}`, margin + 3, y + 11.5);
  doc.text(`${semesterLabel} (${regulationCode})`, margin + contentWidth / 2 + 2, y + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.text(`Date: ${paper.examDate || 'TBD'}  |  Set: ${paper.setLabel}`, margin + 3, y + 17.5);
  doc.text(`Time: ${paper.durationMinutes} Mins  |  Max Marks: ${paper.totalMarks}`, margin + contentWidth / 2 + 2, y + 17.5);
  y += 27;

  // Instructions
  if (paper.instructions) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Instructions:', margin, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    const instrLines = doc.splitTextToSize(paper.instructions, contentWidth);
    doc.text(instrLines, margin, y);
    y += instrLines.length * 4.5 + 4;
  }

  // Sections
  const sectionMap = new Map<number, PaperItem[]>();
  for (const item of items) {
    const arr = sectionMap.get(item.sectionIndex) || [];
    arr.push(item);
    sectionMap.set(item.sectionIndex, arr);
  }
  const sortedSections = Array.from(sectionMap.entries()).sort((a, b) => a[0] - b[0]);

  for (const [, secItems] of sortedSections) {
    const first = secItems[0];
    checkPageBreak(18);

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(first.sectionName, margin, y);
    y += 4.5;

    if (first.sectionDescription) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(first.sectionDescription, margin, y);
      y += 6;
    }

    for (let i = 0; i < secItems.length; i++) {
      const it = secItems[i];
      const prev = i > 0 ? secItems[i - 1] : null;

      if (it.isOrChoice && prev && prev.orGroupKey && it.orGroupKey === prev.orGroupKey) {
        checkPageBreak(7);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text('— OR —', pageWidth / 2, y, { align: 'center' });
        y += 5.5;
      }

      const qLines = doc.splitTextToSize(`${it.questionNumberLabel}. ${it.questionText}`, contentWidth - 24);
      checkPageBreak(qLines.length * 5 + 10);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(qLines, margin, y);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`[${it.marks}M]`, pageWidth - margin, y, { align: 'right' });
      y += qLines.length * 4.8 + 2;

      if (it.options && it.options.length > 0) {
        const letters = ['a', 'b', 'c', 'd', 'e'];
        const optText = it.options.map((o, idx) => `(${letters[idx] || idx + 1}) ${o}`).join('    ');
        const optLines = doc.splitTextToSize(optText, contentWidth - 10);
        checkPageBreak(optLines.length * 4.5 + 4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.text(optLines, margin + 6, y);
        y += optLines.length * 4.5 + 2;
      }

      if (includeAnswerKey && (it.correctAnswer || it.modelAnswer)) {
        const ansStr = `Key: ${[it.correctAnswer, it.modelAnswer].filter(Boolean).join(' — ')}`;
        const ansLines = doc.splitTextToSize(ansStr, contentWidth - 10);
        checkPageBreak(ansLines.length * 4.5 + 4);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 118, 110);
        doc.text(ansLines, margin + 6, y);
        y += ansLines.length * 4.3 + 3;
      }

      y += 2;
    }
  }

  // Page numbers & footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(paper.footerText || '', margin, pageHeight - 10);
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
  }

  const fileName = `${subjectCode}_${paper.setLabel.replace(/\s+/g, '_')}${includeAnswerKey ? '_AnswerKey' : ''}.pdf`;
  doc.save(fileName);
}
