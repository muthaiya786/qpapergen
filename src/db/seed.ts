import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  academicYears,
  departments,
  examinationPatterns,
  facultySubjectAllocations,
  institutions,
  notifications,
  paperReviews,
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
} from './schema.ts';

let seedPromise: Promise<void> | null = null;
let seededChecked = false;

export async function ensureDemoDataSeeded(): Promise<void> {
  if (seededChecked) return;
  if (!seedPromise) {
    seedPromise = runSeedIfEmpty()
      .then(() => {
        seededChecked = true;
      })
      .catch((err) => {
        seedPromise = null;
        console.error('Demo seed check failed:', err);
        throw new Error('Failed to initialize academic workspace data.', { cause: err });
      });
  }
  await seedPromise;
}

async function runSeedIfEmpty() {
  const existing = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(institutions);

  if ((existing[0]?.count ?? 0) > 0) {
    return;
  }

  // 1. Institution (labeled clearly as demonstration data)
  const [inst] = await db
    .insert(institutions)
    .values({
      name: 'St. Xavier Institute of Arts & Science (Demo)',
      shortName: 'SXIAS',
      address: '142 Academic Avenue, University Enclave',
      city: 'Coimbatore',
      state: 'Tamil Nadu',
      email: 'coe@sxias-demo.edu',
      phone: '+91 422 245 8900',
      website: 'https://sxias-demo.edu',
      defaultHeaderText: 'END SEMESTER UG DEGREE EXAMINATIONS — DEMONSTRATION DATASET',
      defaultFooterText: 'Confidential — Strictly for Authorized Examination Use Only',
      confidentialityLabel: 'CONFIDENTIAL',
      requireApprovalForAll: true,
      aiDailyLimit: 50,
      allowHodManageFaculty: true,
      allowHodManageSyllabus: true,
      allowFacultySelfApprove: false,
      emailNotificationsEnabled: false,
    })
    .returning();

  // 2. Departments
  const insertedDepts = await db
    .insert(departments)
    .values([
      {
        institutionId: inst.id,
        code: 'CSE',
        name: 'Computer Science & Engineering',
        description: 'Undergraduate programmes in Computing, Software Systems, and Data Engineering.',
      },
      {
        institutionId: inst.id,
        code: 'ECE',
        name: 'Electronics & Communication Engineering',
        description: 'Undergraduate programmes in VLSI, Signal Processing, and Embedded Systems.',
      },
      {
        institutionId: inst.id,
        code: 'COM',
        name: 'Commerce & Business Studies',
        description: 'Undergraduate programmes in Financial Accounting, Auditing, and Corporate Law.',
      },
    ])
    .returning();

  const cseDept = insertedDepts[0];
  const eceDept = insertedDepts[1];
  const comDept = insertedDepts[2];

  // 3. Programmes
  const insertedProgs = await db
    .insert(programmes)
    .values([
      {
        departmentId: cseDept.id,
        degreeType: 'B.Sc.',
        code: 'BSC-CS',
        name: 'Computer Science',
        durationYears: 3,
        totalSemesters: 6,
      },
      {
        departmentId: cseDept.id,
        degreeType: 'B.E.',
        code: 'BE-CSE',
        name: 'Computer Science and Engineering',
        durationYears: 4,
        totalSemesters: 8,
      },
      {
        departmentId: eceDept.id,
        degreeType: 'B.E.',
        code: 'BE-ECE',
        name: 'Electronics and Communication Engineering',
        durationYears: 4,
        totalSemesters: 8,
      },
      {
        departmentId: comDept.id,
        degreeType: 'B.Com.',
        code: 'BCOM-GEN',
        name: 'Commerce & Financial Accounting',
        durationYears: 3,
        totalSemesters: 6,
      },
    ])
    .returning();

  // 4. Academic Years
  const insertedYears = await db
    .insert(academicYears)
    .values([
      { label: '2025-2026', isCurrent: false },
      { label: '2026-2027', isCurrent: true },
    ])
    .returning();
  const currentYear = insertedYears[1];

  // 5. Regulations
  const insertedRegs = await db
    .insert(regulations)
    .values([
      { code: 'R2023', name: 'Regulation 2023 (Outcome-Based Education)', effectiveFromYear: '2023' },
      { code: 'R2025', name: 'Regulation 2025 (NEP UG Curriculum)', effectiveFromYear: '2025' },
    ])
    .returning();
  const r2023 = insertedRegs[0];

  // 6. Semesters
  const insertedSems = await db
    .insert(semesters)
    .values([
      { number: 1, label: 'Semester I', isOdd: true },
      { number: 2, label: 'Semester II', isOdd: false },
      { number: 3, label: 'Semester III', isOdd: true },
      { number: 4, label: 'Semester IV', isOdd: false },
      { number: 5, label: 'Semester V', isOdd: true },
      { number: 6, label: 'Semester VI', isOdd: false },
      { number: 7, label: 'Semester VII', isOdd: true },
      { number: 8, label: 'Semester VIII', isOdd: false },
    ])
    .returning();

  // 7. Demo Faculty & HOD profiles (invited placeholders)
  const insertedStaff = await db
    .insert(users)
    .values([
      {
        uid: 'demo:hod.cse@sxias-demo.edu',
        email: 'hod.cse@sxias-demo.edu',
        fullName: 'Dr. R. Karthikeyan (Demo HOD)',
        role: 'HOD',
        departmentId: cseDept.id,
        designation: 'Professor & Head — CSE',
        isActive: true,
      },
      {
        uid: 'demo:anitha.cse@sxias-demo.edu',
        email: 'anitha.cse@sxias-demo.edu',
        fullName: 'Prof. Anitha Sundaram (Demo Faculty)',
        role: 'FACULTY',
        departmentId: cseDept.id,
        designation: 'Assistant Professor — CSE',
        isActive: true,
      },
      {
        uid: 'demo:hod.ece@sxias-demo.edu',
        email: 'hod.ece@sxias-demo.edu',
        fullName: 'Dr. S. Meenakshi (Demo HOD)',
        role: 'HOD',
        departmentId: eceDept.id,
        designation: 'Professor & Head — ECE',
        isActive: true,
      },
    ])
    .returning();

  const hodCse = insertedStaff[0];
  const facultyAnitha = insertedStaff[1];

  // 8. Subjects
  const insertedSubjects = await db
    .insert(subjects)
    .values([
      {
        departmentId: cseDept.id,
        programmeId: insertedProgs[0].id,
        regulationId: r2023.id,
        semesterId: insertedSems[3].id, // Sem IV
        code: 'CS3401',
        title: 'Database Management Systems',
        credits: 4,
        courseObjectives: 'Understand relational data models, SQL querying, normalization, transaction concurrency, and indexing.',
      },
      {
        departmentId: cseDept.id,
        programmeId: insertedProgs[1].id,
        regulationId: r2023.id,
        semesterId: insertedSems[3].id, // Sem IV
        code: 'CS3402',
        title: 'Operating Systems & Concurrency',
        credits: 4,
        courseObjectives: 'Analyze process scheduling, synchronization primitives, deadlock handling, and virtual memory management.',
      },
      {
        departmentId: eceDept.id,
        programmeId: insertedProgs[2].id,
        regulationId: r2023.id,
        semesterId: insertedSems[4].id, // Sem V
        code: 'EC3501',
        title: 'Digital Signal Processing',
        credits: 4,
        courseObjectives: 'Apply DFT, FFT, FIR, and IIR filter design techniques to discrete-time signals.',
      },
      {
        departmentId: comDept.id,
        programmeId: insertedProgs[3].id,
        regulationId: r2023.id,
        semesterId: insertedSems[2].id, // Sem III
        code: 'CM3301',
        title: 'Corporate Financial Accounting',
        credits: 4,
        courseObjectives: 'Prepare corporate financial statements, share capital accounts, and amalgamation schedules.',
      },
    ])
    .returning();

  const dbmsSub = insertedSubjects[0];
  const osSub = insertedSubjects[1];
  const dspSub = insertedSubjects[2];
  const comSub = insertedSubjects[3];

  // Allocate subjects to Demo Faculty
  await db.insert(facultySubjectAllocations).values([
    { facultyUserId: facultyAnitha.id, subjectId: dbmsSub.id, academicYearId: currentYear.id },
    { facultyUserId: facultyAnitha.id, subjectId: osSub.id, academicYearId: currentYear.id },
  ]);

  // 9. Syllabi & Units
  const [dbmsSyllabus] = await db
    .insert(syllabi)
    .values({
      subjectId: dbmsSub.id,
      regulationId: r2023.id,
      academicYearId: currentYear.id,
      version: 1,
      title: 'CS3401 — Database Management Systems (R2023 Syllabus)',
      sourceFileName: 'CS3401_DBMS_Syllabus_R2023.txt',
      rawExtractedText: 'Unit 1: Relational Databases & ER Modeling. Unit 2: SQL & Relational Algebra. Unit 3: Normalization (1NF, 2NF, 3NF, BCNF). Unit 4: Transactions & Concurrency Control. Unit 5: Indexing, B+ Trees & NoSQL.',
      isVerified: true,
      status: 'APPROVED',
      createdByUserId: hodCse.id,
    })
    .returning();

  const dbmsUnits = await db
    .insert(syllabusUnits)
    .values([
      {
        syllabusId: dbmsSyllabus.id,
        unitNumber: 1,
        title: 'Introduction & Entity-Relationship Modeling',
        hours: 9,
        learningOutcome: 'CO1: Design conceptual ER diagrams and map them into relational schemas.',
        contentText: 'Purpose of Database Systems, Views of Data, Data Models, Database System Architecture, Entity-Relationship Model, Weak Entity Sets, Extended ER Features, Reduction to Relational Schemas.',
        topics: ['Database Architecture', 'ER Diagrams', 'Weak Entities', 'Schema Mapping'],
      },
      {
        syllabusId: dbmsSyllabus.id,
        unitNumber: 2,
        title: 'Relational Algebra & Structured Query Language',
        hours: 9,
        learningOutcome: 'CO2: Formulate complex relational algebra expressions and SQL queries.',
        contentText: 'Relational Algebra Operations (Select, Project, Join, Division), SQL Data Definition, Aggregate Functions, Nested Subqueries, Views, Triggers, Stored Procedures.',
        topics: ['Relational Algebra', 'SQL Joins', 'Subqueries', 'Views & Triggers'],
      },
      {
        syllabusId: dbmsSyllabus.id,
        unitNumber: 3,
        title: 'Relational Database Design & Normalization',
        hours: 9,
        learningOutcome: 'CO3: Apply functional dependencies to decompose schemas into BCNF and 3NF.',
        contentText: 'Features of Good Relational Design, Functional Dependencies, Armstrong Axioms, Closure of Attribute Sets, Canonical Cover, 1NF, 2NF, 3NF, Boyce-Codd Normal Form (BCNF), Lossless Join and Dependency Preservation.',
        topics: ['Functional Dependencies', 'Canonical Cover', '3NF & BCNF', 'Lossless Decomposition'],
      },
      {
        syllabusId: dbmsSyllabus.id,
        unitNumber: 4,
        title: 'Transaction Management & Concurrency Control',
        hours: 9,
        learningOutcome: 'CO4: Evaluate schedule serializability and concurrency control protocols.',
        contentText: 'ACID Properties, Transaction States, Conflict and View Serializability, Recoverability, Two-Phase Locking (2PL), Deadlock Handling, Timestamp Ordering, ARIES Recovery Algorithm.',
        topics: ['ACID Properties', 'Conflict Serializability', 'Two-Phase Locking', 'ARIES Recovery'],
      },
      {
        syllabusId: dbmsSyllabus.id,
        unitNumber: 5,
        title: 'Indexing, Hashing & Modern Storage',
        hours: 9,
        learningOutcome: 'CO5: Analyze B+ tree indexing and distributed NoSQL data models.',
        contentText: 'Ordered Indices, B+ Tree Index Files, Static and Dynamic Hashing, Query Processing & Optimization, Document and Key-Value NoSQL Stores.',
        topics: ['B+ Trees', 'Dynamic Hashing', 'Query Optimization', 'NoSQL Fundamentals'],
      },
    ])
    .returning();

  const [osSyllabus] = await db
    .insert(syllabi)
    .values({
      subjectId: osSub.id,
      regulationId: r2023.id,
      academicYearId: currentYear.id,
      version: 1,
      title: 'CS3402 — Operating Systems & Concurrency (R2023 Syllabus)',
      sourceFileName: 'CS3402_OS_Syllabus.txt',
      rawExtractedText: 'Unit 1: Process Management & CPU Scheduling. Unit 2: Synchronization & Deadlocks. Unit 3: Memory Management & Virtual Memory.',
      isVerified: true,
      status: 'APPROVED',
      createdByUserId: hodCse.id,
    })
    .returning();

  await db.insert(syllabusUnits).values([
    {
      syllabusId: osSyllabus.id,
      unitNumber: 1,
      title: 'Process Management & CPU Scheduling',
      hours: 9,
      learningOutcome: 'CO1: Compare preemptive and non-preemptive CPU scheduling algorithms.',
      contentText: 'Process States, PCB, Context Switching, Threads, FCFS, SJF, Round Robin, Priority Scheduling, Multilevel Feedback Queues.',
      topics: ['Process Control Block', 'Threads', 'Round Robin Scheduling', 'SJF'],
    },
    {
      syllabusId: osSyllabus.id,
      unitNumber: 2,
      title: 'Process Synchronization & Deadlocks',
      hours: 9,
      learningOutcome: 'CO2: Solve critical-section problems using semaphores and analyze deadlock avoidance.',
      contentText: 'Critical Section Problem, Peterson Solution, Mutex Locks, Semaphores, Producer-Consumer, Dining Philosophers, Banker Algorithm, Deadlock Detection.',
      topics: ['Semaphores', 'Critical Section', 'Banker Algorithm', 'Deadlock Avoidance'],
    },
    {
      syllabusId: osSyllabus.id,
      unitNumber: 3,
      title: 'Virtual Memory & File Systems',
      hours: 9,
      learningOutcome: 'CO3: Calculate page fault rates for page replacement policies.',
      contentText: 'Paging, Segmentation, TLB, Demand Paging, FIFO, Optimal, LRU Page Replacement, Thrashing, Disk Scheduling.',
      topics: ['Paging & TLB', 'LRU Page Replacement', 'Thrashing', 'Disk Scheduling'],
    },
  ]);

  const [dspSyllabus] = await db
    .insert(syllabi)
    .values({
      subjectId: dspSub.id,
      regulationId: r2023.id,
      academicYearId: currentYear.id,
      version: 1,
      title: 'EC3501 — Digital Signal Processing (R2023 Syllabus)',
      isVerified: true,
      status: 'APPROVED',
      createdByUserId: hodCse.id,
    })
    .returning();

  await db.insert(syllabusUnits).values([
    {
      syllabusId: dspSyllabus.id,
      unitNumber: 1,
      title: 'Discrete Fourier Transform & Fast Fourier Transform',
      hours: 9,
      learningOutcome: 'CO1: Compute N-point DFT and DIT/DIF FFT butterfly diagrams.',
      contentText: 'DFT Properties, Circular Convolution, Radix-2 DIT-FFT, Radix-2 DIF-FFT, Twiddle Factors.',
      topics: ['DFT Properties', 'Circular Convolution', 'DIT-FFT', 'DIF-FFT'],
    },
  ]);

  const [comSyllabus] = await db
    .insert(syllabi)
    .values({
      subjectId: comSub.id,
      regulationId: r2023.id,
      academicYearId: currentYear.id,
      version: 1,
      title: 'CM3301 — Corporate Financial Accounting',
      isVerified: true,
      status: 'APPROVED',
      createdByUserId: hodCse.id,
    })
    .returning();

  await db.insert(syllabusUnits).values([
    {
      syllabusId: comSyllabus.id,
      unitNumber: 1,
      title: 'Issue of Shares, Debentures & Final Accounts',
      hours: 10,
      learningOutcome: 'CO1: Prepare company balance sheets under Schedule III.',
      contentText: 'Share Capital, Forfeiture and Reissue of Shares, Underwriting Commission, Schedule III Balance Sheet.',
      topics: ['Forfeiture of Shares', 'Debentures', 'Schedule III Final Accounts'],
    },
  ]);

  // 10. Question Bank (14 realistic DBMS & OS questions)
  const insertedQuestions = await db
    .insert(questions)
    .values([
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[0].id,
        topic: 'Weak Entities',
        learningOutcome: 'CO1',
        questionType: 'MCQ',
        questionText: 'Which symbol is used in an Entity-Relationship diagram to represent a weak entity set?',
        options: ['Single rectangle', 'Double rectangle', 'Double diamond', 'Dashed ellipse'],
        correctAnswer: 'Double rectangle',
        modelAnswer: 'A weak entity set is represented by a double rectangle, while its identifying relationship is denoted by a double diamond.',
        marks: 2,
        difficulty: 'EASY',
        bloomsLevel: 'REMEMBER',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 2,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[1].id,
        topic: 'SQL Joins',
        learningOutcome: 'CO2',
        questionType: 'MCQ',
        questionText: 'Which SQL clause filters grouped rows after aggregate calculations have been applied?',
        options: ['WHERE', 'GROUP BY', 'HAVING', 'ORDER BY'],
        correctAnswer: 'HAVING',
        modelAnswer: 'HAVING filters groups created by GROUP BY based on aggregate conditions, whereas WHERE filters individual rows prior to grouping.',
        marks: 2,
        difficulty: 'EASY',
        bloomsLevel: 'UNDERSTAND',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 1,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[2].id,
        topic: '3NF & BCNF',
        learningOutcome: 'CO3',
        questionType: 'SHORT_ANSWER',
        questionText: 'State the precise condition under which a relation schema R is in Boyce-Codd Normal Form (BCNF) but not merely 3NF.',
        correctAnswer: 'For every nontrivial functional dependency X -> Y holding on R, X must be a superkey of R.',
        modelAnswer: 'A relation R is in BCNF if and only if for every nontrivial functional dependency X -> Y in F+, X is a superkey of R. Unlike 3NF, BCNF does not allow prime attributes on the right-hand side to exempt a non-superkey determinant.',
        marks: 2,
        difficulty: 'MEDIUM',
        bloomsLevel: 'UNDERSTAND',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 3,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[3].id,
        topic: 'ACID Properties',
        learningOutcome: 'CO4',
        questionType: 'SHORT_ANSWER',
        questionText: 'Differentiate between conflict serializability and view serializability in transaction schedules.',
        modelAnswer: 'Conflict serializability checks whether a schedule can be transformed into a serial schedule by swapping non-conflicting operations (acyclic precedence graph). View serializability is strictly weaker and allows blind writes while preserving initial reads, updated reads, and final writes.',
        marks: 2,
        difficulty: 'MEDIUM',
        bloomsLevel: 'ANALYZE',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 1,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[4].id,
        topic: 'B+ Trees',
        learningOutcome: 'CO5',
        questionType: 'SHORT_ANSWER',
        questionText: 'Why are B+ trees preferred over standard B-trees for database disk indexing?',
        modelAnswer: 'In B+ trees, internal nodes store only search keys and pointers, yielding a higher fan-out and shallower tree height. All data pointers reside in leaf nodes linked sequentially, enabling fast range scans.',
        marks: 2,
        difficulty: 'EASY',
        bloomsLevel: 'UNDERSTAND',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 1,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[0].id,
        topic: 'ER Diagrams',
        learningOutcome: 'CO1',
        questionType: 'CASE_STUDY',
        questionText: 'Design a complete Entity-Relationship diagram for a University Examination Management System covering Departments, Programmes, Subjects, Faculty, and Question Papers. Identify all primary keys, cardinality ratios, and participation constraints, and map the diagram to normalized relational tables.',
        modelAnswer: 'Entities: Department(dept_id PK, code, name), Programme(prog_id PK, dept_id FK), Subject(sub_id PK, prog_id FK, code), Faculty(fac_id PK, dept_id FK), QuestionPaper(paper_id PK, sub_id FK, fac_id FK). Relationships: 1:N Department-Programme, M:N Faculty-Subject via Allocation, 1:N Subject-QuestionPaper.',
        marks: 15,
        difficulty: 'HARD',
        bloomsLevel: 'CREATE',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 1,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[2].id,
        topic: 'Canonical Cover',
        learningOutcome: 'CO3',
        questionType: 'NUMERICAL',
        questionText: 'Given relation R(A, B, C, D, E) and functional dependencies F = {A -> BC, CD -> E, B -> D, E -> A}: (i) Find all candidate keys of R. (ii) Compute a canonical cover Fc. (iii) Decompose R into BCNF and verify lossless join.',
        modelAnswer: 'Candidate keys: A, E, BC, CD (each closure yields {A,B,C,D,E}). Canonical cover Fc = {A -> BC, CD -> E, B -> D, E -> A}. Decompositions ensure every determinant is a superkey.',
        marks: 15,
        difficulty: 'HARD',
        bloomsLevel: 'APPLY',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 2,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[3].id,
        topic: 'Two-Phase Locking',
        learningOutcome: 'CO4',
        questionType: 'ESSAY',
        questionText: 'Explain Strict Two-Phase Locking (Strict 2PL) and Rigorous 2PL protocols. Illustrate with an interleaved schedule of two transactions T1 and T2 how Strict 2PL prevents cascading aborts while handling potential deadlocks.',
        modelAnswer: 'Strict 2PL holds all exclusive (X) locks until commit or abort, preventing dirty reads and cascading rollbacks. Rigorous 2PL holds both shared (S) and exclusive (X) locks until commit. Deadlocks are resolved via wait-for graph detection or wait-die/wound-wait.',
        marks: 15,
        difficulty: 'MEDIUM',
        bloomsLevel: 'ANALYZE',
        isAiGenerated: true,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 1,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[4].id,
        topic: 'B+ Trees',
        learningOutcome: 'CO5',
        questionType: 'NUMERICAL',
        questionText: 'Construct a B+ tree of order p = 4 (maximum 3 keys per node) by inserting the search key values: 12, 5, 18, 3, 9, 15, 22, 7, 10 in sequence. Show the tree state after each node split.',
        modelAnswer: 'Step-by-step insertion and leaf/internal node splitting maintaining sorted keys and leaf-level linked chain.',
        marks: 15,
        difficulty: 'HARD',
        bloomsLevel: 'APPLY',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 0,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: dbmsSub.id,
        syllabusUnitId: dbmsUnits[1].id,
        topic: 'Relational Algebra',
        learningOutcome: 'CO2',
        questionType: 'BRIEF_EXPLANATION',
        questionText: 'Explain the Relational Algebra Division operator with a formal query example finding students who have registered for every core course in Semester IV.',
        modelAnswer: 'Division R ÷ S returns tuples in R[A] associated with every tuple in S[B]. Expressed using projection, Cartesian product, and set difference.',
        marks: 5,
        difficulty: 'MEDIUM',
        bloomsLevel: 'APPLY',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 0,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: osSub.id,
        topic: 'Round Robin Scheduling',
        learningOutcome: 'CO1',
        questionType: 'NUMERICAL',
        questionText: 'Consider 4 processes arriving at time 0 with burst times P1=8, P2=4, P3=9, P4=5. Compute average waiting time and turnaround time using Round Robin scheduling with time quantum q = 3.',
        modelAnswer: 'Gantt chart: P1(0-3), P2(3-6), P3(6-9), P4(9-12), P1(12-15), P2(15-16), P3(16-19), P4(19-21), P1(21-23), P3(23-26). Calculate completion minus arrival minus burst.',
        marks: 15,
        difficulty: 'MEDIUM',
        bloomsLevel: 'APPLY',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 1,
        createdByUserId: facultyAnitha.id,
      },
      {
        departmentId: cseDept.id,
        subjectId: osSub.id,
        topic: 'Banker Algorithm',
        learningOutcome: 'CO2',
        questionType: 'SHORT_ANSWER',
        questionText: 'List the four Coffman conditions that must hold simultaneously for a deadlock to occur.',
        modelAnswer: '1. Mutual Exclusion, 2. Hold and Wait, 3. No Preemption, 4. Circular Wait.',
        marks: 2,
        difficulty: 'EASY',
        bloomsLevel: 'REMEMBER',
        isAiGenerated: false,
        facultyVerified: true,
        status: 'APPROVED',
        usageCount: 1,
        createdByUserId: facultyAnitha.id,
      },
    ])
    .returning();

  // 11. Examination Patterns
  const [ciaPattern] = await db
    .insert(examinationPatterns)
    .values([
      {
        name: 'Continuous Internal Assessment (50 Marks)',
        examType: 'Internal Assessment I',
        totalMarks: 50,
        durationMinutes: 90,
        instructions: 'Answer ALL questions in Part A. Answer ANY TWO questions in Part B using internal choice.',
        allowQuestionShuffle: true,
        sections: [
          {
            id: 'sec-a',
            name: 'Part A — Short & Objective Questions',
            description: 'Answer all 10 questions. Each carries 2 marks.',
            questionTypes: ['MCQ', 'SHORT_ANSWER', 'ONE_WORD', 'TRUE_FALSE'],
            questionCount: 10,
            compulsoryCount: 10,
            marksPerQuestion: 2,
            hasInternalChoice: false,
          },
          {
            id: 'sec-b',
            name: 'Part B — Analytical & Problem Solving (Either / OR)',
            description: 'Answer 2 questions choosing (a) OR (b) from each pair. Each carries 15 marks.',
            questionTypes: ['ESSAY', 'NUMERICAL', 'CASE_STUDY', 'APPLICATION'],
            questionCount: 2,
            compulsoryCount: 2,
            marksPerQuestion: 15,
            hasInternalChoice: true,
          },
        ],
        createdByUserId: hodCse.id,
      },
      {
        name: 'End Semester UG Pattern (100 Marks)',
        examType: 'End Semester Examination',
        totalMarks: 100,
        durationMinutes: 180,
        instructions: 'Part A is compulsory (10 × 2 = 20 Marks). Part B consists of 5 Either/Or pairs across Units 1–5 (5 × 16 = 80 Marks).',
        allowQuestionShuffle: false,
        sections: [
          {
            id: 'part-a',
            name: 'Part A — Compulsory Short Questions',
            description: 'Answer all 10 questions (2 from each unit). Each carries 2 marks.',
            questionTypes: ['MCQ', 'SHORT_ANSWER', 'FILL_BLANKS', 'ONE_WORD'],
            questionCount: 10,
            compulsoryCount: 10,
            marksPerQuestion: 2,
            hasInternalChoice: false,
          },
          {
            id: 'part-b',
            name: 'Part B — Unit-Wise Essay & Case Studies (Either / OR)',
            description: 'Answer ALL 5 questions choosing either (a) or (b). Each carries 16 marks.',
            questionTypes: ['ESSAY', 'CASE_STUDY', 'NUMERICAL', 'SCENARIO'],
            questionCount: 5,
            compulsoryCount: 5,
            marksPerQuestion: 16,
            hasInternalChoice: true,
          },
        ],
        createdByUserId: hodCse.id,
      },
    ])
    .returning();

  // 12. Sample Question Papers in various workflow states
  const [submittedPaper] = await db
    .insert(questionPapers)
    .values({
      title: 'CS3401 Database Management Systems — Internal Assessment I (Demo)',
      examType: 'Internal Assessment I',
      examDate: '2026-12-18',
      departmentId: cseDept.id,
      programmeId: insertedProgs[0].id,
      regulationId: r2023.id,
      academicYearId: currentYear.id,
      semesterId: insertedSems[3].id,
      subjectId: dbmsSub.id,
      patternId: ciaPattern.id,
      setLabel: 'Set A',
      version: 1,
      totalMarks: 50,
      durationMinutes: 90,
      instructions: ciaPattern.instructions,
      headerText: inst.defaultHeaderText,
      footerText: inst.defaultFooterText,
      confidentialityLabel: 'CONFIDENTIAL',
      status: 'SUBMITTED',
      createdByUserId: facultyAnitha.id,
    })
    .returning();

  const [approvedPaper] = await db
    .insert(questionPapers)
    .values({
      title: 'CS3401 Database Management Systems — Model Examination (Demo Approved)',
      examType: 'Model Examination',
      examDate: '2026-12-22',
      departmentId: cseDept.id,
      programmeId: insertedProgs[0].id,
      regulationId: r2023.id,
      academicYearId: currentYear.id,
      semesterId: insertedSems[3].id,
      subjectId: dbmsSub.id,
      patternId: ciaPattern.id,
      setLabel: 'Set A',
      version: 2,
      totalMarks: 50,
      durationMinutes: 90,
      instructions: ciaPattern.instructions,
      headerText: inst.defaultHeaderText,
      footerText: inst.defaultFooterText,
      confidentialityLabel: 'CONFIDENTIAL',
      status: 'APPROVED',
      createdByUserId: facultyAnitha.id,
      reviewedByUserId: hodCse.id,
      reviewComments: 'Unit coverage and Bloom taxonomy distribution verified. Approved for printing.',
      approvedAt: new Date(),
    })
    .returning();

  const [returnedPaper] = await db
    .insert(questionPapers)
    .values({
      title: 'CS3402 Operating Systems — Internal Assessment I (Demo Returned)',
      examType: 'Internal Assessment I',
      examDate: '2026-12-20',
      departmentId: cseDept.id,
      programmeId: insertedProgs[1].id,
      regulationId: r2023.id,
      academicYearId: currentYear.id,
      semesterId: insertedSems[3].id,
      subjectId: osSub.id,
      patternId: ciaPattern.id,
      setLabel: 'Set A',
      version: 1,
      totalMarks: 50,
      durationMinutes: 90,
      instructions: ciaPattern.instructions,
      headerText: inst.defaultHeaderText,
      footerText: inst.defaultFooterText,
      confidentialityLabel: 'CONFIDENTIAL',
      status: 'RETURNED',
      createdByUserId: facultyAnitha.id,
      reviewedByUserId: hodCse.id,
      reviewComments: 'Please replace Q11(b) with a numerical problem from Unit 2 Banker Algorithm.',
    })
    .returning();

  // Populate items for approvedPaper & submittedPaper (50 marks structure: 10x2 + 2x15 with OR)
  const sampleItems = [
    ...Array.from({ length: 10 }).map((_, idx) => {
      const q = insertedQuestions[idx % 5];
      return {
        paperId: approvedPaper.id,
        sectionIndex: 0,
        sectionName: 'Part A — Short & Objective Questions',
        sectionDescription: 'Answer all 10 questions. Each carries 2 marks.',
        orderIndex: idx,
        questionNumberLabel: String(idx + 1),
        isOrChoice: false,
        orGroupKey: null,
        questionId: q.id,
        questionText: idx < 5 ? q.questionText : `${q.questionText} (Variant ${idx - 4})`,
        questionType: q.questionType,
        options: q.options,
        correctAnswer: q.correctAnswer,
        modelAnswer: q.modelAnswer,
        marks: 2,
        difficulty: q.difficulty,
        bloomsLevel: q.bloomsLevel,
        unitNumber: (idx % 5) + 1,
        topic: q.topic,
      };
    }),
    {
      paperId: approvedPaper.id,
      sectionIndex: 1,
      sectionName: 'Part B — Analytical & Problem Solving (Either / OR)',
      sectionDescription: 'Answer 2 questions choosing (a) OR (b) from each pair. Each carries 15 marks.',
      orderIndex: 10,
      questionNumberLabel: '11 (a)',
      isOrChoice: true,
      orGroupKey: 'sec1-q1',
      questionId: insertedQuestions[5].id,
      questionText: insertedQuestions[5].questionText,
      questionType: insertedQuestions[5].questionType,
      options: null,
      correctAnswer: null,
      modelAnswer: insertedQuestions[5].modelAnswer,
      marks: 15,
      difficulty: 'HARD',
      bloomsLevel: 'CREATE',
      unitNumber: 1,
      topic: 'ER Diagrams',
    },
    {
      paperId: approvedPaper.id,
      sectionIndex: 1,
      sectionName: 'Part B — Analytical & Problem Solving (Either / OR)',
      sectionDescription: 'Answer 2 questions choosing (a) OR (b) from each pair. Each carries 15 marks.',
      orderIndex: 11,
      questionNumberLabel: '11 (b)',
      isOrChoice: true,
      orGroupKey: 'sec1-q1',
      questionId: insertedQuestions[6].id,
      questionText: insertedQuestions[6].questionText,
      questionType: insertedQuestions[6].questionType,
      options: null,
      correctAnswer: null,
      modelAnswer: insertedQuestions[6].modelAnswer,
      marks: 15,
      difficulty: 'HARD',
      bloomsLevel: 'APPLY',
      unitNumber: 3,
      topic: 'Canonical Cover',
    },
    {
      paperId: approvedPaper.id,
      sectionIndex: 1,
      sectionName: 'Part B — Analytical & Problem Solving (Either / OR)',
      sectionDescription: 'Answer 2 questions choosing (a) OR (b) from each pair. Each carries 15 marks.',
      orderIndex: 12,
      questionNumberLabel: '12 (a)',
      isOrChoice: true,
      orGroupKey: 'sec1-q2',
      questionId: insertedQuestions[7].id,
      questionText: insertedQuestions[7].questionText,
      questionType: insertedQuestions[7].questionType,
      options: null,
      correctAnswer: null,
      modelAnswer: insertedQuestions[7].modelAnswer,
      marks: 15,
      difficulty: 'MEDIUM',
      bloomsLevel: 'ANALYZE',
      unitNumber: 4,
      topic: 'Two-Phase Locking',
    },
    {
      paperId: approvedPaper.id,
      sectionIndex: 1,
      sectionName: 'Part B — Analytical & Problem Solving (Either / OR)',
      sectionDescription: 'Answer 2 questions choosing (a) OR (b) from each pair. Each carries 15 marks.',
      orderIndex: 13,
      questionNumberLabel: '12 (b)',
      isOrChoice: true,
      orGroupKey: 'sec1-q2',
      questionId: insertedQuestions[8].id,
      questionText: insertedQuestions[8].questionText,
      questionType: insertedQuestions[8].questionType,
      options: null,
      correctAnswer: null,
      modelAnswer: insertedQuestions[8].modelAnswer,
      marks: 15,
      difficulty: 'HARD',
      bloomsLevel: 'APPLY',
      unitNumber: 5,
      topic: 'B+ Trees',
    },
  ];

  await db.insert(questionPaperItems).values(sampleItems);
  await db.insert(questionPaperItems).values(
    sampleItems.map((it) => ({ ...it, paperId: submittedPaper.id }))
  );
  await db.insert(questionPaperItems).values([
    {
      paperId: returnedPaper.id,
      sectionIndex: 0,
      sectionName: 'Part A — Short & Objective Questions',
      sectionDescription: 'Answer all 10 questions.',
      orderIndex: 0,
      questionNumberLabel: '1',
      isOrChoice: false,
      orGroupKey: null,
      questionId: insertedQuestions[11].id,
      questionText: insertedQuestions[11].questionText,
      questionType: 'SHORT_ANSWER',
      options: null,
      correctAnswer: null,
      modelAnswer: insertedQuestions[11].modelAnswer,
      marks: 2,
      difficulty: 'EASY',
      bloomsLevel: 'REMEMBER',
      unitNumber: 2,
      topic: 'Deadlock',
    },
    {
      paperId: returnedPaper.id,
      sectionIndex: 1,
      sectionName: 'Part B — Analytical & Problem Solving (Either / OR)',
      sectionDescription: 'Answer 2 questions.',
      orderIndex: 1,
      questionNumberLabel: '11 (a)',
      isOrChoice: true,
      orGroupKey: 'sec1-q1',
      questionId: insertedQuestions[10].id,
      questionText: insertedQuestions[10].questionText,
      questionType: 'NUMERICAL',
      options: null,
      correctAnswer: null,
      modelAnswer: insertedQuestions[10].modelAnswer,
      marks: 15,
      difficulty: 'MEDIUM',
      bloomsLevel: 'APPLY',
      unitNumber: 1,
      topic: 'Round Robin Scheduling',
    },
  ]);

  await db.insert(paperReviews).values([
    {
      paperId: submittedPaper.id,
      reviewerUserId: facultyAnitha.id,
      action: 'SUBMITTED',
      comments: 'Submitted CIA-I question paper for CSE HOD review.',
      versionSnapshot: 1,
    },
    {
      paperId: approvedPaper.id,
      reviewerUserId: facultyAnitha.id,
      action: 'SUBMITTED',
      comments: 'Initial submission for Model Examination.',
      versionSnapshot: 1,
    },
    {
      paperId: approvedPaper.id,
      reviewerUserId: hodCse.id,
      action: 'APPROVED',
      comments: 'Unit coverage and Bloom taxonomy distribution verified. Approved for printing.',
      versionSnapshot: 2,
    },
    {
      paperId: returnedPaper.id,
      reviewerUserId: hodCse.id,
      action: 'RETURNED',
      comments: 'Please replace Q11(b) with a numerical problem from Unit 2 Banker Algorithm.',
      versionSnapshot: 1,
    },
  ]);

  await db.insert(notifications).values([
    {
      userId: hodCse.id,
      title: 'Paper awaiting review',
      message: 'CS3401 Database Management Systems — Internal Assessment I was submitted by Prof. Anitha Sundaram.',
      type: 'PAPER_SUBMITTED',
      relatedPaperId: submittedPaper.id,
    },
    {
      userId: facultyAnitha.id,
      title: 'Paper returned for correction',
      message: 'CS3402 Operating Systems — Internal Assessment I was returned by HOD with comments.',
      type: 'PAPER_RETURNED',
      relatedPaperId: returnedPaper.id,
    },
  ]);
}
