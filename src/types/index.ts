export type UserRole = 'ADMIN' | 'HOD' | 'FACULTY';

export interface Institution {
  id: number;
  name: string;
  shortName: string;
  address: string;
  city: string;
  state: string;
  email: string;
  phone: string;
  website: string;
  logoUrl: string;
  defaultHeaderText: string;
  defaultFooterText: string;
  confidentialityLabel: string;
  requireApprovalForAll: boolean;
  aiDailyLimit: number;
  allowHodManageFaculty: boolean;
  allowHodManageSyllabus: boolean;
  allowFacultySelfApprove: boolean;
  emailNotificationsEnabled: boolean;
}

export interface Department {
  id: number;
  institutionId: number;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  role: UserRole;
  departmentId: number | null;
  designation: string;
  phone: string;
  isActive: boolean;
  canSelfApprove: boolean;
}

export interface Programme {
  id: number;
  departmentId: number;
  degreeType: string;
  code: string;
  name: string;
  durationYears: number;
  totalSemesters: number;
  isActive: boolean;
}

export interface AcademicYear {
  id: number;
  label: string;
  isCurrent: boolean;
  isActive: boolean;
}

export interface Regulation {
  id: number;
  code: string;
  name: string;
  effectiveFromYear: string;
  isActive: boolean;
}

export interface Semester {
  id: number;
  number: number;
  label: string;
  isOdd: boolean;
}

export interface Subject {
  id: number;
  departmentId: number;
  programmeId: number;
  regulationId: number | null;
  semesterId: number | null;
  code: string;
  title: string;
  credits: number;
  courseObjectives: string;
  isActive: boolean;
}

export interface FacultyAllocation {
  id: number;
  facultyUserId: number;
  subjectId: number;
  academicYearId: number | null;
}

export interface SyllabusUnit {
  id?: number;
  syllabusId?: number;
  unitNumber: number;
  title: string;
  hours: number;
  learningOutcome: string;
  contentText: string;
  topics: string[];
}

export interface Syllabus {
  id: number;
  subjectId: number;
  regulationId: number | null;
  academicYearId: number | null;
  version: number;
  title: string;
  rawExtractedText: string;
  sourceFileName: string;
  isVerified: boolean;
  status: string;
  units: SyllabusUnit[];
  updatedAt: string;
}

export interface Question {
  id: number;
  departmentId: number;
  subjectId: number;
  syllabusUnitId: number | null;
  topic: string;
  learningOutcome: string;
  questionType: string;
  questionText: string;
  options: string[] | null;
  correctAnswer: string | null;
  modelAnswer: string | null;
  markingPoints: string | null;
  referenceText: string | null;
  marks: number;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  bloomsLevel: string;
  isAiGenerated: boolean;
  facultyVerified: boolean;
  status: string;
  usageCount: number;
  createdAt: string;
}

export interface PatternSection {
  id: string;
  name: string;
  description: string;
  questionTypes: string[];
  questionCount: number;
  compulsoryCount: number;
  marksPerQuestion: number;
  hasInternalChoice: boolean;
}

export interface ExaminationPattern {
  id: number;
  departmentId: number | null;
  name: string;
  examType: string;
  totalMarks: number;
  durationMinutes: number;
  instructions: string;
  allowQuestionShuffle: boolean;
  sections: PatternSection[];
  isActive: boolean;
}

export interface PaperItem {
  id?: number;
  sectionIndex: number;
  sectionName: string;
  sectionDescription: string;
  orderIndex: number;
  questionNumberLabel: string;
  isOrChoice: boolean;
  orGroupKey: string | null;
  questionId: number | null;
  questionText: string;
  questionType: string;
  options: string[] | null;
  correctAnswer: string | null;
  modelAnswer: string | null;
  marks: number;
  difficulty: string;
  bloomsLevel: string;
  unitNumber?: number | null;
  topic: string;
}

export interface PaperReview {
  id: number;
  action: string;
  comments: string;
  versionSnapshot: number;
  reviewerName: string;
  createdAt: string;
}

export interface QuestionPaper {
  id: number;
  title: string;
  examType: string;
  examDate: string;
  departmentId: number;
  programmeId: number | null;
  regulationId: number | null;
  academicYearId: number | null;
  semesterId: number | null;
  subjectId: number;
  patternId: number | null;
  setLabel: string;
  parentPaperId: number | null;
  version: number;
  totalMarks: number;
  durationMinutes: number;
  instructions: string;
  headerText: string;
  footerText: string;
  confidentialityLabel: string;
  status: 'DRAFT' | 'SUBMITTED' | 'RETURNED' | 'REJECTED' | 'APPROVED' | 'ARCHIVED';
  createdByUserId: number | null;
  reviewedByUserId: number | null;
  reviewComments: string;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  subject?: Subject | null;
  creatorName?: string;
  reviewerName?: string | null;
  items?: PaperItem[];
  reviews?: PaperReview[];
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  relatedPaperId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  userEmail: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export const QUESTION_TYPES: Array<{ value: string; label: string }> = [
  { value: 'MCQ', label: 'Multiple Choice (MCQ)' },
  { value: 'FILL_BLANKS', label: 'Fill in the Blanks' },
  { value: 'TRUE_FALSE', label: 'True or False' },
  { value: 'MATCH_FOLLOWING', label: 'Match the Following' },
  { value: 'ONE_WORD', label: 'One-Word Answer' },
  { value: 'SHORT_ANSWER', label: 'Short Answer' },
  { value: 'BRIEF_EXPLANATION', label: 'Brief Explanation' },
  { value: 'ESSAY', label: 'Essay / Long Answer' },
  { value: 'CASE_STUDY', label: 'Case Study' },
  { value: 'APPLICATION', label: 'Application Based' },
  { value: 'NUMERICAL', label: 'Problem Solving / Numerical' },
  { value: 'SCENARIO', label: 'Scenario Based' },
];

export const BLOOMS_LEVELS = [
  'REMEMBER',
  'UNDERSTAND',
  'APPLY',
  'ANALYZE',
  'EVALUATE',
  'CREATE',
] as const;
