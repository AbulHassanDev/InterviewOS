import { auth } from './firebase';
import type { GroundedAnswerContract, RoleFitResult, RubricDimensionScore } from '../types/interviewos';
import type { AvatarCue } from '../components/interviewer/personas';

interface ApiPostOptions {
  signal?: AbortSignal;
  inviteCode?: string;
}

async function apiPost<T>(path: string, body: unknown, opts?: AbortSignal | ApiPostOptions): Promise<T> {
  const signal = opts instanceof AbortSignal ? opts : opts?.signal;
  const inviteCode = opts instanceof AbortSignal ? undefined : opts?.inviteCode;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // fall through; server will respond 401 if auth is required
    }
  }
  if (inviteCode) {
    headers['x-invite-code'] = inviteCode;
  }

  const res = await fetch(`/api/v1${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Request failed with status ${res.status}.`;
    throw new Error(msg);
  }
  return data as T;
}

export async function apiHealth() {
  const res = await fetch('/api/v1/health');
  return res.json() as Promise<{ status: string; aiConfigured: boolean; model: string; timestamp: string }>;
}

export function parseResumeApi(payload: {
  fileName: string;
  mimeType: 'application/pdf' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' | 'text/plain';
  rawText?: string;
  fileBase64?: string;
}) {
  return apiPost<{
    fileName: string;
    mimeType: 'application/pdf' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' | 'text/plain';
    sizeBytes: number;
    fileHash: string;
    scanStatus: 'clean';
    rawText: string;
    summary: string;
    skills: string[];
    highlights: string[];
    warnings: string[];
  }>('/ai/parse-resume', payload);
}

export function roleFitApi(payload: { resumeText: string; jdText: string; role: string; company: string }) {
  return apiPost<RoleFitResult>('/ai/role-fit', payload);
}

export function prepPlanApi(payload: {
  company: string;
  role: string;
  seniority: string;
  jdText: string;
  resumeText?: string;
}) {
  return apiPost<{
    items: Array<{
      title: string;
      topicCluster: string;
      activityType: 'study' | 'answer_card' | 'mock_interview' | 'coding' | 'system_design' | 'case';
      estimatedMinutes: number;
      rationale: string;
      evidenceSource: 'resume_grounded' | 'jd_requirement' | 'general_advice';
    }>;
  }>('/ai/prep-plan', payload);
}

export function draftAnswerApi(payload: {
  questionText: string;
  framework: 'STAR' | 'CARL';
  resumeText?: string;
  jdText?: string;
  userDraftNotes?: string;
}) {
  return apiPost<GroundedAnswerContract>('/ai/draft-answer', payload);
}

export function mockTurnApi(payload: {
  role: string;
  company?: string;
  targetVersion?: number;
  interviewType: 'behavioral' | 'technical' | 'system_design' | 'case' | 'leadership' | 'mixed';
  difficulty: 'foundational' | 'intermediate' | 'advanced';
  persona?: string;
  language?: string;
  targetQuestions: number;
  primaryQuestionsAsked: number;
  jdText?: string;
  resumeText?: string;
  liveArtifact?: string;
  integrityVerifyCue?: string;
  turns: Array<{ speaker: 'interviewer' | 'candidate' | 'coach'; text: string }>;
  action: 'next' | 'repeat' | 'skip';
  inviteCode?: string;
}) {
  const { inviteCode, ...body } = payload;
  return apiPost<{
    message: string;
    isFollowUp: boolean;
    shouldEnd: boolean;
    topicTag: string;
    microFeedback: string[];
    probingReason: string;
    avatarCue: Exclude<AvatarCue, 'idle'>;
    latencyMs: number;
  }>('/ai/mock-turn', body, { inviteCode });
}

export function mockHintApi(payload: {
  role: string;
  interviewType: 'behavioral' | 'technical' | 'system_design' | 'case' | 'leadership' | 'mixed';
  currentQuestion: string;
  partialDraft?: string;
  liveArtifact?: string;
  inviteCode?: string;
}) {
  const { inviteCode, ...body } = payload;
  return apiPost<{
    hint: string;
    frameworkTip: string;
    focusDimension: string;
    latencyMs: number;
  }>('/ai/mock-hint', body, { inviteCode });
}

export function ttsApi(
  payload: {
    text: string;
    voice: 'Kore' | 'Charon' | 'Zephyr' | 'Fenrir';
    style?: string;
  },
  signal?: AbortSignal
) {
  return apiPost<{
    audioBase64: string;
    mimeType: string;
    latencyMs: number;
  }>('/ai/tts', payload, signal);
}

export function feedbackReportApi(payload: {
  title: string;
  interviewType: string;
  role?: string;
  targetCompany?: string;
  targetVersion?: number;
  jdText?: string;
  turns: Array<{ speaker: 'interviewer' | 'candidate' | 'coach'; text: string }>;
  resumeText?: string;
  inviteCode?: string;
}) {
  const { inviteCode, ...body } = payload;
  return apiPost<{
    overallScore: number;
    rubricScores: RubricDimensionScore[];
    strengths: string[];
    gaps: string[];
    deterministicChecks: string[];
    suggestedRewrite: string;
    nextExercise: string;
  }>('/ai/feedback-report', body, { inviteCode });
}

export function techReviewApi(payload: {
  track: 'coding' | 'system_design' | 'case';
  promptTitle: string;
  promptDetails: string;
  submission: string;
  language?: string;
  copilotMode?: 'checkpoint' | 'review';
  targetCompany?: string;
  targetVersion?: number;
}) {
  return apiPost<{
    strengths: string[];
    tradeOffs: string[];
    complexityOrScaleNotes: string;
    edgeCasesAndRisks: string[];
    suggestedNextSteps: string[];
    microCues?: string[];
    probingQuestion?: string;
    latencyMs?: number;
  }>('/ai/tech-review', payload);
}

export function analyzeScreenshotApi(payload: {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  imageBase64: string;
  contextNote?: string;
  userConfirmedPracticeOnly: true;
}) {
  return apiPost<{
    summary: string;
    constraints: string[];
    approachOutline: string[];
    edgeCases: string[];
    uncertaintyNote: string;
  }>('/ai/analyze-screenshot', payload);
}

export function liveCoachSuggestApi(payload: {
  transcriptExcerpt: string;
  resumeText?: string;
  jdText?: string;
  personalNotes?: string;
  consentAcknowledged: true;
  policyPermitsAssistance: true;
}) {
  return apiPost<{
    detectedQuestion: string;
    talkingPoints: string[];
    evidenceReferences: string[];
    uncertaintyWarning: string;
    confidence: 'low' | 'medium' | 'high';
  }>('/ai/live-coach-suggest', payload);
}

export function fetchJdFromUrlApi(url: string) {
  return apiPost<{ url: string; text: string }>('/tools/fetch-jd', { url });
}

export function integritySummaryApi(payload: {
  score: number;
  riskLevel: 'low' | 'medium' | 'high';
  webcamOptedIn: boolean;
  inviteCode?: string;
  events: Array<{
    type: string;
    severity: 'low' | 'medium' | 'high';
    timestampSec: number;
    title: string;
    context: string;
  }>;
}) {
  const { inviteCode, ...body } = payload;
  return apiPost<{ summary: string; reviewerGuidance: string }>('/ai/integrity-summary', body, { inviteCode });
}
