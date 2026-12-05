import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import { db } from '../db/index.ts';
import {
  academicYears,
  aiUsageLogs,
  auditLogs,
  departments,
  examinationPatterns,
  facultySubjectAllocations,
  institutions,
  notifications,
  paperReviews,
  paperShareLinks,
  programmes,
  questionPaperItems,
  questionPapers,
  questions,
  regulations,
  semesters,
  subjects,
  syllabi,
  syllabusUnits,
  users,
  type PatternSectionConfig,
} from '../db/schema.ts';
import { createNotification, recordAuditLog } from '../db/users.ts';
import { requireAuth, requireRoles, type AuthRequest } from '../middleware/auth.ts';
import { generateQuestionBatch, GEMINI_MODEL } from '../services/geminiService.ts';
import {
  generateQuestionBankTemplateExcel,
  generateQuestionPaperDocx,
  generateReportsExcel,
} from '../services/documentExportService.ts';

export const apiRouter = Router();

const VALID_QUESTION_TYPES = new Set([
  'MCQ',
  'FILL_BLANKS',
  'TRUE_FALSE',
  'MATCH_FOLLOWING',
  'ONE_WORD',
  'SHORT_ANSWER',
  'BRIEF_EXPLANATION',
  'ESSAY',
  'CASE_STUDY',
  'APPLICATION',
  'NUMERICAL',
  'SCENARIO',
]);

function normalizeTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
}

function jaccardSimilarity(a: string, b: string): number {
  const setA = normalizeTokens(a);
  const setB = normalizeTokens(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

async function getInstitutionConfig() {
  const rows = await db.select().from(institutions).limit(1);
  return rows[0] || null;
}

async function getFacultyAssignedSubjectIds(userId: number): Promise<number[]> {
  const rows = await db
    .select({ subjectId: facultySubjectAllocations.subjectId })
    .from(facultySubjectAllocations)
    .where(eq(facultySubjectAllocations.facultyUserId, userId));
  return rows.map((r) => r.subjectId);
}

async function canAccessSubject(req: AuthRequest, subjectId: number): Promise<boolean> {
  if (req.effectiveRole === 'ADMIN') return true;
  const subRows = await db.select().from(subjects).where(eq(subjects.id, subjectId)).limit(1);
  if (subRows.length === 0) return false;
  const sub = subRows[0];

  if (req.effectiveRole === 'HOD') {
    if (!req.effectiveDepartmentId) return true;
    return sub.departmentId === req.effectiveDepartmentId;
  }

  // FACULTY: assigned subjects OR if none explicitly assigned yet, department subjects are viewable?
  // Requirement 12: "A faculty member can only create papers for assigned subjects unless granted additional access."
  const assigned = await getFacultyAssignedSubjectIds(req.dbUser!.id);
  if (assigned.includes(subjectId)) return true;
  // Also allow if Admin is previewing FACULTY role and hasn't assigned self yet
  if (req.dbUser!.role === 'ADMIN' && req.effectiveRole === 'FACULTY') {
    return !req.effectiveDepartmentId || sub.departmentId === req.effectiveDepartmentId;
  }
  return false;
}

function validatePatternConfig(
  totalMarks: number,
  durationMinutes: number,
  sections: PatternSectionConfig[]
): string | null {
  if (!Number.isFinite(totalMarks) || totalMarks <= 0) {
    return 'Total marks must be a positive number.';
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    return 'Examination duration must be greater than 0 minutes.';
  }
  if (!Array.isArray(sections) || sections.length === 0) {
    return 'At least one examination section is required.';
  }

  let computedTotal = 0;
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    if (!s.name || !s.name.trim()) {
      return `Section ${i + 1} must have a name.`;
    }
    if (!Number.isFinite(s.marksPerQuestion) || s.marksPerQuestion <= 0) {
      return `Section "${s.name}" marks per question must be positive.`;
    }
    if (!Number.isFinite(s.compulsoryCount) || s.compulsoryCount <= 0) {
      return `Section "${s.name}" compulsory question count must be at least 1.`;
    }
    if (!Number.isFinite(s.questionCount) || s.questionCount < s.compulsoryCount) {
      return `Section "${s.name}" total questions (${s.questionCount}) cannot be less than compulsory questions (${s.compulsoryCount}).`;
    }
    if (!Array.isArray(s.questionTypes) || s.questionTypes.length === 0) {
      return `Section "${s.name}" must allow at least one question type.`;
    }
    computedTotal += s.compulsoryCount * s.marksPerQuestion;
  }

  if (computedTotal !== totalMarks) {
    return `Section compulsory marks sum (${computedTotal}) does not equal pattern Total Marks (${totalMarks}).`;
  }

  return null;
}

// All routes below require Firebase Auth
apiRouter.use(requireAuth);

// 1. Profile & Context
apiRouter.get('/me', async (req: AuthRequest, res) => {
  try {
    const inst = await getInstitutionConfig();
    const assignedSubjectIds = await getFacultyAssignedSubjectIds(req.dbUser!.id);
    const unreadRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, req.dbUser!.id), eq(notifications.isRead, false)));

    const allDepts = await db.select().from(departments).orderBy(departments.code);

    res.json({
      user: req.dbUser,
      effectiveRole: req.effectiveRole,
      effectiveDepartmentId: req.effectiveDepartmentId,
      canSimulateRoles: req.dbUser!.role === 'ADMIN',
      institution: inst,
      assignedSubjectIds,
      unreadNotifications: unreadRows[0]?.count ?? 0,
      departments: allDepts,
    });
  } catch (error: unknown) {
    console.error('Error in GET /api/me:', error);
    res.status(500).json({ error: 'Failed to load user workspace context.' });
  }
});

apiRouter.put('/me/profile', async (req: AuthRequest, res) => {
  try {
    const { fullName, designation, phone } = req.body;
    const [updated] = await db
      .update(users)
      .set({
        fullName: String(fullName || req.dbUser!.fullName).trim(),
        designation: String(designation || req.dbUser!.designation).trim(),
        phone: String(phone || '').trim(),
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'UPDATE_PROFILE',
      entityType: 'USER',
      entityId: req.dbUser!.id,
      details: 'Updated personal profile details.',
    });

    res.json(updated);
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// 2. Dashboard Metrics & Analytics
apiRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const role = req.effectiveRole!;
    const deptId = req.effectiveDepartmentId;

    const allDepts = await db.select().from(departments);
    const allSubjects = await db.select().from(subjects);
    const allQuestions = await db.select().from(questions);
    const allPapers = await db.select().from(questionPapers).orderBy(desc(questionPapers.updatedAt));
    const allAiLogs = await db.select().from(aiUsageLogs).orderBy(desc(aiUsageLogs.createdAt)).limit(50);
    const assignedIds = await getFacultyAssignedSubjectIds(req.dbUser!.id);

    const scopedSubjects =
      role === 'ADMIN'
        ? allSubjects
        : role === 'HOD' && deptId
          ? allSubjects.filter((s) => s.departmentId === deptId)
          : assignedIds.length > 0
            ? allSubjects.filter((s) => assignedIds.includes(s.id))
            : deptId
              ? allSubjects.filter((s) => s.departmentId === deptId)
              : allSubjects;

    const scopedSubjectIds = new Set(scopedSubjects.map((s) => s.id));

    const scopedQuestions =
      role === 'ADMIN'
        ? allQuestions
        : role === 'HOD' && deptId
          ? allQuestions.filter((q) => q.departmentId === deptId)
          : allQuestions.filter((q) => scopedSubjectIds.has(q.subjectId) || q.createdByUserId === req.dbUser!.id);

    const scopedPapers =
      role === 'ADMIN'
        ? allPapers
        : role === 'HOD' && deptId
          ? allPapers.filter((p) => p.departmentId === deptId)
          : allPapers.filter((p) => scopedSubjectIds.has(p.subjectId) || p.createdByUserId === req.dbUser!.id);

    const statusCounts: Record<string, number> = {
      DRAFT: 0,
      SUBMITTED: 0,
      RETURNED: 0,
      REJECTED: 0,
      APPROVED: 0,
      ARCHIVED: 0,
    };
    for (const p of scopedPapers) {
      statusCounts[p.status] = (statusCounts[p.status] || 0) + 1;
    }

    const difficultyCounts: Record<string, number> = { EASY: 0, MEDIUM: 0, HARD: 0 };
    for (const q of scopedQuestions) {
      difficultyCounts[q.difficulty] = (difficultyCounts[q.difficulty] || 0) + 1;
    }

    const deptBreakdown = allDepts.map((d) => {
      const dPapers = allPapers.filter((p) => p.departmentId === d.id);
      const dQuestions = allQuestions.filter((q) => q.departmentId === d.id);
      return {
        code: d.code,
        name: d.name,
        questions: dQuestions.length,
        papers: dPapers.length,
        approved: dPapers.filter((p) => p.status === 'APPROVED').length,
      };
    });

    const recentAudit = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(8);

    res.json({
      summary: {
        departmentsCount: allDepts.filter((d) => d.isActive).length,
        subjectsCount: scopedSubjects.length,
        questionsCount: scopedQuestions.length,
        aiQuestionsCount: scopedQuestions.filter((q) => q.isAiGenerated).length,
        papersCount: scopedPapers.length,
        pendingReviewCount: statusCounts.SUBMITTED,
        approvedCount: statusCounts.APPROVED,
        returnedCount: statusCounts.RETURNED,
      },
      statusCounts,
      difficultyCounts,
      deptBreakdown,
      recentPapers: scopedPapers.slice(0, 6),
      aiUsageCount: allAiLogs.reduce((acc, l) => acc + l.generatedCount, 0),
      recentAudit,
    });
  } catch (error) {
    console.error('Error loading dashboard:', error);
    res.status(500).json({ error: 'Failed to load dashboard summary.' });
  }
});

// 3. Institution Profile & Settings
apiRouter.get('/institution', async (_req, res) => {
  try {
    const inst = await getInstitutionConfig();
    res.json(inst);
  } catch (error) {
    console.error('Error fetching institution:', error);
    res.status(500).json({ error: 'Failed to load institution profile.' });
  }
});

apiRouter.put('/institution', requireRoles('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const inst = await getInstitutionConfig();
    if (!inst) return res.status(404).json({ error: 'Institution not found.' });

    const {
      name,
      shortName,
      address,
      city,
      state,
      email,
      phone,
      website,
      logoUrl,
      defaultHeaderText,
      defaultFooterText,
      confidentialityLabel,
      requireApprovalForAll,
      aiDailyLimit,
      allowHodManageFaculty,
      allowHodManageSyllabus,
      allowFacultySelfApprove,
      emailNotificationsEnabled,
    } = req.body;

    const [updated] = await db
      .update(institutions)
      .set({
        name: String(name || inst.name).trim(),
        shortName: String(shortName || inst.shortName).trim(),
        address: String(address ?? inst.address),
        city: String(city ?? inst.city),
        state: String(state ?? inst.state),
        email: String(email ?? inst.email),
        phone: String(phone ?? inst.phone),
        website: String(website ?? inst.website),
        logoUrl: String(logoUrl ?? inst.logoUrl),
        defaultHeaderText: String(defaultHeaderText ?? inst.defaultHeaderText),
        defaultFooterText: String(defaultFooterText ?? inst.defaultFooterText),
        confidentialityLabel: String(confidentialityLabel ?? inst.confidentialityLabel),
        requireApprovalForAll: Boolean(requireApprovalForAll ?? inst.requireApprovalForAll),
        aiDailyLimit: Math.max(1, Number(aiDailyLimit ?? inst.aiDailyLimit)),
        allowHodManageFaculty: Boolean(allowHodManageFaculty ?? inst.allowHodManageFaculty),
        allowHodManageSyllabus: Boolean(allowHodManageSyllabus ?? inst.allowHodManageSyllabus),
        allowFacultySelfApprove: Boolean(allowFacultySelfApprove ?? inst.allowFacultySelfApprove),
        emailNotificationsEnabled: Boolean(emailNotificationsEnabled ?? inst.emailNotificationsEnabled),
        updatedAt: new Date(),
      })
      .where(eq(institutions.id, inst.id))
      .returning();

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'UPDATE_INSTITUTION',
      entityType: 'INSTITUTION',
      entityId: inst.id,
      details: `Updated institution profile & governance policies (${updated.name}).`,
    });

    res.json(updated);
  } catch (error) {
    console.error('Error updating institution:', error);
    res.status(500).json({ error: 'Failed to update institution profile.' });
  }
});

// 4. Departments, Programmes, Years, Regulations, Semesters, Subjects
apiRouter.get('/academic-setup', async (req: AuthRequest, res) => {
  try {
    const [deptRows, progRows, yearRows, regRows, semRows, subRows, allocRows] = await Promise.all([
      db.select().from(departments).orderBy(departments.code),
      db.select().from(programmes).orderBy(programmes.code),
      db.select().from(academicYears).orderBy(desc(academicYears.label)),
      db.select().from(regulations).orderBy(regulations.code),
      db.select().from(semesters).orderBy(semesters.number),
      db.select().from(subjects).orderBy(subjects.code),
      db.select().from(facultySubjectAllocations),
    ]);

    const role = req.effectiveRole!;
    const deptId = req.effectiveDepartmentId;
    const assigned = await getFacultyAssignedSubjectIds(req.dbUser!.id);

    const visibleSubjects =
      role === 'ADMIN'
        ? subRows
        : role === 'HOD' && deptId
          ? subRows.filter((s) => s.departmentId === deptId)
          : assigned.length > 0
            ? subRows.filter((s) => assigned.includes(s.id))
            : deptId
              ? subRows.filter((s) => s.departmentId === deptId)
              : subRows;

    res.json({
      departments: deptRows,
      programmes: progRows,
      academicYears: yearRows,
      regulations: regRows,
      semesters: semRows,
      subjects: visibleSubjects,
      allSubjects: subRows,
      allocations: allocRows,
    });
  } catch (error) {
    console.error('Error fetching academic setup:', error);
    res.status(500).json({ error: 'Failed to load academic structure.' });
  }
});

apiRouter.post('/departments', requireRoles('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const inst = await getInstitutionConfig();
    if (!inst) return res.status(400).json({ error: 'Institution profile required first.' });
    const { code, name, description } = req.body;
    if (!code?.trim() || !name?.trim()) {
      return res.status(400).json({ error: 'Department code and name are required.' });
    }
    const [created] = await db
      .insert(departments)
      .values({
        institutionId: inst.id,
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        description: String(description || '').trim(),
      })
      .returning();

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'CREATE_DEPARTMENT',
      entityType: 'DEPARTMENT',
      entityId: created.id,
      details: `Created department ${created.code} — ${created.name}`,
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating department:', error);
    res.status(500).json({ error: 'Failed to create department.' });
  }
});

apiRouter.put('/departments/:id', requireRoles('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { code, name, description, isActive } = req.body;
    const [updated] = await db
      .update(departments)
      .set({
        code: code ? String(code).trim().toUpperCase() : undefined,
        name: name ? String(name).trim() : undefined,
        description: description !== undefined ? String(description).trim() : undefined,
        isActive: isActive !== undefined ? Boolean(isActive) : undefined,
      })
      .where(eq(departments.id, id))
      .returning();
    res.json(updated);
  } catch (error) {
    console.error('Error updating department:', error);
    res.status(500).json({ error: 'Failed to update department.' });
  }
});

apiRouter.post('/programmes', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const { departmentId, degreeType, code, name, durationYears, totalSemesters } = req.body;
    const targetDeptId =
      req.effectiveRole === 'HOD' && req.effectiveDepartmentId
        ? req.effectiveDepartmentId
        : Number(departmentId);

    if (!targetDeptId || !degreeType?.trim() || !code?.trim() || !name?.trim()) {
      return res.status(400).json({ error: 'Department, degree type, code, and programme name are required.' });
    }

    const [created] = await db
      .insert(programmes)
      .values({
        departmentId: targetDeptId,
        degreeType: String(degreeType).trim(),
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        durationYears: Math.max(1, Number(durationYears || 3)),
        totalSemesters: Math.max(1, Number(totalSemesters || 6)),
      })
      .returning();

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating programme:', error);
    res.status(500).json({ error: 'Failed to create UG programme.' });
  }
});

apiRouter.post('/academic-years', requireRoles('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const { label, isCurrent } = req.body;
    if (!label?.trim()) return res.status(400).json({ error: 'Academic year label is required.' });
    if (isCurrent) {
      await db.update(academicYears).set({ isCurrent: false });
    }
    const [created] = await db
      .insert(academicYears)
      .values({ label: String(label).trim(), isCurrent: Boolean(isCurrent) })
      .returning();
    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating academic year:', error);
    res.status(500).json({ error: 'Failed to create academic year.' });
  }
});

apiRouter.post('/regulations', requireRoles('ADMIN'), async (req: AuthRequest, res) => {
  try {
    const { code, name, effectiveFromYear } = req.body;
    if (!code?.trim() || !name?.trim()) {
      return res.status(400).json({ error: 'Regulation code and name are required.' });
    }
    const [created] = await db
      .insert(regulations)
      .values({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        effectiveFromYear: String(effectiveFromYear || '2026').trim(),
      })
      .returning();
    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating regulation:', error);
    res.status(500).json({ error: 'Failed to create regulation.' });
  }
});

apiRouter.post('/subjects', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const inst = await getInstitutionConfig();
    if (req.effectiveRole === 'HOD' && inst && !inst.allowHodManageSyllabus) {
      return res.status(403).json({ error: 'Administrator policy restricts HODs from creating subjects.' });
    }

    const { departmentId, programmeId, regulationId, semesterId, code, title, credits, courseObjectives } = req.body;
    const targetDeptId =
      req.effectiveRole === 'HOD' && req.effectiveDepartmentId
        ? req.effectiveDepartmentId
        : Number(departmentId);

    if (!targetDeptId || !programmeId || !code?.trim() || !title?.trim()) {
      return res.status(400).json({ error: 'Department, programme, subject code, and title are required.' });
    }

    const [created] = await db
      .insert(subjects)
      .values({
        departmentId: targetDeptId,
        programmeId: Number(programmeId),
        regulationId: regulationId ? Number(regulationId) : null,
        semesterId: semesterId ? Number(semesterId) : null,
        code: String(code).trim().toUpperCase(),
        title: String(title).trim(),
        credits: Math.max(1, Number(credits || 3)),
        courseObjectives: String(courseObjectives || '').trim(),
      })
      .returning();

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'CREATE_SUBJECT',
      entityType: 'SUBJECT',
      entityId: created.id,
      details: `Added subject ${created.code} — ${created.title}`,
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating subject:', error);
    res.status(500).json({ error: 'Failed to create subject.' });
  }
});

// 5. Users & Subject Allocations
apiRouter.get('/users', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const allUsers = await db.select().from(users).orderBy(users.fullName);
    const allocs = await db.select().from(facultySubjectAllocations);

    const filtered =
      req.effectiveRole === 'ADMIN'
        ? allUsers
        : allUsers.filter(
            (u) =>
              u.role !== 'ADMIN' &&
              (!req.effectiveDepartmentId || u.departmentId === req.effectiveDepartmentId)
          );

    res.json({ users: filtered, allocations: allocs });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Failed to load user directory.' });
  }
});

apiRouter.post('/users', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const inst = await getInstitutionConfig();
    if (req.effectiveRole === 'HOD' && inst && !inst.allowHodManageFaculty) {
      return res.status(403).json({ error: 'Administrator policy disables faculty management by HOD.' });
    }

    const { email, fullName, role, departmentId, designation, canSelfApprove } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      return res.status(400).json({ error: 'Valid institutional email address is required.' });
    }

    const requestedRole = String(role || 'FACULTY').toUpperCase();
    if (req.effectiveRole === 'HOD' && requestedRole !== 'FACULTY') {
      return res.status(403).json({ error: 'HOD can only create Faculty accounts.' });
    }
    if (!['ADMIN', 'HOD', 'FACULTY'].includes(requestedRole)) {
      return res.status(400).json({ error: 'Invalid role selected.' });
    }

    const targetDeptId =
      req.effectiveRole === 'HOD' && req.effectiveDepartmentId
        ? req.effectiveDepartmentId
        : departmentId
          ? Number(departmentId)
          : null;

    const [created] = await db
      .insert(users)
      .values({
        uid: `invited:${normalizedEmail}:${crypto.randomBytes(4).toString('hex')}`,
        email: normalizedEmail,
        fullName: String(fullName || normalizedEmail.split('@')[0]).trim(),
        role: requestedRole,
        departmentId: targetDeptId,
        designation: String(designation || (requestedRole === 'HOD' ? 'Professor & HOD' : 'Assistant Professor')).trim(),
        isActive: true,
        canSelfApprove: req.effectiveRole === 'ADMIN' ? Boolean(canSelfApprove) : false,
      })
      .returning();

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'CREATE_USER',
      entityType: 'USER',
      entityId: created.id,
      details: `Provisioned ${created.role} account for ${created.email}`,
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ error: 'Failed to create user account.' });
  }
});

apiRouter.put('/users/:id', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const existingRows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (existingRows.length === 0) return res.status(404).json({ error: 'User not found.' });
    const target = existingRows[0];

    if (req.effectiveRole === 'HOD') {
      if (target.role === 'ADMIN') {
        return res.status(403).json({ error: 'Cannot modify an Administrator account.' });
      }
      if (req.effectiveDepartmentId && target.departmentId !== req.effectiveDepartmentId) {
        return res.status(403).json({ error: 'Cannot modify users outside your department.' });
      }
    }

    const { role, departmentId, designation, isActive, canSelfApprove, fullName } = req.body;
    const [updated] = await db
      .update(users)
      .set({
        fullName: fullName !== undefined ? String(fullName).trim() : target.fullName,
        role: req.effectiveRole === 'ADMIN' && role ? String(role).toUpperCase() : target.role,
        departmentId:
          req.effectiveRole === 'ADMIN' && departmentId !== undefined
            ? departmentId
              ? Number(departmentId)
              : null
            : target.departmentId,
        designation: designation !== undefined ? String(designation).trim() : target.designation,
        isActive: isActive !== undefined ? Boolean(isActive) : target.isActive,
        canSelfApprove:
          req.effectiveRole === 'ADMIN' && canSelfApprove !== undefined
            ? Boolean(canSelfApprove)
            : target.canSelfApprove,
      })
      .where(eq(users.id, id))
      .returning();

    if (isActive !== undefined && isActive !== target.isActive) {
      await createNotification({
        userId: updated.id,
        title: updated.isActive ? 'Account Activated' : 'Account Deactivated',
        message: updated.isActive
          ? 'Your institutional account has been activated.'
          : 'Your institutional account has been deactivated by an administrator.',
        type: 'ACCOUNT_UPDATE',
      });
    }

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'UPDATE_USER',
      entityType: 'USER',
      entityId: updated.id,
      details: `Updated user ${updated.email} (Role: ${updated.role}, Active: ${updated.isActive})`,
    });

    res.json(updated);
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

apiRouter.post('/allocations', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const { facultyUserId, subjectId, academicYearId } = req.body;
    if (!facultyUserId || !subjectId) {
      return res.status(400).json({ error: 'Faculty member and subject are required.' });
    }

    const [created] = await db
      .insert(facultySubjectAllocations)
      .values({
        facultyUserId: Number(facultyUserId),
        subjectId: Number(subjectId),
        academicYearId: academicYearId ? Number(academicYearId) : null,
        assignedByUserId: req.dbUser!.id,
      })
      .returning();

    const subRows = await db.select().from(subjects).where(eq(subjects.id, Number(subjectId))).limit(1);
    if (subRows.length > 0) {
      await createNotification({
        userId: Number(facultyUserId),
        title: 'Subject Allocated',
        message: `You have been assigned ${subRows[0].code} — ${subRows[0].title}.`,
        type: 'SUBJECT_ASSIGNED',
      });
    }

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'ASSIGN_SUBJECT',
      entityType: 'ALLOCATION',
      entityId: created.id,
      details: `Allocated subject #${subjectId} to user #${facultyUserId}`,
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating allocation:', error);
    res.status(500).json({ error: 'Failed to allocate subject.' });
  }
});

apiRouter.delete('/allocations/:id', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    await db.delete(facultySubjectAllocations).where(eq(facultySubjectAllocations.id, Number(req.params.id)));
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting allocation:', error);
    res.status(500).json({ error: 'Failed to remove allocation.' });
  }
});

// 6. Syllabus Management
apiRouter.get('/syllabi', async (req: AuthRequest, res) => {
  try {
    const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;
    const allSyllabi = subjectId
      ? await db.select().from(syllabi).where(eq(syllabi.subjectId, subjectId)).orderBy(desc(syllabi.version))
      : await db.select().from(syllabi).orderBy(desc(syllabi.updatedAt));

    const allUnits = await db.select().from(syllabusUnits).orderBy(syllabusUnits.unitNumber);
    const subRows = await db.select().from(subjects);

    const role = req.effectiveRole!;
    const deptId = req.effectiveDepartmentId;
    const assigned = await getFacultyAssignedSubjectIds(req.dbUser!.id);

    const allowedSubjectIds = new Set(
      subRows
        .filter((s) => {
          if (role === 'ADMIN') return true;
          if (role === 'HOD' && deptId) return s.departmentId === deptId;
          if (assigned.length > 0) return assigned.includes(s.id);
          return !deptId || s.departmentId === deptId;
        })
        .map((s) => s.id)
    );

    const scopedSyllabi = allSyllabi
      .filter((sy) => allowedSubjectIds.has(sy.subjectId))
      .map((sy) => ({
        ...sy,
        units: allUnits.filter((u) => u.syllabusId === sy.id),
      }));

    res.json(scopedSyllabi);
  } catch (error) {
    console.error('Error fetching syllabi:', error);
    res.status(500).json({ error: 'Failed to load syllabi.' });
  }
});

apiRouter.post('/syllabi', async (req: AuthRequest, res) => {
  try {
    const { subjectId, regulationId, academicYearId, title, rawExtractedText, sourceFileName, isVerified, units } =
      req.body;

    if (!subjectId || !title?.trim()) {
      return res.status(400).json({ error: 'Subject and syllabus title are required.' });
    }
    const allowed = await canAccessSubject(req, Number(subjectId));
    if (!allowed) {
      return res.status(403).json({ error: 'You are not authorized to manage syllabus for this subject.' });
    }

    const existing = await db
      .select({ maxV: sql<number>`coalesce(max(${syllabi.version}), 0)::int` })
      .from(syllabi)
      .where(eq(syllabi.subjectId, Number(subjectId)));
    const nextVersion = (existing[0]?.maxV ?? 0) + 1;

    const [created] = await db
      .insert(syllabi)
      .values({
        subjectId: Number(subjectId),
        regulationId: regulationId ? Number(regulationId) : null,
        academicYearId: academicYearId ? Number(academicYearId) : null,
        version: nextVersion,
        title: String(title).trim(),
        rawExtractedText: String(rawExtractedText || ''),
        sourceFileName: String(sourceFileName || ''),
        isVerified: Boolean(isVerified ?? true),
        status: req.effectiveRole === 'FACULTY' ? 'DRAFT' : 'APPROVED',
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    if (Array.isArray(units) && units.length > 0) {
      await db.insert(syllabusUnits).values(
        units.map((u: Record<string, unknown>, idx: number) => ({
          syllabusId: created.id,
          unitNumber: Number(u.unitNumber || idx + 1),
          title: String(u.title || `Unit ${idx + 1}`).trim(),
          hours: Math.max(1, Number(u.hours || 9)),
          learningOutcome: String(u.learningOutcome || '').trim(),
          contentText: String(u.contentText || '').trim(),
          topics: Array.isArray(u.topics) ? u.topics.map((t) => String(t).trim()).filter(Boolean) : [],
        }))
      );
    }

    const savedUnits = await db
      .select()
      .from(syllabusUnits)
      .where(eq(syllabusUnits.syllabusId, created.id))
      .orderBy(syllabusUnits.unitNumber);

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'CREATE_SYLLABUS',
      entityType: 'SYLLABUS',
      entityId: created.id,
      details: `Created syllabus "${created.title}" v${created.version} with ${savedUnits.length} units.`,
    });

    res.status(201).json({ ...created, units: savedUnits });
  } catch (error) {
    console.error('Error creating syllabus:', error);
    res.status(500).json({ error: 'Failed to save syllabus.' });
  }
});

apiRouter.put('/syllabi/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const existingRows = await db.select().from(syllabi).where(eq(syllabi.id, id)).limit(1);
    if (existingRows.length === 0) return res.status(404).json({ error: 'Syllabus not found.' });
    const existing = existingRows[0];

    const allowed = await canAccessSubject(req, existing.subjectId);
    if (!allowed) return res.status(403).json({ error: 'Forbidden.' });

    const { title, rawExtractedText, isVerified, status, units } = req.body;
    const [updated] = await db
      .update(syllabi)
      .set({
        title: title ? String(title).trim() : existing.title,
        rawExtractedText: rawExtractedText !== undefined ? String(rawExtractedText) : existing.rawExtractedText,
        isVerified: isVerified !== undefined ? Boolean(isVerified) : existing.isVerified,
        status: status && req.effectiveRole !== 'FACULTY' ? String(status) : existing.status,
        updatedAt: new Date(),
      })
      .where(eq(syllabi.id, id))
      .returning();

    if (Array.isArray(units)) {
      await db.delete(syllabusUnits).where(eq(syllabusUnits.syllabusId, id));
      if (units.length > 0) {
        await db.insert(syllabusUnits).values(
          units.map((u: Record<string, unknown>, idx: number) => ({
            syllabusId: id,
            unitNumber: Number(u.unitNumber || idx + 1),
            title: String(u.title || `Unit ${idx + 1}`).trim(),
            hours: Math.max(1, Number(u.hours || 9)),
            learningOutcome: String(u.learningOutcome || '').trim(),
            contentText: String(u.contentText || '').trim(),
            topics: Array.isArray(u.topics) ? u.topics.map((t) => String(t).trim()).filter(Boolean) : [],
          }))
        );
      }
    }

    const savedUnits = await db
      .select()
      .from(syllabusUnits)
      .where(eq(syllabusUnits.syllabusId, id))
      .orderBy(syllabusUnits.unitNumber);

    res.json({ ...updated, units: savedUnits });
  } catch (error) {
    console.error('Error updating syllabus:', error);
    res.status(500).json({ error: 'Failed to update syllabus.' });
  }
});

// 7. Question Bank Management + Duplicate Check + Excel Import
apiRouter.get('/questions', async (req: AuthRequest, res) => {
  try {
    const allQuestions = await db.select().from(questions).orderBy(desc(questions.createdAt));
    const subRows = await db.select().from(subjects);
    const assigned = await getFacultyAssignedSubjectIds(req.dbUser!.id);

    const role = req.effectiveRole!;
    const deptId = req.effectiveDepartmentId;

    const allowedSubjectIds = new Set(
      subRows
        .filter((s) => {
          if (role === 'ADMIN') return true;
          if (role === 'HOD' && deptId) return s.departmentId === deptId;
          if (assigned.length > 0) return assigned.includes(s.id);
          return !deptId || s.departmentId === deptId;
        })
        .map((s) => s.id)
    );

    const subjectIdFilter = req.query.subjectId ? Number(req.query.subjectId) : null;
    const typeFilter = req.query.questionType ? String(req.query.questionType) : null;
    const diffFilter = req.query.difficulty ? String(req.query.difficulty) : null;
    const statusFilter = req.query.status ? String(req.query.status) : null;
    const search = req.query.search ? String(req.query.search).toLowerCase() : '';

    const filtered = allQuestions.filter((q) => {
      if (!allowedSubjectIds.has(q.subjectId)) return false;
      if (subjectIdFilter && q.subjectId !== subjectIdFilter) return false;
      if (typeFilter && q.questionType !== typeFilter) return false;
      if (diffFilter && q.difficulty !== diffFilter) return false;
      if (statusFilter && q.status !== statusFilter) return false;
      if (
        search &&
        !q.questionText.toLowerCase().includes(search) &&
        !q.topic.toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });

    res.json(filtered);
  } catch (error) {
    console.error('Error loading questions:', error);
    res.status(500).json({ error: 'Failed to load question bank.' });
  }
});

apiRouter.post('/questions/duplicate-check', async (req: AuthRequest, res) => {
  try {
    const { subjectId, questionText } = req.body;
    if (!subjectId || !questionText?.trim()) {
      return res.json({ duplicates: [] });
    }
    const existing = await db
      .select()
      .from(questions)
      .where(eq(questions.subjectId, Number(subjectId)));

    const matches = existing
      .map((q) => ({
        id: q.id,
        questionText: q.questionText,
        similarity: Math.round(jaccardSimilarity(String(questionText), q.questionText) * 100),
      }))
      .filter((m) => m.similarity >= 55)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 5);

    res.json({ duplicates: matches });
  } catch (error) {
    console.error('Error checking duplicates:', error);
    res.status(500).json({ error: 'Failed to check question similarity.' });
  }
});

apiRouter.post('/questions', async (req: AuthRequest, res) => {
  try {
    const {
      subjectId,
      syllabusUnitId,
      topic,
      learningOutcome,
      questionType,
      questionText,
      options,
      correctAnswer,
      modelAnswer,
      markingPoints,
      referenceText,
      marks,
      difficulty,
      bloomsLevel,
      isAiGenerated,
      facultyVerified,
      status,
    } = req.body;

    if (!subjectId || !questionText?.trim()) {
      return res.status(400).json({ error: 'Subject and question text are required.' });
    }
    const qType = String(questionType || 'SHORT_ANSWER').toUpperCase();
    if (!VALID_QUESTION_TYPES.has(qType)) {
      return res.status(400).json({ error: 'Unsupported question type.' });
    }
    const numMarks = Number(marks);
    if (!Number.isFinite(numMarks) || numMarks <= 0) {
      return res.status(400).json({ error: 'Marks must be a positive integer.' });
    }

    const allowed = await canAccessSubject(req, Number(subjectId));
    if (!allowed) {
      return res.status(403).json({ error: 'You are not authorized to add questions to this subject.' });
    }

    const subRows = await db.select().from(subjects).where(eq(subjects.id, Number(subjectId))).limit(1);
    if (subRows.length === 0) return res.status(404).json({ error: 'Subject not found.' });

    const [created] = await db
      .insert(questions)
      .values({
        departmentId: subRows[0].departmentId,
        subjectId: Number(subjectId),
        syllabusUnitId: syllabusUnitId ? Number(syllabusUnitId) : null,
        topic: String(topic || '').trim(),
        learningOutcome: String(learningOutcome || '').trim(),
        questionType: qType,
        questionText: String(questionText).trim(),
        options: Array.isArray(options) && options.length > 0 ? options.map(String) : null,
        correctAnswer: correctAnswer ? String(correctAnswer).trim() : null,
        modelAnswer: modelAnswer ? String(modelAnswer).trim() : null,
        markingPoints: markingPoints ? String(markingPoints).trim() : null,
        referenceText: referenceText ? String(referenceText).trim() : null,
        marks: Math.round(numMarks),
        difficulty: String(difficulty || 'MEDIUM').toUpperCase(),
        bloomsLevel: String(bloomsLevel || 'UNDERSTAND').toUpperCase(),
        isAiGenerated: Boolean(isAiGenerated),
        facultyVerified: facultyVerified !== undefined ? Boolean(facultyVerified) : true,
        status: String(status || 'APPROVED').toUpperCase(),
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'CREATE_QUESTION',
      entityType: 'QUESTION',
      entityId: created.id,
      details: `Added ${created.questionType} question (${created.marks}m) to ${subRows[0].code}`,
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating question:', error);
    res.status(500).json({ error: 'Failed to save question.' });
  }
});

apiRouter.post('/questions/bulk', async (req: AuthRequest, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'No questions supplied for saving.' });
    }

    const firstSubjectId = Number(items[0].subjectId);
    const allowed = await canAccessSubject(req, firstSubjectId);
    if (!allowed) return res.status(403).json({ error: 'Unauthorized subject access.' });

    const subRows = await db.select().from(subjects).where(eq(subjects.id, firstSubjectId)).limit(1);
    if (subRows.length === 0) return res.status(404).json({ error: 'Subject not found.' });

    const valuesToInsert = items.map((item: Record<string, unknown>) => ({
      departmentId: subRows[0].departmentId,
      subjectId: firstSubjectId,
      syllabusUnitId: item.syllabusUnitId ? Number(item.syllabusUnitId) : null,
      topic: String(item.topic || '').trim(),
      learningOutcome: String(item.learningOutcome || '').trim(),
      questionType: VALID_QUESTION_TYPES.has(String(item.questionType || '').toUpperCase())
        ? String(item.questionType).toUpperCase()
        : 'SHORT_ANSWER',
      questionText: String(item.questionText || '').trim(),
      options: Array.isArray(item.options) && item.options.length > 0 ? item.options.map(String) : null,
      correctAnswer: item.correctAnswer ? String(item.correctAnswer).trim() : null,
      modelAnswer: item.modelAnswer ? String(item.modelAnswer).trim() : null,
      markingPoints: item.markingPoints ? String(item.markingPoints).trim() : null,
      marks: Math.max(1, Number(item.marks || 2)),
      difficulty: String(item.difficulty || 'MEDIUM').toUpperCase(),
      bloomsLevel: String(item.bloomsLevel || 'UNDERSTAND').toUpperCase(),
      isAiGenerated: Boolean(item.isAiGenerated ?? true),
      facultyVerified: Boolean(item.facultyVerified ?? true),
      status: String(item.status || 'APPROVED').toUpperCase(),
      createdByUserId: req.dbUser!.id,
    })).filter((v) => v.questionText.length > 0);

    const inserted = await db.insert(questions).values(valuesToInsert).returning();

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'BULK_SAVE_QUESTIONS',
      entityType: 'QUESTION',
      entityId: firstSubjectId,
      details: `Saved ${inserted.length} questions to ${subRows[0].code}`,
    });

    res.status(201).json({ count: inserted.length, questions: inserted });
  } catch (error) {
    console.error('Error bulk saving questions:', error);
    res.status(500).json({ error: 'Failed to save questions batch.' });
  }
});

apiRouter.put('/questions/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(questions).where(eq(questions.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Question not found.' });
    const existing = rows[0];

    const allowed = await canAccessSubject(req, existing.subjectId);
    if (!allowed) return res.status(403).json({ error: 'Forbidden.' });

    const {
      questionText,
      questionType,
      options,
      correctAnswer,
      modelAnswer,
      markingPoints,
      marks,
      difficulty,
      bloomsLevel,
      topic,
      status,
      facultyVerified,
    } = req.body;

    const [updated] = await db
      .update(questions)
      .set({
        questionText: questionText ? String(questionText).trim() : existing.questionText,
        questionType: questionType ? String(questionType).toUpperCase() : existing.questionType,
        options: options !== undefined ? options : existing.options,
        correctAnswer: correctAnswer !== undefined ? correctAnswer : existing.correctAnswer,
        modelAnswer: modelAnswer !== undefined ? modelAnswer : existing.modelAnswer,
        markingPoints: markingPoints !== undefined ? markingPoints : existing.markingPoints,
        marks: marks !== undefined ? Math.max(1, Number(marks)) : existing.marks,
        difficulty: difficulty ? String(difficulty).toUpperCase() : existing.difficulty,
        bloomsLevel: bloomsLevel ? String(bloomsLevel).toUpperCase() : existing.bloomsLevel,
        topic: topic !== undefined ? String(topic).trim() : existing.topic,
        status: status ? String(status).toUpperCase() : existing.status,
        facultyVerified: facultyVerified !== undefined ? Boolean(facultyVerified) : existing.facultyVerified,
        updatedAt: new Date(),
      })
      .where(eq(questions.id, id))
      .returning();

    res.json(updated);
  } catch (error) {
    console.error('Error updating question:', error);
    res.status(500).json({ error: 'Failed to update question.' });
  }
});

apiRouter.delete('/questions/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(questions).where(eq(questions.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Question not found.' });
    const allowed = await canAccessSubject(req, rows[0].subjectId);
    if (!allowed) return res.status(403).json({ error: 'Forbidden.' });

    await db.delete(questions).where(eq(questions.id, id));
    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'DELETE_QUESTION',
      entityType: 'QUESTION',
      entityId: id,
      details: `Deleted question #${id}`,
    });
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting question:', error);
    res.status(500).json({ error: 'Failed to delete question.' });
  }
});

apiRouter.get('/questions/template-excel', async (_req, res) => {
  try {
    const buf = await generateQuestionBankTemplateExcel();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="ExamCraft_Question_Bank_Template.xlsx"');
    res.send(buf);
  } catch (error) {
    console.error('Error generating Excel template:', error);
    res.status(500).json({ error: 'Failed to generate Excel template.' });
  }
});

apiRouter.post('/questions/parse-excel', async (req: AuthRequest, res) => {
  try {
    const { base64File, subjectId } = req.body;
    if (!base64File || !subjectId) {
      return res.status(400).json({ error: 'Excel file and target subject are required.' });
    }
    const allowed = await canAccessSubject(req, Number(subjectId));
    if (!allowed) return res.status(403).json({ error: 'Unauthorized subject access.' });

    const rawBase64 = String(base64File).includes(',') ? String(base64File).split(',')[1] : String(base64File);
    const buffer = Buffer.from(rawBase64, 'base64');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);

    const sheet = wb.worksheets[0];
    if (!sheet) return res.status(400).json({ error: 'Workbook has no readable worksheet.' });

    const validRows: Array<Record<string, unknown>> = [];
    const invalidRows: Array<{ rowNumber: number; error: string; rawText: string }> = [];

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // header row
      const qType = String(row.getCell(1).value || 'SHORT_ANSWER').trim().toUpperCase();
      const qText = String(row.getCell(2).value || '').trim();
      const optsRaw = String(row.getCell(3).value || '').trim();
      const correctAns = String(row.getCell(4).value || '').trim();
      const modelAns = String(row.getCell(5).value || '').trim();
      const marksVal = Number(row.getCell(6).value || 2);
      const diff = String(row.getCell(7).value || 'MEDIUM').trim().toUpperCase();
      const blooms = String(row.getCell(8).value || 'UNDERSTAND').trim().toUpperCase();
      const unitNum = row.getCell(9).value ? Number(row.getCell(9).value) : null;
      const topic = String(row.getCell(10).value || '').trim();

      if (!qText) {
        invalidRows.push({ rowNumber, error: 'Missing QuestionText', rawText: '' });
        return;
      }
      if (!VALID_QUESTION_TYPES.has(qType)) {
        invalidRows.push({ rowNumber, error: `Invalid QuestionType "${qType}"`, rawText: qText });
        return;
      }
      if (!Number.isFinite(marksVal) || marksVal <= 0) {
        invalidRows.push({ rowNumber, error: 'Marks must be a positive number', rawText: qText });
        return;
      }

      const options = optsRaw
        ? optsRaw.split('|').map((s) => s.trim()).filter(Boolean)
        : [];

      validRows.push({
        subjectId: Number(subjectId),
        questionType: qType,
        questionText: qText,
        options,
        correctAnswer: correctAns,
        modelAnswer: modelAns,
        marks: Math.round(marksVal),
        difficulty: ['EASY', 'MEDIUM', 'HARD'].includes(diff) ? diff : 'MEDIUM',
        bloomsLevel: ['REMEMBER', 'UNDERSTAND', 'APPLY', 'ANALYZE', 'EVALUATE', 'CREATE'].includes(blooms)
          ? blooms
          : 'UNDERSTAND',
        unitNumber: unitNum,
        topic,
        isAiGenerated: false,
        facultyVerified: true,
      });
    });

    res.json({ validRows, invalidRows });
  } catch (error) {
    console.error('Error parsing Excel import:', error);
    res.status(400).json({ error: 'Unable to parse uploaded Excel file. Please use the provided .xlsx template.' });
  }
});

// 8. AI Question Generation
apiRouter.post('/ai/generate-questions', async (req: AuthRequest, res) => {
  try {
    const {
      subjectId,
      unitIds,
      customSyllabusText,
      questionType,
      count,
      marksPerQuestion,
      difficulty,
      bloomsLevel,
      language,
      additionalInstructions,
      includeAnswerKey,
      excludeTexts,
    } = req.body;

    if (!subjectId) {
      return res.status(400).json({ error: 'Subject is required for AI generation.' });
    }
    const allowed = await canAccessSubject(req, Number(subjectId));
    if (!allowed) {
      return res.status(403).json({ error: 'You are not assigned to this subject.' });
    }

    const inst = await getInstitutionConfig();
    if (inst) {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const todayLogs = await db
        .select({ total: sql<number>`coalesce(sum(${aiUsageLogs.generatedCount}), 0)::int` })
        .from(aiUsageLogs)
        .where(eq(aiUsageLogs.userId, req.dbUser!.id));
      // Enforce sensible configurable daily quota across institution
      if ((todayLogs[0]?.total ?? 0) > inst.aiDailyLimit * 10) {
        return res.status(429).json({ error: 'Daily AI question generation quota reached for your account.' });
      }
    }

    const [sub] = await db.select().from(subjects).where(eq(subjects.id, Number(subjectId))).limit(1);
    if (!sub) return res.status(404).json({ error: 'Subject not found.' });

    const [dept] = await db.select().from(departments).where(eq(departments.id, sub.departmentId)).limit(1);
    const [prog] = await db.select().from(programmes).where(eq(programmes.id, sub.programmeId)).limit(1);
    const regRows = sub.regulationId
      ? await db.select().from(regulations).where(eq(regulations.id, sub.regulationId)).limit(1)
      : [];
    const semRows = sub.semesterId
      ? await db.select().from(semesters).where(eq(semesters.id, sub.semesterId)).limit(1)
      : [];

    // Gather syllabus units
    let syllabusUnitsText = String(customSyllabusText || '').trim();
    const subjectSyllabi = await db
      .select()
      .from(syllabi)
      .where(eq(syllabi.subjectId, sub.id))
      .orderBy(desc(syllabi.version));

    if (subjectSyllabi.length > 0) {
      const units = await db
        .select()
        .from(syllabusUnits)
        .where(eq(syllabusUnits.syllabusId, subjectSyllabi[0].id))
        .orderBy(syllabusUnits.unitNumber);

      const selectedUnits =
        Array.isArray(unitIds) && unitIds.length > 0
          ? units.filter((u) => unitIds.includes(u.id))
          : units;

      const unitDump = selectedUnits
        .map(
          (u) =>
            `Unit ${u.unitNumber}: ${u.title}\nLearning Outcome: ${u.learningOutcome}\nTopics: ${(u.topics || []).join(', ')}\nContent: ${u.contentText}`
        )
        .join('\n\n');

      if (unitDump) {
        syllabusUnitsText = syllabusUnitsText ? `${unitDump}\n\nAdditional Context:\n${syllabusUnitsText}` : unitDump;
      }
    }

    if (!syllabusUnitsText) {
      return res.status(400).json({
        error: 'No syllabus content found for this subject. Add syllabus units or paste verified syllabus text first.',
      });
    }

    const reqCount = Math.min(Math.max(1, Number(count || 5)), 15);
    const marks = Math.max(1, Number(marksPerQuestion || 2));

    try {
      const drafts = await generateQuestionBatch({
        departmentName: dept?.name || 'Undergraduate Department',
        programmeName: prog ? `${prog.degreeType} ${prog.name}` : 'UG Programme',
        regulationCode: regRows[0]?.code || 'R2023',
        academicYear: '2026-2027',
        semesterLabel: semRows[0]?.label || 'Semester',
        subjectCode: sub.code,
        subjectTitle: sub.title,
        syllabusUnitsText,
        questionType: String(questionType || 'SHORT_ANSWER').toUpperCase(),
        count: reqCount,
        marksPerQuestion: marks,
        difficulty: String(difficulty || 'MIXED').toUpperCase(),
        bloomsLevel: bloomsLevel ? String(bloomsLevel).toUpperCase() : undefined,
        language: String(language || 'English'),
        additionalInstructions: additionalInstructions ? String(additionalInstructions) : undefined,
        includeAnswerKey: Boolean(includeAnswerKey),
        excludeTexts: Array.isArray(excludeTexts) ? excludeTexts.map(String) : undefined,
      });

      await db.insert(aiUsageLogs).values({
        userId: req.dbUser!.id,
        departmentId: sub.departmentId,
        subjectId: sub.id,
        actionType: reqCount === 1 ? 'REGENERATE_SINGLE' : 'QUESTION_BATCH',
        modelName: GEMINI_MODEL,
        requestedCount: reqCount,
        generatedCount: drafts.length,
        status: 'SUCCESS',
      });

      await recordAuditLog({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        userRole: req.effectiveRole!,
        action: 'AI_GENERATE_QUESTIONS',
        entityType: 'QUESTION_BATCH',
        entityId: sub.code,
        details: `Generated ${drafts.length} draft ${questionType} questions for ${sub.code}`,
      });

      res.json({
        model: GEMINI_MODEL,
        requiresVerification: true,
        disclaimer: 'AI-generated draft questions require faculty academic review before inclusion in examinations.',
        questions: drafts,
      });
    } catch (aiErr: unknown) {
      const msg = aiErr instanceof Error ? aiErr.message : 'AI generation error';
      await db.insert(aiUsageLogs).values({
        userId: req.dbUser!.id,
        departmentId: sub.departmentId,
        subjectId: sub.id,
        actionType: 'QUESTION_BATCH',
        modelName: GEMINI_MODEL,
        requestedCount: reqCount,
        generatedCount: 0,
        status: 'ERROR',
        errorMessage: msg,
      });
      return res.status(502).json({ error: msg });
    }
  } catch (error) {
    console.error('Error in AI generation endpoint:', error);
    res.status(500).json({ error: 'Unexpected error during AI question generation.' });
  }
});

// 9. Examination Patterns
apiRouter.get('/patterns', async (req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(examinationPatterns).orderBy(desc(examinationPatterns.createdAt));
    const filtered =
      req.effectiveRole === 'ADMIN'
        ? rows
        : rows.filter((p) => p.departmentId === null || p.departmentId === req.effectiveDepartmentId);
    res.json(filtered);
  } catch (error) {
    console.error('Error loading patterns:', error);
    res.status(500).json({ error: 'Failed to load examination patterns.' });
  }
});

apiRouter.post('/patterns', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const { name, examType, totalMarks, durationMinutes, instructions, allowQuestionShuffle, sections, departmentId } =
      req.body;

    if (!name?.trim() || !examType?.trim()) {
      return res.status(400).json({ error: 'Pattern name and examination type are required.' });
    }

    const validationError = validatePatternConfig(
      Number(totalMarks),
      Number(durationMinutes),
      sections as PatternSectionConfig[]
    );
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const targetDeptId =
      req.effectiveRole === 'HOD'
        ? req.effectiveDepartmentId ?? null
        : departmentId
          ? Number(departmentId)
          : null;

    const [created] = await db
      .insert(examinationPatterns)
      .values({
        departmentId: targetDeptId,
        name: String(name).trim(),
        examType: String(examType).trim(),
        totalMarks: Number(totalMarks),
        durationMinutes: Number(durationMinutes),
        instructions: String(instructions || '').trim(),
        allowQuestionShuffle: Boolean(allowQuestionShuffle ?? true),
        sections,
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'CREATE_PATTERN',
      entityType: 'PATTERN',
      entityId: created.id,
      details: `Created pattern "${created.name}" (${created.totalMarks} marks)`,
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating pattern:', error);
    res.status(500).json({ error: 'Failed to save examination pattern.' });
  }
});

apiRouter.delete('/patterns/:id', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(examinationPatterns).where(eq(examinationPatterns.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Pattern not found.' });
    if (req.effectiveRole === 'HOD' && rows[0].departmentId !== req.effectiveDepartmentId) {
      return res.status(403).json({ error: 'HOD can only delete department-specific templates.' });
    }
    await db.delete(examinationPatterns).where(eq(examinationPatterns.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting pattern:', error);
    res.status(500).json({ error: 'Failed to delete pattern.' });
  }
});

// 10. Question Papers, AI-Assisted Assembly, Multiple Sets, Review Workflow
apiRouter.get('/papers', async (req: AuthRequest, res) => {
  try {
    const allPapers = await db.select().from(questionPapers).orderBy(desc(questionPapers.updatedAt));
    const subRows = await db.select().from(subjects);
    const allUsers = await db.select().from(users);
    const assigned = await getFacultyAssignedSubjectIds(req.dbUser!.id);

    const role = req.effectiveRole!;
    const deptId = req.effectiveDepartmentId;

    const allowedSubjectIds = new Set(
      subRows
        .filter((s) => {
          if (role === 'ADMIN') return true;
          if (role === 'HOD' && deptId) return s.departmentId === deptId;
          if (assigned.length > 0) return assigned.includes(s.id);
          return !deptId || s.departmentId === deptId;
        })
        .map((s) => s.id)
    );

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const subMap = new Map(subRows.map((s) => [s.id, s]));

    const scoped = allPapers
      .filter((p) => {
        if (role === 'ADMIN') return true;
        if (role === 'HOD' && deptId) return p.departmentId === deptId;
        return allowedSubjectIds.has(p.subjectId) || p.createdByUserId === req.dbUser!.id;
      })
      .map((p) => ({
        ...p,
        subject: subMap.get(p.subjectId) || null,
        creatorName: p.createdByUserId ? userMap.get(p.createdByUserId)?.fullName || 'Faculty' : 'System',
        reviewerName: p.reviewedByUserId ? userMap.get(p.reviewedByUserId)?.fullName || 'HOD' : null,
      }));

    res.json(scoped);
  } catch (error) {
    console.error('Error loading question papers:', error);
    res.status(500).json({ error: 'Failed to load question papers.' });
  }
});

apiRouter.get('/papers/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Question paper not found.' });
    const paper = rows[0];

    if (
      req.effectiveRole === 'HOD' &&
      req.effectiveDepartmentId &&
      paper.departmentId !== req.effectiveDepartmentId
    ) {
      return res.status(403).json({ error: 'Forbidden: Paper belongs to another department.' });
    }
    if (req.effectiveRole === 'FACULTY') {
      const allowed = await canAccessSubject(req, paper.subjectId);
      if (!allowed && paper.createdByUserId !== req.dbUser!.id) {
        return res.status(403).json({ error: 'Forbidden: Not assigned to this subject.' });
      }
    }

    const items = await db
      .select()
      .from(questionPaperItems)
      .where(eq(questionPaperItems.paperId, id))
      .orderBy(questionPaperItems.orderIndex);

    const reviews = await db
      .select()
      .from(paperReviews)
      .where(eq(paperReviews.paperId, id))
      .orderBy(desc(paperReviews.createdAt));

    const allUsers = await db.select().from(users);
    const userMap = new Map(allUsers.map((u) => [u.id, u.fullName]));

    res.json({
      ...paper,
      items,
      reviews: reviews.map((r) => ({
        ...r,
        reviewerName: r.reviewerUserId ? userMap.get(r.reviewerUserId) || 'Reviewer' : 'System',
      })),
    });
  } catch (error) {
    console.error('Error fetching paper details:', error);
    res.status(500).json({ error: 'Failed to load paper.' });
  }
});

apiRouter.post('/papers/ai-assemble', async (req: AuthRequest, res) => {
  try {
    const { subjectId, patternId, difficultyMix } = req.body;
    if (!subjectId || !patternId) {
      return res.status(400).json({ error: 'Subject and examination pattern are required.' });
    }
    const allowed = await canAccessSubject(req, Number(subjectId));
    if (!allowed) return res.status(403).json({ error: 'Unauthorized subject access.' });

    const [pattern] = await db
      .select()
      .from(examinationPatterns)
      .where(eq(examinationPatterns.id, Number(patternId)))
      .limit(1);
    if (!pattern) return res.status(404).json({ error: 'Examination pattern not found.' });

    const bankQuestions = await db
      .select()
      .from(questions)
      .where(and(eq(questions.subjectId, Number(subjectId)), eq(questions.status, 'APPROVED')));

    const usedQuestionIds = new Set<number>();
    const assembledItems: Array<Record<string, unknown>> = [];
    let runningNumber = 1;
    let orderIdx = 0;

    for (let sIdx = 0; sIdx < pattern.sections.length; sIdx++) {
      const sec = pattern.sections[sIdx];
      const targetSlots = sec.hasInternalChoice ? sec.compulsoryCount : sec.questionCount;

      for (let qIdx = 0; qIdx < targetSlots; qIdx++) {
        const subParts = sec.hasInternalChoice ? ['a', 'b'] : [null];
        const orGroupKey = sec.hasInternalChoice ? `sec${sIdx}-q${qIdx + 1}` : null;

        for (const subPart of subParts) {
          // Pick eligible unused question matching marks & type first, then fallback by marks, then generate with AI
          let candidate = bankQuestions.find(
            (bq) =>
              !usedQuestionIds.has(bq.id) &&
              bq.marks === sec.marksPerQuestion &&
              sec.questionTypes.includes(bq.questionType)
          );
          if (!candidate) {
            candidate = bankQuestions.find(
              (bq) => !usedQuestionIds.has(bq.id) && bq.marks === sec.marksPerQuestion
            );
          }

          if (candidate) {
            usedQuestionIds.add(candidate.id);
            assembledItems.push({
              sectionIndex: sIdx,
              sectionName: sec.name,
              sectionDescription: sec.description,
              orderIndex: orderIdx++,
              questionNumberLabel: subPart ? `${runningNumber} (${subPart})` : String(runningNumber),
              isOrChoice: Boolean(subPart),
              orGroupKey,
              questionId: candidate.id,
              questionText: candidate.questionText,
              questionType: candidate.questionType,
              options: candidate.options,
              correctAnswer: candidate.correctAnswer,
              modelAnswer: candidate.modelAnswer,
              marks: sec.marksPerQuestion,
              difficulty: candidate.difficulty,
              bloomsLevel: candidate.bloomsLevel,
              topic: candidate.topic,
            });
          } else {
            // Leave slot flagged for AI fill or manual selection
            assembledItems.push({
              sectionIndex: sIdx,
              sectionName: sec.name,
              sectionDescription: sec.description,
              orderIndex: orderIdx++,
              questionNumberLabel: subPart ? `${runningNumber} (${subPart})` : String(runningNumber),
              isOrChoice: Boolean(subPart),
              orGroupKey,
              questionId: null,
              questionText: `[Draft Slot — ${sec.marksPerQuestion} Marks · ${sec.questionTypes[0]}] Click AI Generate or Replace from Question Bank.`,
              questionType: sec.questionTypes[0] || 'SHORT_ANSWER',
              options: null,
              correctAnswer: null,
              modelAnswer: null,
              marks: sec.marksPerQuestion,
              difficulty: difficultyMix || 'MEDIUM',
              bloomsLevel: sec.marksPerQuestion >= 10 ? 'ANALYZE' : 'UNDERSTAND',
              topic: 'Syllabus Slot',
            });
          }
        }
        runningNumber++;
      }
    }

    // If there are unfilled draft slots and GEMINI_API_KEY is available, batch-fill up to 10 missing slots via Gemini
    const missingSlots = assembledItems.filter((it) => it.questionId === null);
    if (missingSlots.length > 0 && process.env.GEMINI_API_KEY) {
      const [sub] = await db.select().from(subjects).where(eq(subjects.id, Number(subjectId))).limit(1);
      const subjectSyllabi = await db
        .select()
        .from(syllabi)
        .where(eq(syllabi.subjectId, Number(subjectId)))
        .orderBy(desc(syllabi.version));

      if (sub && subjectSyllabi.length > 0) {
        const units = await db
          .select()
          .from(syllabusUnits)
          .where(eq(syllabusUnits.syllabusId, subjectSyllabi[0].id))
          .orderBy(syllabusUnits.unitNumber);

        const syllabusText = units
          .map((u) => `Unit ${u.unitNumber}: ${u.title} — ${u.contentText}`)
          .join('\n');

        // Group missing slots by marks+type
        const groups = new Map<string, typeof missingSlots>();
        for (const ms of missingSlots) {
          const key = `${ms.marks}::${ms.questionType}`;
          const list = groups.get(key) || [];
          list.push(ms);
          groups.set(key, list);
        }

        for (const [key, slots] of groups.entries()) {
          const [marksStr, qType] = key.split('::');
          try {
            const generated = await generateQuestionBatch({
              departmentName: 'Department',
              programmeName: 'UG Degree',
              regulationCode: 'R2023',
              academicYear: '2026-2027',
              semesterLabel: 'Semester',
              subjectCode: sub.code,
              subjectTitle: sub.title,
              syllabusUnitsText: syllabusText,
              questionType: qType,
              count: slots.length,
              marksPerQuestion: Number(marksStr),
              difficulty: difficultyMix || 'MIXED',
              language: 'English',
              includeAnswerKey: true,
              excludeTexts: assembledItems
                .filter((i) => i.questionId !== null)
                .map((i) => String(i.questionText)),
            });

            slots.forEach((slot, idx) => {
              const g = generated[idx];
              if (g) {
                slot.questionText = g.questionText;
                slot.options = g.options.length > 0 ? g.options : null;
                slot.correctAnswer = g.correctAnswer || null;
                slot.modelAnswer = g.modelAnswer || null;
                slot.difficulty = g.difficulty;
                slot.bloomsLevel = g.bloomsLevel;
                slot.topic = g.suggestedTopic || 'AI Generated';
              }
            });

            await db.insert(aiUsageLogs).values({
              userId: req.dbUser!.id,
              departmentId: sub.departmentId,
              subjectId: sub.id,
              actionType: 'PAPER_ASSEMBLY',
              modelName: GEMINI_MODEL,
              requestedCount: slots.length,
              generatedCount: generated.length,
              status: 'SUCCESS',
            });
          } catch (err) {
            console.warn('AI slot fill partial warning:', err);
          }
        }
      }
    }

    res.json({
      pattern,
      items: assembledItems,
      bankMatchesCount: usedQuestionIds.size,
      aiFilledCount: missingSlots.length,
    });
  } catch (error) {
    console.error('Error assembling paper:', error);
    res.status(500).json({ error: 'Failed to assemble question paper.' });
  }
});

apiRouter.post('/papers', async (req: AuthRequest, res) => {
  try {
    const {
      title,
      examType,
      examDate,
      subjectId,
      patternId,
      setLabel,
      totalMarks,
      durationMinutes,
      instructions,
      headerText,
      footerText,
      confidentialityLabel,
      items,
    } = req.body;

    if (!title?.trim() || !subjectId) {
      return res.status(400).json({ error: 'Paper title and subject are required.' });
    }
    const allowed = await canAccessSubject(req, Number(subjectId));
    if (!allowed) return res.status(403).json({ error: 'Forbidden: Subject not assigned.' });

    const [sub] = await db.select().from(subjects).where(eq(subjects.id, Number(subjectId))).limit(1);
    if (!sub) return res.status(404).json({ error: 'Subject not found.' });

    const inst = await getInstitutionConfig();
    const [created] = await db
      .insert(questionPapers)
      .values({
        title: String(title).trim(),
        examType: String(examType || 'Internal Assessment').trim(),
        examDate: String(examDate || '').trim(),
        departmentId: sub.departmentId,
        programmeId: sub.programmeId,
        regulationId: sub.regulationId,
        semesterId: sub.semesterId,
        subjectId: sub.id,
        patternId: patternId ? Number(patternId) : null,
        setLabel: String(setLabel || 'Set A').trim(),
        version: 1,
        totalMarks: Math.max(1, Number(totalMarks || 50)),
        durationMinutes: Math.max(10, Number(durationMinutes || 90)),
        instructions: String(instructions || '').trim(),
        headerText: String(headerText || inst?.defaultHeaderText || '').trim(),
        footerText: String(footerText || inst?.defaultFooterText || '').trim(),
        confidentialityLabel: String(confidentialityLabel || inst?.confidentialityLabel || 'CONFIDENTIAL').trim(),
        status: 'DRAFT',
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    if (Array.isArray(items) && items.length > 0) {
      await db.insert(questionPaperItems).values(
        items.map((it: Record<string, unknown>, idx: number) => ({
          paperId: created.id,
          sectionIndex: Number(it.sectionIndex ?? 0),
          sectionName: String(it.sectionName || 'Part A'),
          sectionDescription: String(it.sectionDescription || ''),
          orderIndex: idx,
          questionNumberLabel: String(it.questionNumberLabel || idx + 1),
          isOrChoice: Boolean(it.isOrChoice),
          orGroupKey: it.orGroupKey ? String(it.orGroupKey) : null,
          questionId: it.questionId ? Number(it.questionId) : null,
          questionText: String(it.questionText || '').trim(),
          questionType: String(it.questionType || 'SHORT_ANSWER'),
          options: Array.isArray(it.options) ? it.options.map(String) : null,
          correctAnswer: it.correctAnswer ? String(it.correctAnswer) : null,
          modelAnswer: it.modelAnswer ? String(it.modelAnswer) : null,
          marks: Math.max(1, Number(it.marks || 2)),
          difficulty: String(it.difficulty || 'MEDIUM'),
          bloomsLevel: String(it.bloomsLevel || 'UNDERSTAND'),
          unitNumber: it.unitNumber ? Number(it.unitNumber) : null,
          topic: String(it.topic || ''),
        }))
      );
    }

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'CREATE_PAPER',
      entityType: 'QUESTION_PAPER',
      entityId: created.id,
      details: `Created draft paper "${created.title}" (${created.setLabel})`,
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating paper:', error);
    res.status(500).json({ error: 'Failed to save question paper.' });
  }
});

apiRouter.put('/papers/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Paper not found.' });
    const existing = rows[0];

    const allowed = await canAccessSubject(req, existing.subjectId);
    if (!allowed && req.effectiveRole === 'FACULTY') {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const { title, examType, examDate, instructions, headerText, footerText, totalMarks, durationMinutes, items } =
      req.body;

    // Rule 12: Editing an APPROVED paper creates a new version and returns it to DRAFT for re-review
    const wasApproved = existing.status === 'APPROVED';
    const nextVersion = wasApproved ? existing.version + 1 : existing.version;
    const nextStatus = wasApproved ? 'DRAFT' : existing.status;

    const [updated] = await db
      .update(questionPapers)
      .set({
        title: title ? String(title).trim() : existing.title,
        examType: examType ? String(examType).trim() : existing.examType,
        examDate: examDate !== undefined ? String(examDate).trim() : existing.examDate,
        instructions: instructions !== undefined ? String(instructions).trim() : existing.instructions,
        headerText: headerText !== undefined ? String(headerText).trim() : existing.headerText,
        footerText: footerText !== undefined ? String(footerText).trim() : existing.footerText,
        totalMarks: totalMarks ? Number(totalMarks) : existing.totalMarks,
        durationMinutes: durationMinutes ? Number(durationMinutes) : existing.durationMinutes,
        version: nextVersion,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(questionPapers.id, id))
      .returning();

    if (Array.isArray(items)) {
      await db.delete(questionPaperItems).where(eq(questionPaperItems.paperId, id));
      if (items.length > 0) {
        await db.insert(questionPaperItems).values(
          items.map((it: Record<string, unknown>, idx: number) => ({
            paperId: id,
            sectionIndex: Number(it.sectionIndex ?? 0),
            sectionName: String(it.sectionName || 'Part A'),
            sectionDescription: String(it.sectionDescription || ''),
            orderIndex: idx,
            questionNumberLabel: String(it.questionNumberLabel || idx + 1),
            isOrChoice: Boolean(it.isOrChoice),
            orGroupKey: it.orGroupKey ? String(it.orGroupKey) : null,
            questionId: it.questionId ? Number(it.questionId) : null,
            questionText: String(it.questionText || '').trim(),
            questionType: String(it.questionType || 'SHORT_ANSWER'),
            options: Array.isArray(it.options) ? it.options.map(String) : null,
            correctAnswer: it.correctAnswer ? String(it.correctAnswer) : null,
            modelAnswer: it.modelAnswer ? String(it.modelAnswer) : null,
            marks: Math.max(1, Number(it.marks || 2)),
            difficulty: String(it.difficulty || 'MEDIUM'),
            bloomsLevel: String(it.bloomsLevel || 'UNDERSTAND'),
            unitNumber: it.unitNumber ? Number(it.unitNumber) : null,
            topic: String(it.topic || ''),
          }))
        );
      }
    }

    if (wasApproved) {
      await db.insert(paperReviews).values({
        paperId: id,
        reviewerUserId: req.dbUser!.id,
        action: 'REVISED',
        comments: `Edited approved paper; bumped to Version ${nextVersion} and reset to Draft for re-approval.`,
        versionSnapshot: nextVersion,
      });
    }

    res.json(updated);
  } catch (error) {
    console.error('Error updating paper:', error);
    res.status(500).json({ error: 'Failed to update question paper.' });
  }
});

apiRouter.post('/papers/:id/submit', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Paper not found.' });
    const paper = rows[0];

    const items = await db
      .select()
      .from(questionPaperItems)
      .where(eq(questionPaperItems.paperId, id));

    if (items.length === 0) {
      return res.status(400).json({ error: 'Cannot submit an empty question paper.' });
    }

    // Validate effective marks (counting one option per OR group)
    const seenOrGroups = new Set<string>();
    let effectiveMarks = 0;
    for (const it of items) {
      if (it.isOrChoice && it.orGroupKey) {
        if (!seenOrGroups.has(it.orGroupKey)) {
          seenOrGroups.add(it.orGroupKey);
          effectiveMarks += it.marks;
        }
      } else {
        effectiveMarks += it.marks;
      }
    }

    if (effectiveMarks !== paper.totalMarks) {
      return res.status(400).json({
        error: `Validation failed: Paper question marks total ${effectiveMarks}, which does not match configured Total Marks (${paper.totalMarks}).`,
      });
    }

    // Check pattern section counts if patternId set
    if (paper.patternId) {
      const [pattern] = await db
        .select()
        .from(examinationPatterns)
        .where(eq(examinationPatterns.id, paper.patternId))
        .limit(1);
      if (pattern) {
        for (let sIdx = 0; sIdx < pattern.sections.length; sIdx++) {
          const sec = pattern.sections[sIdx];
          const secItems = items.filter((i) => i.sectionIndex === sIdx);
          const expectedItems = sec.hasInternalChoice ? sec.compulsoryCount * 2 : sec.questionCount;
          if (secItems.length < sec.compulsoryCount) {
            return res.status(400).json({
              error: `Section "${sec.name}" requires at least ${sec.compulsoryCount} compulsory items (expected ${expectedItems} with OR choices).`,
            });
          }
        }
      }
    }

    const [updated] = await db
      .update(questionPapers)
      .set({ status: 'SUBMITTED', updatedAt: new Date() })
      .where(eq(questionPapers.id, id))
      .returning();

    await db.insert(paperReviews).values({
      paperId: id,
      reviewerUserId: req.dbUser!.id,
      action: 'SUBMITTED',
      comments: String(req.body.comments || 'Submitted for HOD review.'),
      versionSnapshot: paper.version,
    });

    // Notify department HODs
    const deptHods = await db
      .select()
      .from(users)
      .where(and(eq(users.role, 'HOD'), eq(users.departmentId, paper.departmentId)));

    for (const hod of deptHods) {
      await createNotification({
        userId: hod.id,
        title: 'Paper Submitted for Review',
        message: `"${paper.title}" was submitted by ${req.dbUser!.fullName}.`,
        type: 'PAPER_SUBMITTED',
        relatedPaperId: id,
      });
    }

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'SUBMIT_PAPER',
      entityType: 'QUESTION_PAPER',
      entityId: id,
      details: `Submitted paper "${paper.title}" v${paper.version} for review.`,
    });

    res.json(updated);
  } catch (error) {
    console.error('Error submitting paper:', error);
    res.status(500).json({ error: 'Failed to submit paper for review.' });
  }
});

apiRouter.post('/papers/:id/review', requireRoles('ADMIN', 'HOD', 'FACULTY'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { action, comments } = req.body; // APPROVED | RETURNED | REJECTED
    const normalizedAction = String(action || '').toUpperCase();
    if (!['APPROVED', 'RETURNED', 'REJECTED'].includes(normalizedAction)) {
      return res.status(400).json({ error: 'Invalid review decision.' });
    }

    const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Paper not found.' });
    const paper = rows[0];

    const inst = await getInstitutionConfig();
    const selfApproveAllowed =
      Boolean(inst?.allowFacultySelfApprove) || Boolean(req.dbUser!.canSelfApprove);

    if (req.effectiveRole === 'FACULTY' && !selfApproveAllowed) {
      return res.status(403).json({
        error: 'Faculty members are not permitted to approve or review their own papers.',
      });
    }
    if (
      paper.createdByUserId === req.dbUser!.id &&
      req.effectiveRole !== 'ADMIN' &&
      !selfApproveAllowed
    ) {
      return res.status(403).json({
        error: 'Permission rule: You cannot approve a paper you created yourself.',
      });
    }
    if (
      req.effectiveRole === 'HOD' &&
      req.effectiveDepartmentId &&
      paper.departmentId !== req.effectiveDepartmentId
    ) {
      return res.status(403).json({ error: 'HOD can only review papers in their assigned department.' });
    }

    if ((normalizedAction === 'RETURNED' || normalizedAction === 'REJECTED') && !comments?.trim()) {
      return res.status(400).json({ error: 'Review comments are required when returning or rejecting a paper.' });
    }

    const [updated] = await db
      .update(questionPapers)
      .set({
        status: normalizedAction,
        reviewedByUserId: req.dbUser!.id,
        reviewComments: String(comments || '').trim(),
        approvedAt: normalizedAction === 'APPROVED' ? new Date() : paper.approvedAt,
        updatedAt: new Date(),
      })
      .where(eq(questionPapers.id, id))
      .returning();

    await db.insert(paperReviews).values({
      paperId: id,
      reviewerUserId: req.dbUser!.id,
      action: normalizedAction,
      comments: String(comments || '').trim(),
      versionSnapshot: paper.version,
    });

    if (paper.createdByUserId) {
      await createNotification({
        userId: paper.createdByUserId,
        title: `Paper ${normalizedAction.toLowerCase()}`,
        message: `"${paper.title}" was marked ${normalizedAction}${comments ? `: ${comments}` : ''}.`,
        type:
          normalizedAction === 'APPROVED'
            ? 'PAPER_APPROVED'
            : normalizedAction === 'RETURNED'
              ? 'PAPER_RETURNED'
              : 'PAPER_REJECTED',
        relatedPaperId: id,
      });
    }

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: `REVIEW_${normalizedAction}`,
      entityType: 'QUESTION_PAPER',
      entityId: id,
      details: `${normalizedAction} paper "${paper.title}". Notes: ${comments || 'None'}`,
    });

    res.json(updated);
  } catch (error) {
    console.error('Error reviewing paper:', error);
    res.status(500).json({ error: 'Failed to submit review decision.' });
  }
});

apiRouter.post('/papers/:id/duplicate', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Paper not found.' });
    const src = rows[0];
    const srcItems = await db
      .select()
      .from(questionPaperItems)
      .where(eq(questionPaperItems.paperId, id))
      .orderBy(questionPaperItems.orderIndex);

    const [copy] = await db
      .insert(questionPapers)
      .values({
        title: `${src.title} (Copy)`,
        examType: src.examType,
        examDate: src.examDate,
        departmentId: src.departmentId,
        programmeId: src.programmeId,
        regulationId: src.regulationId,
        academicYearId: src.academicYearId,
        semesterId: src.semesterId,
        subjectId: src.subjectId,
        patternId: src.patternId,
        setLabel: src.setLabel,
        parentPaperId: src.id,
        version: 1,
        totalMarks: src.totalMarks,
        durationMinutes: src.durationMinutes,
        instructions: src.instructions,
        headerText: src.headerText,
        footerText: src.footerText,
        confidentialityLabel: src.confidentialityLabel,
        status: 'DRAFT',
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    if (srcItems.length > 0) {
      await db.insert(questionPaperItems).values(
        srcItems.map((it) => ({
          paperId: copy.id,
          sectionIndex: it.sectionIndex,
          sectionName: it.sectionName,
          sectionDescription: it.sectionDescription,
          orderIndex: it.orderIndex,
          questionNumberLabel: it.questionNumberLabel,
          isOrChoice: it.isOrChoice,
          orGroupKey: it.orGroupKey,
          questionId: it.questionId,
          questionText: it.questionText,
          questionType: it.questionType,
          options: it.options,
          correctAnswer: it.correctAnswer,
          modelAnswer: it.modelAnswer,
          marks: it.marks,
          difficulty: it.difficulty,
          bloomsLevel: it.bloomsLevel,
          unitNumber: it.unitNumber,
          topic: it.topic,
        }))
      );
    }

    res.status(201).json(copy);
  } catch (error) {
    console.error('Error duplicating paper:', error);
    res.status(500).json({ error: 'Failed to duplicate question paper.' });
  }
});

apiRouter.post('/papers/:id/create-set', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const setLabel = String(req.body.setLabel || 'Set B').trim();
    const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Source paper not found.' });
    const src = rows[0];

    const srcItems = await db
      .select()
      .from(questionPaperItems)
      .where(eq(questionPaperItems.paperId, id))
      .orderBy(questionPaperItems.orderIndex);

    const bank = await db
      .select()
      .from(questions)
      .where(and(eq(questions.subjectId, src.subjectId), eq(questions.status, 'APPROVED')));

    const srcQuestionIds = new Set(srcItems.map((i) => i.questionId).filter((x): x is number => x !== null));
    const usedInNewSet = new Set<number>();
    let overlapCount = 0;

    const newItems = srcItems.map((it) => {
      const replacement = bank.find(
        (b) =>
          !srcQuestionIds.has(b.id) &&
          !usedInNewSet.has(b.id) &&
          b.marks === it.marks
      );

      if (replacement) {
        usedInNewSet.add(replacement.id);
        return {
          sectionIndex: it.sectionIndex,
          sectionName: it.sectionName,
          sectionDescription: it.sectionDescription,
          orderIndex: it.orderIndex,
          questionNumberLabel: it.questionNumberLabel,
          isOrChoice: it.isOrChoice,
          orGroupKey: it.orGroupKey,
          questionId: replacement.id,
          questionText: replacement.questionText,
          questionType: replacement.questionType,
          options: replacement.options,
          correctAnswer: replacement.correctAnswer,
          modelAnswer: replacement.modelAnswer,
          marks: it.marks,
          difficulty: replacement.difficulty,
          bloomsLevel: replacement.bloomsLevel,
          unitNumber: it.unitNumber,
          topic: replacement.topic,
        };
      }

      overlapCount++;
      return {
        sectionIndex: it.sectionIndex,
        sectionName: it.sectionName,
        sectionDescription: it.sectionDescription,
        orderIndex: it.orderIndex,
        questionNumberLabel: it.questionNumberLabel,
        isOrChoice: it.isOrChoice,
        orGroupKey: it.orGroupKey,
        questionId: it.questionId,
        questionText: it.questionText,
        questionType: it.questionType,
        options: it.options,
        correctAnswer: it.correctAnswer,
        modelAnswer: it.modelAnswer,
        marks: it.marks,
        difficulty: it.difficulty,
        bloomsLevel: it.bloomsLevel,
        unitNumber: it.unitNumber,
        topic: it.topic,
      };
    });

    const [createdSet] = await db
      .insert(questionPapers)
      .values({
        title: src.title.replace(/Set [A-Z]/i, '').trim() + ` (${setLabel})`,
        examType: src.examType,
        examDate: src.examDate,
        departmentId: src.departmentId,
        programmeId: src.programmeId,
        regulationId: src.regulationId,
        academicYearId: src.academicYearId,
        semesterId: src.semesterId,
        subjectId: src.subjectId,
        patternId: src.patternId,
        setLabel,
        parentPaperId: src.parentPaperId || src.id,
        version: 1,
        totalMarks: src.totalMarks,
        durationMinutes: src.durationMinutes,
        instructions: src.instructions,
        headerText: src.headerText,
        footerText: src.footerText,
        confidentialityLabel: src.confidentialityLabel,
        status: 'DRAFT',
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    if (newItems.length > 0) {
      await db.insert(questionPaperItems).values(
        newItems.map((it) => ({ ...it, paperId: createdSet.id }))
      );
    }

    res.status(201).json({
      paper: createdSet,
      overlapCount,
      warning:
        overlapCount > 0
          ? `${overlapCount} question(s) could not be replaced because the eligible question bank is smaller than the combined set size. Please replace or AI-generate unique alternatives manually.`
          : null,
    });
  } catch (error) {
    console.error('Error creating paper set:', error);
    res.status(500).json({ error: 'Failed to create alternate paper set.' });
  }
});

apiRouter.delete('/papers/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Paper not found.' });
    const paper = rows[0];
    if (
      req.effectiveRole === 'FACULTY' &&
      paper.createdByUserId !== req.dbUser!.id
    ) {
      return res.status(403).json({ error: 'You can only delete your own draft papers.' });
    }
    await db.delete(questionPapers).where(eq(questionPapers.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting paper:', error);
    res.status(500).json({ error: 'Failed to delete paper.' });
  }
});

// 11. Document Exports (.docx, printable payload) & Secure Sharing
apiRouter.get('/papers/:id/export/docx', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const includeAnswerKey = req.query.includeAnswerKey === 'true';

    const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Paper not found.' });
    const paper = rows[0];

    // Confidential Answer Key permission check
    if (includeAnswerKey) {
      const isAuthorized =
        req.effectiveRole === 'ADMIN' ||
        (req.effectiveRole === 'HOD' && paper.departmentId === req.effectiveDepartmentId) ||
        paper.createdByUserId === req.dbUser!.id;
      if (!isAuthorized) {
        return res.status(403).json({
          error: 'Confidential answer keys are restricted to the paper author, department HOD, and Admin.',
        });
      }
    }

    const inst = await getInstitutionConfig();
    const [dept] = await db.select().from(departments).where(eq(departments.id, paper.departmentId)).limit(1);
    const [sub] = await db.select().from(subjects).where(eq(subjects.id, paper.subjectId)).limit(1);
    const progRows = paper.programmeId
      ? await db.select().from(programmes).where(eq(programmes.id, paper.programmeId)).limit(1)
      : [];
    const regRows = paper.regulationId
      ? await db.select().from(regulations).where(eq(regulations.id, paper.regulationId)).limit(1)
      : [];
    const semRows = paper.semesterId
      ? await db.select().from(semesters).where(eq(semesters.id, paper.semesterId)).limit(1)
      : [];

    const items = await db
      .select()
      .from(questionPaperItems)
      .where(eq(questionPaperItems.paperId, id))
      .orderBy(questionPaperItems.orderIndex);

    const buffer = await generateQuestionPaperDocx(
      {
        institutionName: inst?.name || 'College Examination Cell',
        institutionAddress: [inst?.address, inst?.city, inst?.state].filter(Boolean).join(', '),
        departmentName: dept?.name || 'Department',
        programmeName: progRows[0] ? `${progRows[0].degreeType} ${progRows[0].name}` : 'UG Programme',
        regulationCode: regRows[0]?.code || 'R2023',
        semesterLabel: semRows[0]?.label || 'Semester',
        subjectCode: sub?.code || 'SUB',
        subjectTitle: sub?.title || paper.title,
        title: paper.title,
        examType: paper.examType,
        examDate: paper.examDate,
        setLabel: paper.setLabel,
        totalMarks: paper.totalMarks,
        durationMinutes: paper.durationMinutes,
        instructions: paper.instructions,
        headerText: paper.headerText,
        footerText: paper.footerText,
        confidentialityLabel: paper.confidentialityLabel,
        items: items.map((it) => ({
          ...it,
          correctAnswer: includeAnswerKey ? it.correctAnswer : null,
          modelAnswer: includeAnswerKey ? it.modelAnswer : null,
        })),
      },
      includeAnswerKey
    );

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: includeAnswerKey ? 'EXPORT_ANSWER_KEY_DOCX' : 'EXPORT_PAPER_DOCX',
      entityType: 'QUESTION_PAPER',
      entityId: id,
      details: `Exported Word (.docx) for "${paper.title}" (AnswerKey: ${includeAnswerKey})`,
    });

    const safeName = `${sub?.code || 'Paper'}_${paper.setLabel.replace(/\s+/g, '_')}${includeAnswerKey ? '_AnswerKey' : ''}.docx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.send(buffer);
  } catch (error) {
    console.error('Error exporting Word document:', error);
    res.status(500).json({ error: 'Failed to export Word document.' });
  }
});

apiRouter.post('/papers/:id/share', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { shareChannel, recipientInfo, expiresInHours } = req.body;
    const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, id)).limit(1);
    if (rows.length === 0) return res.status(404).json({ error: 'Paper not found.' });

    const hours = Math.min(Math.max(1, Number(expiresInHours || 48)), 168);
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000);
    const token = crypto.randomBytes(20).toString('hex');

    const [created] = await db
      .insert(paperShareLinks)
      .values({
        paperId: id,
        token,
        shareChannel: String(shareChannel || 'LINK').toUpperCase(),
        recipientInfo: String(recipientInfo || '').trim(),
        includeAnswerKey: false, // Never include answer keys in external share links
        expiresAt,
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    await recordAuditLog({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      userRole: req.effectiveRole!,
      action: 'SHARE_PAPER',
      entityType: 'QUESTION_PAPER',
      entityId: id,
      details: `Created expiring share link via ${created.shareChannel} (expires ${expiresAt.toISOString()})`,
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating share link:', error);
    res.status(500).json({ error: 'Failed to generate secure share link.' });
  }
});

apiRouter.get('/shared/:token', async (req: AuthRequest, res) => {
  try {
    const token = String(req.params.token);
    const linkRows = await db.select().from(paperShareLinks).where(eq(paperShareLinks.token, token)).limit(1);
    if (linkRows.length === 0) return res.status(404).json({ error: 'Share link not found.' });
    const link = linkRows[0];

    if (new Date(link.expiresAt) < new Date()) {
      return res.status(410).json({ error: 'This secure paper link has expired.' });
    }

    const [paper] = await db.select().from(questionPapers).where(eq(questionPapers.id, link.paperId)).limit(1);
    if (!paper) return res.status(404).json({ error: 'Paper not found.' });

    const items = await db
      .select()
      .from(questionPaperItems)
      .where(eq(questionPaperItems.paperId, paper.id))
      .orderBy(questionPaperItems.orderIndex);

    await db
      .update(paperShareLinks)
      .set({ accessCount: link.accessCount + 1 })
      .where(eq(paperShareLinks.id, link.id));

    res.json({
      paper,
      items: items.map((it) => ({
        ...it,
        correctAnswer: null,
        modelAnswer: null,
      })),
      expiresAt: link.expiresAt,
    });
  } catch (error) {
    console.error('Error resolving share link:', error);
    res.status(500).json({ error: 'Failed to load shared paper.' });
  }
});

// 12. Notifications, Reports & Audit Logs
apiRouter.get('/notifications', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.dbUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

apiRouter.post('/notifications/:id/read', async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, Number(req.params.id)), eq(notifications.userId, req.dbUser!.id)));
    res.json({ success: true });
  } catch (error) {
    console.error('Error marking notification read:', error);
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

apiRouter.post('/notifications/read-all', async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ success: true });
  } catch (error) {
    console.error('Error marking all notifications read:', error);
    res.status(500).json({ error: 'Failed to update notifications.' });
  }
});

apiRouter.get('/reports', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const [allDepts, allSubjects, allQuestions, allPapers, allUsers, allAiLogs] = await Promise.all([
      db.select().from(departments),
      db.select().from(subjects),
      db.select().from(questions),
      db.select().from(questionPapers),
      db.select().from(users),
      db.select().from(aiUsageLogs).orderBy(desc(aiUsageLogs.createdAt)).limit(50),
    ]);

    const scopedDepts =
      req.effectiveRole === 'HOD' && req.effectiveDepartmentId
        ? allDepts.filter((d) => d.id === req.effectiveDepartmentId)
        : allDepts;

    const departmentStats = scopedDepts.map((d) => {
      const dPapers = allPapers.filter((p) => p.departmentId === d.id);
      return {
        id: d.id,
        code: d.code,
        name: d.name,
        subjects: allSubjects.filter((s) => s.departmentId === d.id).length,
        questions: allQuestions.filter((q) => q.departmentId === d.id).length,
        papers: dPapers.length,
        approvedPapers: dPapers.filter((p) => p.status === 'APPROVED').length,
        pendingPapers: dPapers.filter((p) => p.status === 'SUBMITTED').length,
      };
    });

    const deptMap = new Map(allDepts.map((d) => [d.id, d.name]));
    const scopedUsers =
      req.effectiveRole === 'HOD' && req.effectiveDepartmentId
        ? allUsers.filter((u) => u.departmentId === req.effectiveDepartmentId)
        : allUsers;

    const facultyStats = scopedUsers.map((u) => ({
      id: u.id,
      name: u.fullName || u.email,
      email: u.email,
      role: u.role,
      department: u.departmentId ? deptMap.get(u.departmentId) || 'Unassigned' : 'Institution',
      questionsCreated: allQuestions.filter((q) => q.createdByUserId === u.id).length,
      papersCreated: allPapers.filter((p) => p.createdByUserId === u.id).length,
    }));

    const subjectStats = allSubjects
      .filter((s) => req.effectiveRole === 'ADMIN' || !req.effectiveDepartmentId || s.departmentId === req.effectiveDepartmentId)
      .map((s) => ({
        id: s.id,
        code: s.code,
        title: s.title,
        questionCount: allQuestions.filter((q) => q.subjectId === s.id).length,
        aiCount: allQuestions.filter((q) => q.subjectId === s.id && q.isAiGenerated).length,
        paperCount: allPapers.filter((p) => p.subjectId === s.id).length,
      }));

    const aiStats = allAiLogs.map((l) => ({
      id: l.id,
      date: l.createdAt ? new Date(l.createdAt).toISOString().slice(0, 16).replace('T', ' ') : '',
      model: l.modelName,
      actionType: l.actionType,
      requested: l.requestedCount,
      generated: l.generatedCount,
      status: l.status,
    }));

    res.json({ departmentStats, facultyStats, subjectStats, aiStats });
  } catch (error) {
    console.error('Error generating reports:', error);
    res.status(500).json({ error: 'Failed to generate analytical reports.' });
  }
});

apiRouter.get('/reports/export-excel', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const [allDepts, allSubjects, allQuestions, allPapers, allUsers, allAiLogs] = await Promise.all([
      db.select().from(departments),
      db.select().from(subjects),
      db.select().from(questions),
      db.select().from(questionPapers),
      db.select().from(users),
      db.select().from(aiUsageLogs).orderBy(desc(aiUsageLogs.createdAt)).limit(50),
    ]);

    const deptMap = new Map(allDepts.map((d) => [d.id, d.name]));

    const buffer = await generateReportsExcel({
      departmentStats: allDepts.map((d) => ({
        code: d.code,
        name: d.name,
        subjects: allSubjects.filter((s) => s.departmentId === d.id).length,
        questions: allQuestions.filter((q) => q.departmentId === d.id).length,
        papers: allPapers.filter((p) => p.departmentId === d.id).length,
        approvedPapers: allPapers.filter((p) => p.departmentId === d.id && p.status === 'APPROVED').length,
      })),
      facultyStats: allUsers.map((u) => ({
        name: u.fullName || u.email,
        email: u.email,
        department: u.departmentId ? deptMap.get(u.departmentId) || 'Unassigned' : 'Institution',
        questionsCreated: allQuestions.filter((q) => q.createdByUserId === u.id).length,
        papersCreated: allPapers.filter((p) => p.createdByUserId === u.id).length,
      })),
      aiStats: allAiLogs.map((l) => ({
        date: l.createdAt ? new Date(l.createdAt).toISOString() : '',
        model: l.modelName,
        requested: l.requestedCount,
        generated: l.generatedCount,
        status: l.status,
      })),
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="ExamCraft_Institutional_Reports.xlsx"');
    res.send(buffer);
  } catch (error) {
    console.error('Error exporting Excel report:', error);
    res.status(500).json({ error: 'Failed to export Excel report.' });
  }
});

apiRouter.get('/audit-logs', requireRoles('ADMIN', 'HOD'), async (req: AuthRequest, res) => {
  try {
    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
    if (req.effectiveRole === 'HOD' && req.effectiveDepartmentId) {
      const deptUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.departmentId, req.effectiveDepartmentId));
      const deptUserIds = new Set(deptUsers.map((u) => u.id));
      return res.json(logs.filter((l) => l.userId !== null && deptUserIds.has(l.userId)));
    }
    res.json(logs);
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

// Keep unused inArray reference clean if needed or remove
void inArray;
