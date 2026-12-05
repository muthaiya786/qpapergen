import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface PatternSectionConfig {
  id: string;
  name: string;
  description: string;
  questionTypes: string[];
  questionCount: number;
  compulsoryCount: number;
  marksPerQuestion: number;
  hasInternalChoice: boolean;
  unitDistribution?: Record<string, number>;
  difficultyDistribution?: Record<string, number>;
  bloomsDistribution?: Record<string, number>;
}

export const institutions = pgTable('institutions', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  address: text('address').notNull().default(''),
  city: text('city').notNull().default(''),
  state: text('state').notNull().default(''),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  website: text('website').notNull().default(''),
  logoUrl: text('logo_url').notNull().default(''),
  defaultHeaderText: text('default_header_text').notNull().default('END SEMESTER / INTERNAL EXAMINATION'),
  defaultFooterText: text('default_footer_text').notNull().default('Confidential — Strictly for Examination Use'),
  confidentialityLabel: text('confidentiality_label').notNull().default('CONFIDENTIAL'),
  requireApprovalForAll: boolean('require_approval_for_all').notNull().default(true),
  aiDailyLimit: integer('ai_daily_limit').notNull().default(50),
  allowHodManageFaculty: boolean('allow_hod_manage_faculty').notNull().default(true),
  allowHodManageSyllabus: boolean('allow_hod_manage_syllabus').notNull().default(true),
  allowFacultySelfApprove: boolean('allow_faculty_self_approve').notNull().default(false),
  emailNotificationsEnabled: boolean('email_notifications_enabled').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  institutionId: integer('institution_id')
    .references(() => institutions.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  role: text('role').notNull().default('FACULTY'), // ADMIN | HOD | FACULTY
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  designation: text('designation').notNull().default('Assistant Professor'),
  phone: text('phone').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  canSelfApprove: boolean('can_self_approve').notNull().default(false),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const programmes = pgTable('programmes', {
  id: serial('id').primaryKey(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  degreeType: text('degree_type').notNull(), // B.E., B.Tech., B.Sc., B.C.A., B.Com., B.A.
  code: text('code').notNull(),
  name: text('name').notNull(),
  durationYears: integer('duration_years').notNull().default(3),
  totalSemesters: integer('total_semesters').notNull().default(6),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const academicYears = pgTable('academic_years', {
  id: serial('id').primaryKey(),
  label: text('label').notNull().unique(),
  isCurrent: boolean('is_current').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const regulations = pgTable('regulations', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  effectiveFromYear: text('effective_from_year').notNull().default('2023'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const semesters = pgTable('semesters', {
  id: serial('id').primaryKey(),
  number: integer('number').notNull().unique(),
  label: text('label').notNull(),
  isOdd: boolean('is_odd').notNull().default(true),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  programmeId: integer('programme_id')
    .references(() => programmes.id, { onDelete: 'cascade' })
    .notNull(),
  regulationId: integer('regulation_id')
    .references(() => regulations.id, { onDelete: 'set null' }),
  semesterId: integer('semester_id')
    .references(() => semesters.id, { onDelete: 'set null' }),
  code: text('code').notNull(),
  title: text('title').notNull(),
  credits: integer('credits').notNull().default(3),
  courseObjectives: text('course_objectives').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const facultySubjectAllocations = pgTable('faculty_subject_allocations', {
  id: serial('id').primaryKey(),
  facultyUserId: integer('faculty_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  academicYearId: integer('academic_year_id').references(() => academicYears.id, {
    onDelete: 'set null',
  }),
  assignedByUserId: integer('assigned_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const syllabi = pgTable('syllabi', {
  id: serial('id').primaryKey(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  regulationId: integer('regulation_id').references(() => regulations.id, {
    onDelete: 'set null',
  }),
  academicYearId: integer('academic_year_id').references(() => academicYears.id, {
    onDelete: 'set null',
  }),
  version: integer('version').notNull().default(1),
  title: text('title').notNull(),
  rawExtractedText: text('raw_extracted_text').notNull().default(''),
  sourceFileName: text('source_file_name').notNull().default(''),
  isVerified: boolean('is_verified').notNull().default(false),
  status: text('status').notNull().default('APPROVED'), // DRAFT | APPROVED
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const syllabusUnits = pgTable('syllabus_units', {
  id: serial('id').primaryKey(),
  syllabusId: integer('syllabus_id')
    .references(() => syllabi.id, { onDelete: 'cascade' })
    .notNull(),
  unitNumber: integer('unit_number').notNull(),
  title: text('title').notNull(),
  hours: integer('hours').notNull().default(9),
  learningOutcome: text('learning_outcome').notNull().default(''),
  contentText: text('content_text').notNull().default(''),
  topics: jsonb('topics').$type<string[]>().notNull().default([]),
});

export const questions = pgTable('questions', {
  id: serial('id').primaryKey(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  syllabusUnitId: integer('syllabus_unit_id').references(() => syllabusUnits.id, {
    onDelete: 'set null',
  }),
  topic: text('topic').notNull().default(''),
  learningOutcome: text('learning_outcome').notNull().default(''),
  questionType: text('question_type').notNull(), // MCQ, FILL_BLANKS, TRUE_FALSE, MATCH_FOLLOWING, ONE_WORD, SHORT_ANSWER, BRIEF_EXPLANATION, ESSAY, CASE_STUDY, APPLICATION, NUMERICAL, SCENARIO
  questionText: text('question_text').notNull(),
  options: jsonb('options').$type<string[] | null>(),
  correctAnswer: text('correct_answer'),
  modelAnswer: text('model_answer'),
  markingPoints: text('marking_points'),
  referenceText: text('reference_text'),
  marks: integer('marks').notNull().default(2),
  difficulty: text('difficulty').notNull().default('MEDIUM'), // EASY | MEDIUM | HARD
  bloomsLevel: text('blooms_level').notNull().default('UNDERSTAND'), // REMEMBER | UNDERSTAND | APPLY | ANALYZE | EVALUATE | CREATE
  isAiGenerated: boolean('is_ai_generated').notNull().default(false),
  facultyVerified: boolean('faculty_verified').notNull().default(true),
  status: text('status').notNull().default('APPROVED'), // DRAFT | REVIEWED | APPROVED | ARCHIVED
  usageCount: integer('usage_count').notNull().default(0),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const examinationPatterns = pgTable('examination_patterns', {
  id: serial('id').primaryKey(),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  name: text('name').notNull(),
  examType: text('exam_type').notNull(),
  totalMarks: integer('total_marks').notNull(),
  durationMinutes: integer('duration_minutes').notNull().default(180),
  instructions: text('instructions').notNull().default('Answer all questions as instructed in each section.'),
  allowQuestionShuffle: boolean('allow_question_shuffle').notNull().default(true),
  sections: jsonb('sections').$type<PatternSectionConfig[]>().notNull().default([]),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const questionPapers = pgTable('question_papers', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  examType: text('exam_type').notNull(),
  examDate: text('exam_date').notNull().default(''),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  programmeId: integer('programme_id').references(() => programmes.id, {
    onDelete: 'set null',
  }),
  regulationId: integer('regulation_id').references(() => regulations.id, {
    onDelete: 'set null',
  }),
  academicYearId: integer('academic_year_id').references(() => academicYears.id, {
    onDelete: 'set null',
  }),
  semesterId: integer('semester_id').references(() => semesters.id, {
    onDelete: 'set null',
  }),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  patternId: integer('pattern_id').references(() => examinationPatterns.id, {
    onDelete: 'set null',
  }),
  setLabel: text('set_label').notNull().default('Set A'),
  parentPaperId: integer('parent_paper_id'),
  version: integer('version').notNull().default(1),
  totalMarks: integer('total_marks').notNull(),
  durationMinutes: integer('duration_minutes').notNull().default(180),
  instructions: text('instructions').notNull().default(''),
  headerText: text('header_text').notNull().default(''),
  footerText: text('footer_text').notNull().default(''),
  confidentialityLabel: text('confidentiality_label').notNull().default('CONFIDENTIAL'),
  status: text('status').notNull().default('DRAFT'), // DRAFT | SUBMITTED | RETURNED | REJECTED | APPROVED | ARCHIVED
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  reviewComments: text('review_comments').notNull().default(''),
  approvedAt: timestamp('approved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const questionPaperItems = pgTable('question_paper_items', {
  id: serial('id').primaryKey(),
  paperId: integer('paper_id')
    .references(() => questionPapers.id, { onDelete: 'cascade' })
    .notNull(),
  sectionIndex: integer('section_index').notNull(),
  sectionName: text('section_name').notNull(),
  sectionDescription: text('section_description').notNull().default(''),
  orderIndex: integer('order_index').notNull(),
  questionNumberLabel: text('question_number_label').notNull(),
  isOrChoice: boolean('is_or_choice').notNull().default(false),
  orGroupKey: text('or_group_key'),
  questionId: integer('question_id').references(() => questions.id, {
    onDelete: 'set null',
  }),
  questionText: text('question_text').notNull(),
  questionType: text('question_type').notNull(),
  options: jsonb('options').$type<string[] | null>(),
  correctAnswer: text('correct_answer'),
  modelAnswer: text('model_answer'),
  marks: integer('marks').notNull(),
  difficulty: text('difficulty').notNull().default('MEDIUM'),
  bloomsLevel: text('blooms_level').notNull().default('UNDERSTAND'),
  unitNumber: integer('unit_number'),
  topic: text('topic').notNull().default(''),
});

export const paperReviews = pgTable('paper_reviews', {
  id: serial('id').primaryKey(),
  paperId: integer('paper_id')
    .references(() => questionPapers.id, { onDelete: 'cascade' })
    .notNull(),
  reviewerUserId: integer('reviewer_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  action: text('action').notNull(), // SUBMITTED | APPROVED | RETURNED | REJECTED | REVISED
  comments: text('comments').notNull().default(''),
  versionSnapshot: integer('version_snapshot').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const paperShareLinks = pgTable('paper_share_links', {
  id: serial('id').primaryKey(),
  paperId: integer('paper_id')
    .references(() => questionPapers.id, { onDelete: 'cascade' })
    .notNull(),
  token: text('token').notNull().unique(),
  shareChannel: text('share_channel').notNull().default('LINK'), // LINK | WHATSAPP | EMAIL | DEVICE
  recipientInfo: text('recipient_info').notNull().default(''),
  includeAnswerKey: boolean('include_answer_key').notNull().default(false),
  expiresAt: timestamp('expires_at').notNull(),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  accessCount: integer('access_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('INFO'),
  relatedPaperId: integer('related_paper_id'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiUsageLogs = pgTable('ai_usage_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  subjectId: integer('subject_id').references(() => subjects.id, {
    onDelete: 'set null',
  }),
  actionType: text('action_type').notNull(),
  modelName: text('model_name').notNull(),
  requestedCount: integer('requested_count').notNull().default(0),
  generatedCount: integer('generated_count').notNull().default(0),
  status: text('status').notNull().default('SUCCESS'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  userEmail: text('user_email').notNull().default(''),
  userRole: text('user_role').notNull().default(''),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const departmentsRelations = relations(departments, ({ one, many }) => ({
  institution: one(institutions, {
    fields: [departments.institutionId],
    references: [institutions.id],
  }),
  programmes: many(programmes),
  subjects: many(subjects),
  users: many(users),
}));

export const syllabiRelations = relations(syllabi, ({ one, many }) => ({
  subject: one(subjects, {
    fields: [syllabi.subjectId],
    references: [subjects.id],
  }),
  units: many(syllabusUnits),
}));

export const syllabusUnitsRelations = relations(syllabusUnits, ({ one }) => ({
  syllabus: one(syllabi, {
    fields: [syllabusUnits.syllabusId],
    references: [syllabi.id],
  }),
}));

export const questionPapersRelations = relations(questionPapers, ({ many }) => ({
  items: many(questionPaperItems),
  reviews: many(paperReviews),
}));

export const questionPaperItemsRelations = relations(questionPaperItems, ({ one }) => ({
  paper: one(questionPapers, {
    fields: [questionPaperItems.paperId],
    references: [questionPapers.id],
  }),
}));

export const paperReviewsRelations = relations(paperReviews, ({ one }) => ({
  paper: one(questionPapers, {
    fields: [paperReviews.paperId],
    references: [questionPapers.id],
  }),
}));
