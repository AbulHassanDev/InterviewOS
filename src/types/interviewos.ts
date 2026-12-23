import type { Timestamp } from 'firebase/firestore';

export type AppRole = 'candidate' | 'admin';
export type PlanTier = 'free' | 'pro' | 'team';
export type Seniority = 'entry' | 'mid' | 'senior' | 'staff' | 'lead' | 'executive';
export type ExperienceLevel = 'early' | 'mid' | 'senior' | 'staff' | 'executive' | 'career_switcher';
export type QuestionCategory = 'behavioral' | 'technical' | 'system_design' | 'case' | 'leadership';
export type Difficulty = 'foundational' | 'intermediate' | 'advanced';
export type Provenance = 'editorial' | 'public_source_derived' | 'community_reported';
export type SessionMode = 'mock' | 'coding' | 'system_design' | 'case' | 'live_coach';
export type SessionStatus = 'CREATED' | 'READY' | 'ACTIVE' | 'PAUSED' | 'COMPLETING' | 'COMPLETED' | 'FAILED';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: AppRole;
  plan: PlanTier;
  experienceLevel?: ExperienceLevel;
  location?: string;
  timeZone?: string;
  preferredLanguage?: string;
  targetRoles?: string[];
  skills?: string[];
  summary?: string;
  onboardingCompleted: boolean;
  transcriptRetentionDays?: number;
  audioRetentionOptIn?: boolean;
  modelTrainingOptIn?: boolean;
  highContrast?: boolean;
  largeText?: boolean;
  reducedMotion?: boolean;
  captionsEnabled?: boolean;
  aiCallsUsed?: number;
  mockSessionsUsed?: number;
  speechMinutesUsed?: number;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface ResumeRecord {
  id: string;
  userId: string;
  fileName: string;
  mimeType: 'application/pdf' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' | 'text/plain';
  sizeBytes: number;
  fileHash?: string;
  scanStatus: 'clean' | 'rejected' | 'quarantined';
  version: number;
  isActive: boolean;
  confirmedByUser: boolean;
  rawText: string;
  extractedSummary?: string;
  extractedSkills?: string[];
  extractedHighlights?: string[];
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface JobTarget {
  id: string;
  userId: string;
  company: string;
  role: string;
  seniority: Seniority;
  status: 'active' | 'archived';
  interviewDate?: string;
  activeJdVersion: number;
  jdText: string;
  linkedResumeId?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface JobDescriptionVersion {
  id: string;
  userId: string;
  targetId: string;
  version: number;
  sourceText: string;
  sourceUrl?: string;
  createdAt?: Timestamp | Date | string;
}

export interface PrepPlanItem {
  id: string;
  userId: string;
  targetId: string;
  title: string;
  topicCluster?: string;
  activityType: 'study' | 'answer_card' | 'mock_interview' | 'coding' | 'system_design' | 'case';
  estimatedMinutes: number;
  orderIndex: number;
  rationale?: string;
  evidenceSource: 'resume_grounded' | 'jd_requirement' | 'general_advice';
  status: 'pending' | 'completed' | 'dismissed';
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface CuratedQuestion {
  id: string;
  statement: string;
  category: QuestionCategory;
  role: string;
  company?: string;
  seniority: Seniority;
  competency?: string;
  difficulty: Difficulty;
  provenance: Provenance;
  status: 'draft' | 'published' | 'archived';
  version: number;
  exampleGuidance?: string;
  tags?: string[];
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface CustomQuestion {
  id: string;
  userId: string;
  targetId?: string;
  statement: string;
  category: QuestionCategory;
  difficulty: Difficulty;
  notes?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface SavedQuestion {
  id: string;
  userId: string;
  questionId: string;
  confidence: number;
  notes: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface AnswerCard {
  id: string;
  userId: string;
  targetId?: string;
  questionText: string;
  framework: 'STAR' | 'CARL';
  section1?: string;
  section2?: string;
  section3?: string;
  section4?: string;
  sourceType: 'candidate_authored' | 'ai_example_draft';
  confirmedTruthful: boolean;
  confidence?: 'low' | 'medium' | 'high';
  missingInformation?: string[];
  unsupportedClaims?: string[];
  deliveryTips?: string[];
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface PracticeSession {
  id: string;
  userId: string;
  targetId?: string;
  title: string;
  mode: SessionMode;
  interviewType: 'behavioral' | 'technical' | 'system_design' | 'case' | 'leadership' | 'mixed';
  difficulty: Difficulty;
  persona?: string;
  language?: string;
  status: SessionStatus;
  targetQuestions: number;
  turnCount: number;
  durationSeconds?: number;
  feedbackStatus: 'none' | 'pending' | 'ready' | 'failed';
  consentConfirmed: boolean;
  audioStorageEnabled: boolean;
  selfAssessmentNote?: string;
  selfAssessmentScore?: number;
  overallScore?: number;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface SessionTurn {
  id: string;
  userId: string;
  sessionId: string;
  sequence: number;
  speaker: 'interviewer' | 'candidate' | 'coach';
  source: 'text' | 'voice' | 'ai';
  originalText: string;
  correctedText?: string;
  isFollowUp?: boolean;
  timestampMs: number;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface RubricDimensionScore {
  dimension: string;
  score: number; // 1 to 5
  evidenceQuote: string;
  note: string;
  assessmentSource: 'ai_judgment' | 'deterministic_check';
}

export interface FeedbackReport {
  id: string;
  userId: string;
  sessionId: string;
  overallScore: number;
  rubricScores: RubricDimensionScore[];
  strengths: string[];
  gaps: string[];
  deterministicChecks?: string[];
  suggestedRewrite: string;
  nextExercise: string;
  userSelfReflection?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface ConsentRecord {
  id: string;
  userId: string;
  purpose: 'live_coaching' | 'audio_capture' | 'audio_retention' | 'model_training' | 'terms_policy' | 'screenshot_analysis';
  policyVersion: string;
  action: 'granted' | 'revoked' | 'declined';
  clientContext?: string;
  createdAt?: Timestamp | Date | string;
}

export interface UsageEvent {
  id: string;
  userId: string;
  metric: 'ai_generation' | 'mock_session' | 'speech_minute' | 'tech_review' | 'live_coach_prompt';
  quantity: number;
  detail?: string;
  createdAt?: Timestamp | Date | string;
}

export interface DeletionRequest {
  id: string;
  userId: string;
  scope: 'transcripts_only' | 'full_account';
  status: 'requested' | 'completed' | 'cancelled';
  reason?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  category: 'billing' | 'technical' | 'privacy' | 'content' | 'accessibility';
  subject: string;
  message: string;
  status: 'open' | 'in_review' | 'resolved';
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface FeatureFlags {
  liveCoachingEnabled: boolean;
  audioCaptureEnabled: boolean;
  aiGenerationEnabled: boolean;
  codingSandboxEnabled: boolean;
  updatedBy?: string;
  updatedAt?: Timestamp | Date | string;
}

export interface AuditEvent {
  id: string;
  actorId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  reason?: string;
  createdAt?: Timestamp | Date | string;
}

// Section 8.3 AI Answer Generation Contract
export interface GroundedAnswerContract {
  answer_outline: string[];
  evidence_used: Array<{ source_id: string; excerpt: string }>;
  missing_information: string[];
  unsupported_claims: string[];
  recommended_example: string;
  confidence: 'low' | 'medium' | 'high';
  delivery_tips: string[];
  follow_up_questions: string[];
}

export interface RoleFitResult {
  verifiedSkills: Array<{ skill: string; evidence: string }>;
  inferredSkills: Array<{ skill: string; rationale: string }>;
  missingSkills: Array<{ skill: string; recommendation: string }>;
  summary: string;
}

export type WorkspaceView =
  | 'dashboard'
  | 'profile'
  | 'targets'
  | 'plan'
  | 'questions'
  | 'answers'
  | 'mock'
  | 'tech_practice'
  | 'live_coach'
  | 'history'
  | 'analytics'
  | 'billing'
  | 'privacy'
  | 'settings'
  | 'admin';

export const ADMIN_BOOTSTRAP_EMAIL = 'j3446885@gmail.com';
export const POLICY_VERSION = '2026.12.v1';

export const PLAN_LIMITS: Record<PlanTier, { label: string; audience: string; price: string; aiCalls: number; mockSessions: number; speechMinutes: number; highlights: string[] }> = {
  free: {
    label: 'Free Foundation',
    audience: 'For candidates exploring structured preparation',
    price: '$0 / month',
    aiCalls: 25,
    mockSessions: 3,
    speechMinutes: 30,
    highlights: [
      'Up to 3 mock interviews per month',
      '25 grounded AI draft & plan requests',
      'Full curated question bank access',
      'Transcript review and 7-dimension rubric feedback',
    ],
  },
  pro: {
    label: 'Pro Readiness',
    audience: 'For active job seekers preparing for upcoming loops',
    price: '$29 / month',
    aiCalls: 300,
    mockSessions: 30,
    speechMinutes: 300,
    highlights: [
      '30 mock interviews & adaptive follow-ups per month',
      '300 grounded AI requests with role-fit mapping',
      'Coding, system-design & case review workspaces',
      'Consent-based live coaching companion & CSV/PDF export',
    ],
  },
  team: {
    label: 'Team & Cohort',
    audience: 'For bootcamps, universities & career coaching teams',
    price: '$79 / seat / month',
    aiCalls: 1000,
    mockSessions: 100,
    speechMinutes: 1000,
    highlights: [
      '100 mock sessions per seat per month',
      'Custom question-bank publishing & provenance review',
      'Audit event logs and feature-flag governance',
      'Strict per-candidate privacy & consent boundaries',
    ],
  },
};
