import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export interface GeneratedQuestionDraft {
  questionText: string;
  questionType: string;
  options: string[];
  correctAnswer: string;
  modelAnswer: string;
  markingPoints: string;
  marks: number;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  bloomsLevel: 'REMEMBER' | 'UNDERSTAND' | 'APPLY' | 'ANALYZE' | 'EVALUATE' | 'CREATE';
  suggestedUnitTitle: string;
  suggestedTopic: string;
  syllabusGrounded: boolean;
}

export interface GenerateQuestionsInput {
  departmentName: string;
  programmeName: string;
  regulationCode: string;
  academicYear: string;
  semesterLabel: string;
  subjectCode: string;
  subjectTitle: string;
  syllabusUnitsText: string;
  questionType: string;
  count: number;
  marksPerQuestion: number;
  difficulty: string;
  bloomsLevel?: string;
  language: string;
  additionalInstructions?: string;
  includeAnswerKey: boolean;
  excludeTexts?: string[];
}

function mapGeminiError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('400')) {
    return 'Gemini API key error or permission denied. Please verify GEMINI_API_KEY in Settings > Secrets.';
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return 'AI service rate limit reached. Please wait a moment and try again.';
  }
  if (msg.includes('NOT_FOUND') || msg.includes('404')) {
    return 'Configured AI model is currently unavailable. Please contact your administrator.';
  }
  return `AI generation failed: ${msg}`;
}

export async function generateQuestionBatch(
  input: GenerateQuestionsInput
): Promise<GeneratedQuestionDraft[]> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const safeCount = Math.min(Math.max(1, input.count), 15);
  const exclusionNote =
    input.excludeTexts && input.excludeTexts.length > 0
      ? `\nAvoid repeating or closely paraphrasing these existing questions:\n${input.excludeTexts.slice(0, 12).map((t, i) => `${i + 1}. ${t}`).join('\n')}`
      : '';

  const systemInstruction = `You are an experienced undergraduate university examiner and curriculum specialist.
Generate academically rigorous, grammatically accurate examination questions strictly grounded in the provided syllabus units and topics.
Rules:
1. Do NOT include topics outside the supplied syllabus text.
2. Every question in the batch must be distinct — no repeated or near-duplicate questions.
3. Match the exact requested question type (${input.questionType}), marks (${input.marksPerQuestion}), difficulty (${input.difficulty}), and language (${input.language}).
4. For MCQ questions, provide exactly 4 plausible options in the options array. For TRUE_FALSE, provide ["True", "False"]. For other question types, return an empty options array [].
5. Only provide correctAnswer, modelAnswer, and markingPoints if includeAnswerKey is true; otherwise set them to empty strings "".
6. Map each question to the most relevant unit title and topic from the supplied syllabus, and suggest an accurate Bloom's Taxonomy level.`;

  const userPrompt = `Academic Context:
- Department: ${input.departmentName}
- Programme: ${input.programmeName}
- Regulation: ${input.regulationCode} | Academic Year: ${input.academicYear} | Semester: ${input.semesterLabel}
- Subject: ${input.subjectCode} — ${input.subjectTitle}

Selected Syllabus Content:
${input.syllabusUnitsText}

Generation Parameters:
- Number of questions: ${safeCount}
- Question Type: ${input.questionType}
- Marks per question: ${input.marksPerQuestion}
- Difficulty: ${input.difficulty}
- Target Bloom's Taxonomy Level: ${input.bloomsLevel || 'Appropriate mix based on difficulty'}
- Language: ${input.language}
- Include Answer Key / Model Answer: ${input.includeAnswerKey ? 'YES' : 'NO'}
${input.additionalInstructions ? `- Faculty Instructions: ${input.additionalInstructions}` : ''}
${exclusionNote}`;

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              questionText: { type: Type.STRING, description: 'Clear academic question statement.' },
              questionType: { type: Type.STRING, description: 'Question type code.' },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '4 options for MCQ, ["True", "False"] for TRUE_FALSE, or empty array otherwise.',
              },
              correctAnswer: { type: Type.STRING, description: 'Short answer key if requested, else empty string.' },
              modelAnswer: { type: Type.STRING, description: 'Detailed model answer if requested, else empty string.' },
              markingPoints: { type: Type.STRING, description: 'Key marking rubric points if requested, else empty string.' },
              marks: { type: Type.INTEGER, description: 'Marks allocated.' },
              difficulty: { type: Type.STRING, description: 'EASY, MEDIUM, or HARD' },
              bloomsLevel: { type: Type.STRING, description: 'REMEMBER, UNDERSTAND, APPLY, ANALYZE, EVALUATE, or CREATE' },
              suggestedUnitTitle: { type: Type.STRING, description: 'Matching syllabus unit title.' },
              suggestedTopic: { type: Type.STRING, description: 'Matching syllabus topic.' },
              syllabusGrounded: { type: Type.BOOLEAN, description: 'True if strictly derived from supplied syllabus.' },
            },
            required: [
              'questionText',
              'questionType',
              'options',
              'correctAnswer',
              'modelAnswer',
              'markingPoints',
              'marks',
              'difficulty',
              'bloomsLevel',
              'suggestedUnitTitle',
              'suggestedTopic',
              'syllabusGrounded',
            ],
          },
        },
      },
    });

    const rawText = (response.text ?? '[]').trim();
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('AI returned an empty or malformed question list. Please try regenerating.');
    }

    return parsed.map((q) => {
      const diff = String(q.difficulty || 'MEDIUM').toUpperCase();
      const validDiff: 'EASY' | 'MEDIUM' | 'HARD' =
        diff === 'EASY' || diff === 'HARD' ? diff : 'MEDIUM';

      const bloom = String(q.bloomsLevel || 'UNDERSTAND').toUpperCase();
      const validBlooms = ['REMEMBER', 'UNDERSTAND', 'APPLY', 'ANALYZE', 'EVALUATE', 'CREATE'] as const;
      const validBloom = validBlooms.includes(bloom as (typeof validBlooms)[number])
        ? (bloom as (typeof validBlooms)[number])
        : 'UNDERSTAND';

      return {
        questionText: String(q.questionText || '').trim(),
        questionType: input.questionType,
        options: Array.isArray(q.options) ? q.options.map((o: unknown) => String(o)) : [],
        correctAnswer: input.includeAnswerKey ? String(q.correctAnswer || '') : '',
        modelAnswer: input.includeAnswerKey ? String(q.modelAnswer || '') : '',
        markingPoints: input.includeAnswerKey ? String(q.markingPoints || '') : '',
        marks: Number(q.marks) > 0 ? Number(q.marks) : input.marksPerQuestion,
        difficulty: validDiff,
        bloomsLevel: validBloom,
        suggestedUnitTitle: String(q.suggestedUnitTitle || ''),
        suggestedTopic: String(q.suggestedTopic || ''),
        syllabusGrounded: Boolean(q.syllabusGrounded ?? true),
      };
    }).filter((q) => q.questionText.length > 0);
  } catch (error) {
    throw new Error(mapGeminiError(error), { cause: error });
  }
}
