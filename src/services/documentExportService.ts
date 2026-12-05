import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';

export interface PaperExportItem {
  sectionIndex: number;
  sectionName: string;
  sectionDescription: string;
  questionNumberLabel: string;
  isOrChoice: boolean;
  orGroupKey: string | null;
  questionText: string;
  questionType: string;
  options: string[] | null;
  correctAnswer: string | null;
  modelAnswer: string | null;
  marks: number;
  unitNumber: number | null;
  bloomsLevel: string;
}

export interface PaperExportPayload {
  institutionName: string;
  institutionAddress: string;
  departmentName: string;
  programmeName: string;
  regulationCode: string;
  semesterLabel: string;
  subjectCode: string;
  subjectTitle: string;
  title: string;
  examType: string;
  examDate: string;
  setLabel: string;
  totalMarks: number;
  durationMinutes: number;
  instructions: string;
  headerText: string;
  footerText: string;
  confidentialityLabel: string;
  items: PaperExportItem[];
}

export async function generateQuestionPaperDocx(
  paper: PaperExportPayload,
  includeAnswerKey: boolean
): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [];

  // Institution & Exam Header
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: paper.institutionName.toUpperCase(),
          bold: true,
          size: 28,
          font: 'Calibri',
        }),
      ],
    })
  );

  if (paper.institutionAddress) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: paper.institutionAddress,
            size: 18,
            color: '475569',
            font: 'Calibri',
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: `${paper.headerText || paper.examType}${includeAnswerKey ? ' — CONFIDENTIAL ANSWER KEY' : ''}`,
          bold: true,
          size: 22,
          font: 'Calibri',
        }),
      ],
    })
  );

  // Metadata Box Table
  const metaRows = [
    [
      `Department: ${paper.departmentName}`,
      `Programme: ${paper.programmeName}`,
    ],
    [
      `Subject: ${paper.subjectCode} — ${paper.subjectTitle}`,
      `Semester / Reg: ${paper.semesterLabel} (${paper.regulationCode})`,
    ],
    [
      `Date: ${paper.examDate || 'TBD'} | Set: ${paper.setLabel}`,
      `Duration: ${paper.durationMinutes} Mins | Max Marks: ${paper.totalMarks}`,
    ],
  ];

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: metaRows.map(
        ([left, right]) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                },
                children: [
                  new Paragraph({
                    spacing: { before: 60, after: 60 },
                    children: [new TextRun({ text: left, size: 20, font: 'Calibri' })],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                },
                children: [
                  new Paragraph({
                    spacing: { before: 60, after: 60 },
                    children: [new TextRun({ text: right, size: 20, font: 'Calibri' })],
                  }),
                ],
              }),
            ],
          })
      ),
    })
  );

  // Instructions
  if (paper.instructions) {
    children.push(
      new Paragraph({
        spacing: { before: 160, after: 120 },
        children: [
          new TextRun({ text: 'General Instructions: ', bold: true, size: 20, font: 'Calibri' }),
          new TextRun({ text: paper.instructions, size: 20, font: 'Calibri' }),
        ],
      })
    );
  }

  // Group items by sectionIndex
  const sectionMap = new Map<number, PaperExportItem[]>();
  for (const item of paper.items) {
    const arr = sectionMap.get(item.sectionIndex) || [];
    arr.push(item);
    sectionMap.set(item.sectionIndex, arr);
  }

  const sortedSections = Array.from(sectionMap.entries()).sort((a, b) => a[0] - b[0]);

  for (const [, secItems] of sortedSections) {
    const first = secItems[0];
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 220, after: 60 },
        children: [
          new TextRun({
            text: first.sectionName,
            bold: true,
            size: 22,
            font: 'Calibri',
          }),
        ],
      })
    );

    if (first.sectionDescription) {
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [
            new TextRun({
              text: first.sectionDescription,
              italics: true,
              size: 19,
              color: '475569',
              font: 'Calibri',
            }),
          ],
        })
      );
    }

    for (let i = 0; i < secItems.length; i++) {
      const item = secItems[i];
      const prev = i > 0 ? secItems[i - 1] : null;
      if (item.isOrChoice && prev && prev.orGroupKey && item.orGroupKey === prev.orGroupKey) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 60, after: 60 },
            children: [new TextRun({ text: '— OR —', bold: true, size: 19, font: 'Calibri' })],
          })
        );
      }

      children.push(
        new Paragraph({
          spacing: { before: 100, after: 60 },
          children: [
            new TextRun({
              text: `${item.questionNumberLabel}. `,
              bold: true,
              size: 21,
              font: 'Calibri',
            }),
            new TextRun({
              text: item.questionText,
              size: 21,
              font: 'Calibri',
            }),
            new TextRun({
              text: `   [${item.marks} Marks${item.bloomsLevel ? ` · ${item.bloomsLevel}` : ''}]`,
              bold: true,
              size: 19,
              color: '334155',
              font: 'Calibri',
            }),
          ],
        })
      );

      if (item.options && item.options.length > 0) {
        const letters = ['a', 'b', 'c', 'd', 'e'];
        children.push(
          new Paragraph({
            indent: { left: 420 },
            spacing: { after: 60 },
            children: item.options.map(
              (opt, oIdx) =>
                new TextRun({
                  text: `(${letters[oIdx] || oIdx + 1}) ${opt}    `,
                  size: 20,
                  font: 'Calibri',
                })
            ),
          })
        );
      }

      if (includeAnswerKey && (item.correctAnswer || item.modelAnswer)) {
        children.push(
          new Paragraph({
            indent: { left: 420 },
            spacing: { after: 100 },
            children: [
              new TextRun({
                text: 'Answer / Marking Key: ',
                bold: true,
                size: 19,
                color: '0F766E',
                font: 'Calibri',
              }),
              new TextRun({
                text: [item.correctAnswer, item.modelAnswer].filter(Boolean).join(' — '),
                size: 19,
                color: '0F766E',
                font: 'Calibri',
              }),
            ],
          })
        );
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${paper.confidentialityLabel || 'CONFIDENTIAL'} · ${paper.subjectCode} · ${paper.setLabel}`,
                    size: 16,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${paper.footerText || ''}   |   Page `,
                    size: 16,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 16,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                  new TextRun({
                    text: ' of ',
                    size: 16,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    size: 16,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return await Packer.toBuffer(doc);
}

export async function generateQuestionBankTemplateExcel(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Questions Template');
  sheet.columns = [
    { header: 'QuestionType', key: 'QuestionType', width: 18 },
    { header: 'QuestionText', key: 'QuestionText', width: 55 },
    { header: 'OptionsPipeSeparated', key: 'OptionsPipeSeparated', width: 38 },
    { header: 'CorrectAnswer', key: 'CorrectAnswer', width: 22 },
    { header: 'ModelAnswer', key: 'ModelAnswer', width: 42 },
    { header: 'Marks', key: 'Marks', width: 10 },
    { header: 'Difficulty', key: 'Difficulty', width: 14 },
    { header: 'BloomsLevel', key: 'BloomsLevel', width: 16 },
    { header: 'UnitNumber', key: 'UnitNumber', width: 12 },
    { header: 'Topic', key: 'Topic', width: 22 },
  ];

  sheet.addRow({
    QuestionType: 'MCQ',
    QuestionText: 'Which normal form eliminates transitive dependencies?',
    OptionsPipeSeparated: '1NF | 2NF | 3NF | Unnormalized',
    CorrectAnswer: '3NF',
    ModelAnswer: 'Third Normal Form removes transitive dependencies of non-prime attributes on candidate keys.',
    Marks: 2,
    Difficulty: 'EASY',
    BloomsLevel: 'REMEMBER',
    UnitNumber: 3,
    Topic: 'Normalization',
  });

  sheet.addRow({
    QuestionType: 'ESSAY',
    QuestionText: 'Explain Two-Phase Locking and how Strict 2PL prevents cascading aborts.',
    OptionsPipeSeparated: '',
    CorrectAnswer: '',
    ModelAnswer: 'Describe growing phase, shrinking phase, and holding exclusive locks until commit.',
    Marks: 15,
    Difficulty: 'MEDIUM',
    BloomsLevel: 'ANALYZE',
    UnitNumber: 4,
    Topic: 'Concurrency Control',
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function generateReportsExcel(reportData: {
  departmentStats: Array<{ code: string; name: string; subjects: number; questions: number; papers: number; approvedPapers: number }>;
  facultyStats: Array<{ name: string; email: string; department: string; questionsCreated: number; papersCreated: number }>;
  aiStats: Array<{ date: string; model: string; requested: number; generated: number; status: string }>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();

  const deptSheet = wb.addWorksheet('Department Summary');
  deptSheet.columns = [
    { header: 'Department Code', key: 'code', width: 18 },
    { header: 'Department Name', key: 'name', width: 36 },
    { header: 'Subjects', key: 'subjects', width: 12 },
    { header: 'Question Bank Count', key: 'questions', width: 20 },
    { header: 'Total Papers', key: 'papers', width: 15 },
    { header: 'Approved Papers', key: 'approvedPapers', width: 18 },
  ];
  reportData.departmentStats.forEach((row) => deptSheet.addRow(row));

  const facSheet = wb.addWorksheet('Faculty Activity');
  facSheet.columns = [
    { header: 'Faculty Name', key: 'name', width: 30 },
    { header: 'Email', key: 'email', width: 32 },
    { header: 'Department', key: 'department', width: 24 },
    { header: 'Questions Created', key: 'questionsCreated', width: 18 },
    { header: 'Papers Created', key: 'papersCreated', width: 16 },
  ];
  reportData.facultyStats.forEach((row) => facSheet.addRow(row));

  const aiSheet = wb.addWorksheet('AI Usage Log');
  aiSheet.columns = [
    { header: 'Timestamp', key: 'date', width: 24 },
    { header: 'Model', key: 'model', width: 22 },
    { header: 'Requested Count', key: 'requested', width: 16 },
    { header: 'Generated Count', key: 'generated', width: 16 },
    { header: 'Status', key: 'status', width: 14 },
  ];
  reportData.aiStats.forEach((row) => aiSheet.addRow(row));

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
