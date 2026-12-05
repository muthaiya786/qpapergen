# AI-Based Question Paper Generation and Examination Management System

## Development Requirements Document (Google AI Studio)

**Document purpose:** This Markdown specification is intended for the
development team to use as the project brief and as the basis for
building the application with Google AI Studio.

------------------------------------------------------------------------

## 1. Project Overview

Develop a web-based, AI-powered question paper generation and
examination management application for undergraduate (UG) programmes
across multiple academic departments.

The application must allow college administrators, Heads of Department
(HODs), and faculty members to manage departments, programmes,
semesters, subjects, syllabus units, question banks, examination
patterns, and question papers.

Faculty members must be able to generate questions with AI or select
questions manually, assemble papers, edit and preview them, and export
them as print-ready PDF or editable Word documents. Papers can be shared
through WhatsApp, email, and other supported sharing methods. All
generated content must remain editable and subject to faculty review and
the configured approval workflow.

The product should be simple to use, responsive, secure, and
configurable. It must support different departments and examination
patterns without requiring a separate application for each department.

## 2. Project Goals

-   Centralize question paper preparation for all UG departments.
-   Reduce the time required to prepare examination papers.
-   Generate syllabus-aligned questions using AI.
-   Support manual question creation and question-bank reuse.
-   Configure different examination patterns and marking schemes.
-   Provide a controlled faculty-to-HOD review and approval process.
-   Produce professional, print-ready question papers.
-   Support PDF, Word, printing, and secure sharing.
-   Maintain records, revisions, and audit history.

## 3. User Roles and Permissions

### 3.1 Admin

The Admin manages the overall college application.

**Functions** - View institution-wide dashboard and activity
summaries. - Create, edit, deactivate, and manage departments. -
Configure UG programmes, degrees, academic years, semesters, and
regulations. - Create HOD and faculty accounts. - Assign users to
departments and configure role permissions. - Configure institution
profile, logo, address, and contact details. - Configure reusable
examination patterns and paper templates. - Configure AI provider
settings and generation limits. - View all question banks and question
papers according to access policy. - View institution-wide reports and
activity logs. - Manage application settings and notification
preferences.

### 3.2 HOD

The HOD manages the academic content and question paper workflow for an
assigned department.

**Functions** - View department dashboard. - Manage department faculty
members, subject allocations, and teaching assignments. - Manage
department programmes, semesters, subjects, and syllabus records,
subject to Admin permissions. - Review faculty question banks and
generated papers. - Approve, reject, or return papers for correction
with comments. - View paper status and department-wise activity. -
Download and print approved papers. - View faculty-wise, subject-wise,
and examination-wise reports. - Maintain department-level question paper
templates.

### 3.3 Faculty

Faculty members prepare and manage questions and question papers for
their assigned subjects.

**Functions** - View assigned departments, programmes, semesters, and
subjects. - View or upload syllabus for assigned subjects, subject to
permissions. - Add, edit, categorize, and maintain questions. - Generate
questions using AI. - Import questions from supported Word or Excel
templates. - Select units, topics, question types, marks, and difficulty
levels. - Build question papers manually or with AI assistance. - Edit,
replace, delete, and reorder questions. - Save papers as drafts. -
Submit papers to HOD for review. - View review comments and revise
returned papers. - Download, print, and share papers according to access
permissions. - View previous papers and their revision history.

### 3.4 Permission Rules

-   Users must only access data permitted by their role and department
    assignment.
-   Faculty must not approve their own papers unless an institution
    explicitly configures that permission.
-   Only authorized users can view or download confidential examination
    papers.
-   Admin can configure whether HODs can manage faculty, syllabus, and
    subject allocations.
-   Every important create, edit, approval, rejection, download, and
    sharing action should be recorded in an audit log.
-   Deactivated users must not be able to sign in.

## 4. Application Modules

### 4.1 Authentication and User Management

-   Secure login and logout.
-   Password reset.
-   Role-based access control.
-   User profile and password management.
-   User activation and deactivation.
-   Department and subject assignment.
-   Optional institutional email-based account setup.

### 4.2 Institution and Academic Setup

-   Institution profile and logo.
-   Department management.
-   UG degree and programme management.
-   Academic year management.
-   Semester management.
-   Regulation and curriculum version management.
-   Course and subject management.
-   Subject code, title, credits, semester, and department mapping.

### 4.3 Syllabus Management

-   Create syllabus records by programme, regulation, semester, and
    subject.
-   Add units and topics.
-   Add course objectives and learning outcomes.
-   Upload syllabus documents in supported formats.
-   Extract text from uploaded syllabus documents for review.
-   Allow faculty to correct extracted text before it is used for AI
    generation.
-   Maintain syllabus versions and effective academic years.
-   Map questions to units, topics, and learning outcomes.

### 4.4 Question Bank Management

-   Create questions manually.
-   Generate questions using AI.
-   Edit, delete, archive, and duplicate questions.
-   Organize questions by department, programme, semester, subject,
    unit, and topic.
-   Store question type, marks, difficulty, and Bloom's Taxonomy level.
-   Add optional model answers, explanations, references, and marking
    points.
-   Search and filter questions.
-   Import questions through a documented Excel or Word template.
-   Validate imported rows and show errors before saving.
-   Detect exact and similar duplicate questions.
-   Track where a question has been used.
-   Support draft, reviewed, and approved question-bank statuses if
    enabled.

**Supported question types** - Multiple-choice questions (MCQ). - Fill
in the blanks. - True or false. - Match the following. - One-word
answers. - Short-answer questions. - Brief explanation questions. -
Essay and long-answer questions. - Case-study questions. -
Application-based questions. - Problem-solving and numerical
questions. - Scenario-based questions.

### 4.5 AI Question Generation

The AI generation screen should use a guided form.

**Inputs** - Department. - Degree or programme. - Regulation and
academic year. - Semester. - Subject. - Syllabus units and topics. -
Source syllabus text or selected approved syllabus. - Question type. -
Number of questions. - Marks per question. - Difficulty level: Easy,
Medium, Hard, or Mixed. - Bloom's Taxonomy level, if required. -
Language. - Additional instructions. - Whether model answers or answer
keys are required.

**AI generation requirements** - Generate questions only from the
selected syllabus content and instructions. - Avoid unsupported facts
and topics outside the supplied syllabus. - Use clear, grammatically
correct academic language. - Match the requested question type and
marks. - Avoid repeated or near-duplicate questions within the same
generation batch. - Generate a suggested unit/topic mapping for each
question. - Generate difficulty and Bloom's level labels as
suggestions. - Generate answer keys or model answers only when
requested. - Clearly label AI-generated content as requiring faculty
verification. - Allow the faculty member to regenerate an individual
question without losing the rest of the batch. - Allow users to edit all
generated content before saving. - Handle AI service errors and rate
limits with clear messages. - Do not claim that generated questions are
guaranteed to be correct.

### 4.6 Examination Pattern Management

Admin can create institution-wide templates. HODs can create department
templates if permitted.

**Configurable fields** - Examination name and type. - Total marks. -
Duration. - Instructions. - Number of sections. - Section names and
descriptions. - Question types allowed in each section. - Number of
questions to display. - Marks per question. - Compulsory questions. -
Internal choice or OR questions. - Unit-wise distribution. - Difficulty
distribution. - Optional Bloom's Taxonomy distribution. - Whether
question shuffling is permitted.

**Validation** - The total marks must equal the configured paper
total. - Section totals must equal the paper total. - Required question
counts must be satisfied. - Internal-choice rules must be represented
clearly. - Invalid configurations must be blocked with understandable
error messages.

### 4.7 Question Paper Builder

Provide two modes:

**Manual Builder** - Search and select questions from the question
bank. - Add questions to sections. - Reorder questions using simple
controls. - Add section instructions and paper instructions. - Add
internal-choice groups. - Preview marks and question counts while
editing.

**AI-Assisted Builder** - Select an examination pattern. - Select
syllabus units and coverage requirements. - Set difficulty
distribution. - Generate a proposed paper from eligible question-bank
items and/or newly generated questions. - Review and edit every proposed
question before saving.

**Paper editing** - Edit question text and options. - Replace a
question. - Delete a question. - Reorder questions. - Change section
allocation and marks. - Add or edit instructions. - Save as draft. -
Preview the final layout. - Validate total marks and pattern rules
before submission.

### 4.8 Multiple Paper Sets

-   Generate Set A, Set B, and additional sets.
-   Use different question combinations where possible.
-   Preserve the same examination pattern and total marks.
-   Detect repeated questions across sets.
-   Allow authorized users to compare sets.
-   Allow manual replacement of questions.
-   Do not promise zero overlap if the eligible question bank is too
    small; show a warning instead.

### 4.9 Review and Approval Workflow

Suggested workflow:

1.  Faculty creates a paper and saves it as Draft.
2.  Faculty submits the paper to the HOD.
3.  HOD reviews the paper and its pattern validation.
4.  HOD approves, rejects, or returns it for correction.
5.  If returned, faculty edits and resubmits.
6.  Approved paper becomes available for authorized download and
    sharing.
7.  Every status change and comment is recorded.

**Paper statuses** - Draft. - Submitted for Review. - Returned for
Correction. - Rejected. - Approved. - Archived.

Admin may configure whether approval is mandatory for every paper or
only selected examination types.

### 4.10 Paper Templates and Document Design

-   Institution logo and name.
-   Department and programme.
-   Degree, semester, regulation, and subject.
-   Subject code.
-   Examination title and date.
-   Duration and maximum marks.
-   General instructions.
-   Section headings and question numbering.
-   Marks aligned consistently.
-   Page numbers.
-   Configurable header and footer.
-   Optional confidentiality label.
-   A4 print layout with readable fonts and spacing.

### 4.11 Download, Print, and Sharing

**Export** - PDF download. - Editable Word (.docx) download. -
Print-friendly browser view. - Optional answer-key document, generated
separately and permission-restricted.

**Sharing** - WhatsApp share using the platform's supported share link
or share API. - Email sharing. - Copy secure paper link. - Device-native
share option where supported. - Social media sharing through supported
platform share mechanisms.

**Security** - Do not expose confidential papers through public links by
default. - Use access-controlled, expiring links where supported. -
Require authentication for restricted papers. - Record who generated,
downloaded, or shared a paper. - Never include answer keys in a
student-facing paper link by default. - Explain that WhatsApp and social
platforms may have their own privacy and sharing controls.

### 4.12 Search, History, and Reports

-   Search papers by subject, semester, faculty, examination, date, and
    status.
-   View previous question papers.
-   Duplicate a previous paper as a new draft.
-   View paper versions and revision comments.
-   Department-wise paper generation reports.
-   Faculty-wise activity reports.
-   Subject-wise question-bank reports.
-   Approval pending reports.
-   AI usage reports.
-   Export permitted reports to PDF or Excel.

### 4.13 Notifications

-   Paper submitted to HOD.
-   Paper approved or rejected.
-   Paper returned for correction.
-   Paper awaiting review.
-   User account created or deactivated.
-   Subject assigned to faculty.
-   Notifications should appear in the application.
-   Email notifications can be enabled through configuration.
-   WhatsApp notifications should only be enabled through an approved
    WhatsApp Business integration.

## 5. Suggested Screens and Navigation

### Admin Navigation

1.  Dashboard
2.  Institution Profile
3.  Departments
4.  UG Programmes
5.  Academic Years
6.  Regulations
7.  Semesters
8.  Subjects
9.  HOD Management
10. Faculty Management
11. Subject Allocation
12. Syllabus Management
13. Examination Patterns
14. Question Papers
15. Reports
16. AI Configuration
17. User Roles and Permissions
18. Audit Logs
19. Settings

### HOD Navigation

1.  Dashboard
2.  Department Profile
3.  Faculty
4.  Programmes and Semesters
5.  Subjects
6.  Syllabus
7.  Question Bank
8.  Paper Review
9.  Approved Papers
10. Paper Templates
11. Reports
12. Notifications
13. Profile

### Faculty Navigation

1.  Dashboard
2.  My Subjects
3.  My Syllabus
4.  Question Bank
5.  Add Question
6.  AI Question Generator
7.  Question Paper Builder
8.  My Question Papers
9.  Review Feedback
10. Paper History
11. Downloads and Sharing
12. Notifications
13. Profile

## 6. Main User Workflows

### Workflow A: Initial Setup

1.  Admin creates the institution profile.
2.  Admin creates departments and UG programmes.
3.  Admin configures academic years, regulations, semesters, and
    subjects.
4.  Admin creates HOD accounts and assigns departments.
5.  HOD creates or manages faculty accounts, if permitted.
6.  HOD/Admin assigns subjects to faculty.
7.  Syllabus is added and checked for accuracy.
8.  Examination patterns are configured.

### Workflow B: AI Question Generation

1.  Faculty signs in.
2.  Faculty selects an assigned subject.
3.  Faculty selects the syllabus units or topics.
4.  Faculty chooses question types, marks, count, difficulty, and
    language.
5.  AI generates a question batch.
6.  Faculty reviews, edits, regenerates, or removes questions.
7.  Faculty saves selected questions to the question bank.

### Workflow C: Create and Approve a Paper

1.  Faculty opens the Question Paper Builder.
2.  Faculty selects subject, examination, and pattern.
3.  Faculty selects questions manually or uses AI assistance.
4.  System validates marks, counts, and section rules.
5.  Faculty previews and saves the paper.
6.  Faculty submits it for HOD review.
7.  HOD approves or returns it with comments.
8.  Faculty revises and resubmits if required.
9.  Authorized users download, print, or share the approved paper.

## 7. AI Prompt and Output Requirements

The AI integration should receive structured input rather than an
unstructured instruction alone.

**Suggested generation input** - Academic context: department,
programme, semester, subject, regulation. - Syllabus: selected unit and
topic text. - Requirements: question type, quantity, marks, difficulty,
language. - Rules: no out-of-syllabus content, no duplicates, clear
academic wording. - Optional output: answer key, explanation, unit
mapping, Bloom's level.

**Expected structured output per question** - Question text. - Question
type. - Options, where applicable. - Correct answer, only if
requested. - Model answer, only if requested. - Marks. - Difficulty. -
Unit and topic mapping. - Bloom's Taxonomy level. - Faculty verification
status.

The application must validate the AI response before displaying or
saving it. If the response is incomplete or invalid, show an error and
allow regeneration. Treat AI output as a draft, not as verified academic
content.

## 8. Suggested Data Entities

The development team should design a normalized database around these
entities:

-   Institution
-   Department
-   User
-   Role
-   Permission
-   Programme
-   Regulation
-   AcademicYear
-   Semester
-   Subject
-   FacultySubjectAllocation
-   Syllabus
-   SyllabusUnit
-   SyllabusTopic
-   LearningOutcome
-   Question
-   QuestionOption
-   QuestionAnswer
-   QuestionBankTag
-   ExaminationPattern
-   ExaminationSection
-   Examination
-   QuestionPaper
-   QuestionPaperSection
-   QuestionPaperItem
-   PaperSet
-   PaperReview
-   PaperComment
-   PaperVersion
-   ExportRecord
-   ShareRecord
-   Notification
-   AIUsageLog
-   AuditLog

Every academic record should be linked to the appropriate institution,
department, programme, regulation, semester, and subject where
applicable. Use stable IDs and timestamps. Apply role and department
access checks on the server, not only in the user interface.

## 9. Suggested Technology Stack

  -----------------------------------------------------------------------
  Layer                               Suggested Technology
  ----------------------------------- -----------------------------------
  Frontend                            React.js

  UI                                  Responsive component-based design

  Backend                             Python FastAPI or Django

  Database                            PostgreSQL

  AI                                  Gemini API through a secure backend

  Authentication                      Secure session or JWT-based
                                      authentication

  Document export                     python-docx and ReportLab

  PDF preview                         PDF.js

  File storage                        Secure cloud object storage

  Notifications                       In-app and email; optional approved
                                      WhatsApp Business integration

  Hosting                             Suitable cloud hosting with
                                      environment-based configuration
  -----------------------------------------------------------------------

The team may choose equivalent technologies if they meet the security,
reliability, and maintainability requirements. Do not expose AI API keys
or privileged credentials in frontend code.

## 10. Google AI Studio Development Instructions

Use this document as the source requirements when generating the
application in Google AI Studio.

**Build approach** 1. Start with the responsive application shell,
navigation, login, and role-based dashboards. 2. Implement institution,
department, programme, semester, subject, and user management. 3.
Implement syllabus and question-bank management. 4. Implement the AI
question-generation workflow using Gemini through a secure server-side
integration. 5. Implement examination pattern configuration and
validation. 6. Implement manual and AI-assisted paper building. 7.
Implement paper review and approval. 8. Implement PDF/Word export, print
layout, and secure sharing. 9. Implement notifications, reports, audit
logs, and access-control testing.

**Development rules** - Build working forms, tables, filters, actions,
and navigation; avoid static-only screens. - Use reusable components and
consistent validation. - Use realistic sample data only for
demonstration and label it clearly. - Persist application data in the
configured database; do not rely on browser state as the permanent
database. - Enforce role permissions in backend APIs and database
queries. - Keep institution and department data isolated according to
the access model. - Add loading, empty, success, and error states. -
Confirm destructive actions such as delete and archive. - Validate all
generated question papers before export. - Keep answer keys separate
from question papers. - Make the interface usable on desktop, tablet,
and mobile. - Provide setup instructions, environment variable examples,
database migrations, and deployment documentation.

## 11. Non-Functional Requirements

-   Responsive and accessible user interface.
-   Secure authentication and authorization.
-   Server-side validation for all important operations.
-   Secure file upload with type and size restrictions.
-   Protection against unauthorized paper access.
-   Audit trail for sensitive actions.
-   Reliable database backup and recovery plan.
-   Error handling for AI and document-generation services.
-   Pagination and search for large question banks.
-   Reasonable performance for normal college usage.
-   Clear privacy and data-retention policies.

## 12. Important Validation Rules

-   A faculty member can only create papers for assigned subjects unless
    granted additional access.
-   A question must have a valid subject and syllabus mapping where
    required.
-   Marks must be positive and valid.
-   Paper total and section totals must match the selected pattern.
-   Required question counts and internal choices must be validated.
-   Questions outside the selected syllabus must be flagged for faculty
    review.
-   Duplicate detection should warn users, not silently delete content.
-   A paper cannot be marked Approved until required review checks are
    complete.
-   Any edit to an approved paper should create a new version and return
    it to the configured review process.
-   Confidential answer keys must have stricter permissions than
    question papers.

## 13. MVP Development Priority

### Phase 1 --- Core Application

-   Login and role-based access.
-   Admin, HOD, and Faculty dashboards.
-   Department, programme, semester, subject, and user management.
-   Syllabus and unit management.
-   Manual question bank.
-   Examination pattern setup.

### Phase 2 --- AI and Paper Builder

-   Gemini-powered question generation.
-   Question editing and validation.
-   Manual and AI-assisted paper builder.
-   Unit-wise and difficulty-wise distribution.
-   Paper preview and draft management.

### Phase 3 --- Approval and Output

-   HOD review and approval workflow.
-   Paper templates.
-   PDF and Word export.
-   Print-friendly layout.
-   Paper history and version management.
-   Secure sharing options.

### Phase 4 --- Advanced Features

-   Multiple paper sets.
-   Duplicate and similarity detection.
-   Bloom's Taxonomy classification.
-   Previous paper analysis.
-   Reports and analytics.
-   Email and optional WhatsApp Business notifications.
-   Advanced audit and security controls.

## 14. Acceptance Criteria

The first release is ready for pilot testing when:

-   Admin can create departments, programmes, semesters, subjects, HODs,
    and faculty accounts.
-   HOD can access and manage only the assigned department.
-   Faculty can access assigned subjects and syllabus.
-   Faculty can create questions manually and save them to a question
    bank.
-   Faculty can generate syllabus-based questions using the configured
    AI service.
-   Faculty can edit and select questions to build a paper.
-   The system validates question counts, marks, and examination pattern
    totals.
-   Faculty can submit a paper for HOD review.
-   HOD can approve or return a paper with comments.
-   Authorized users can download PDF and Word files and print a paper.
-   Confidential answer keys are not exposed in ordinary paper exports
    or public links.
-   Role restrictions are enforced by backend APIs.
-   Important actions are recorded in audit logs.
-   The application works on desktop and mobile layouts.

## 15. Final Product Direction

Deliver one simple, centralized, multi-department UG question paper
management platform. Admin controls the institution setup, HOD manages
department-level academic operations and approvals, and faculty creates
questions and examination papers. AI should reduce preparation effort
while keeping faculty review, academic accuracy, confidentiality, and
final approval under human control.
