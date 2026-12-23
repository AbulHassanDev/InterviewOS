export type EnterpriseRole = 'admin' | 'hiring_manager' | 'recruiter' | 'candidate';

export type EnterprisePlanTier = 'team' | 'growth' | 'enterprise';

export type IntegritySeverity = 'low' | 'medium' | 'high';

export type IntegrityEventType =
  | 'tab_blur'
  | 'window_focus_loss'
  | 'paste_burst'
  | 'code_injection'
  | 'face_absent'
  | 'multi_face'
  | 'second_screen'
  | 'audio_anomaly'
  | 'adaptive_verification_asked'
  | 'presence_check_unavailable';

export type PipelineTrack =
  | 'behavioral'
  | 'technical'
  | 'system_design'
  | 'case'
  | 'leadership'
  | 'mixed';

export interface RubricDimensionConfig {
  id: string;
  label: string;
  description: string;
  weight: number; // percentage, sum ~100
}

export interface EnterprisePlanMeta {
  tier: EnterprisePlanTier;
  label: string;
  monthlyPrice: string;
  seatLimit: number;
  interviewCreditLimit: number;
  description: string;
  features: string[];
}

export const ENTERPRISE_PLANS: Record<EnterprisePlanTier, EnterprisePlanMeta> = {
  team: {
    tier: 'team',
    label: 'Team',
    monthlyPrice: '$299/mo',
    seatLimit: 5,
    interviewCreditLimit: 60,
    description: 'For early hiring teams running structured technical screens.',
    features: [
      'Up to 5 recruiter & hiring manager seats',
      '60 AI proctored interview credits / mo',
      'Custom 7-dimension rubrics & invite links',
      'Consent-gated focus & paste integrity signals',
    ],
  },
  growth: {
    tier: 'growth',
    label: 'Growth',
    monthlyPrice: '$899/mo',
    seatLimit: 20,
    interviewCreditLimit: 250,
    description: 'For scaling engineering orgs hiring across multiple role pipelines.',
    features: [
      'Up to 20 team seats with full RBAC',
      '250 AI proctored interview credits / mo',
      'Adaptive verification follow-ups on code pastes',
      'Webcam presence & audio-anomaly evidence timelines',
    ],
  },
  enterprise: {
    tier: 'enterprise',
    label: 'Enterprise',
    monthlyPrice: '$2,400/mo',
    seatLimit: 100,
    interviewCreditLimit: 1200,
    description: 'For global talent teams with high-volume hiring & compliance needs.',
    features: [
      '100 seats with granular workspace roles',
      '1,200 AI proctored interview credits / mo',
      'Priority Gemini Live low-latency routing',
      'Dedicated audit exports & custom retention windows',
    ],
  },
};

export interface WorkspaceMember {
  id: string;
  name: string;
  email: string;
  role: EnterpriseRole;
  title: string;
  addedAt: string;
  active: boolean;
}

export interface BillingAuditItem {
  id: string;
  action: string;
  actorName: string;
  detail: string;
  timestamp: string;
}

export interface EnterpriseWorkspace {
  id: string;
  name: string;
  domain: string;
  planTier: EnterprisePlanTier;
  seatLimit: number;
  interviewCreditLimit: number;
  interviewCreditsUsed: number;
  renewalDate: string;
  billingEmail: string;
  requireWebcamConsent: boolean;
  adaptiveVerificationEnabled: boolean;
  members: WorkspaceMember[];
  billingAudit: BillingAuditItem[];
}

export interface HiringPipeline {
  id: string;
  title: string;
  department: string;
  seniority: 'entry' | 'mid' | 'senior' | 'staff' | 'lead' | 'executive';
  track: PipelineTrack;
  persona: string;
  targetQuestions: number;
  jdSummary: string;
  inviteCode: string;
  status: 'active' | 'paused' | 'archived';
  createdBy: string;
  createdAt: string;
  rubricDimensions: RubricDimensionConfig[];
  integrityPolicy: {
    trackTabFocus: boolean;
    trackClipboardAndIde: boolean;
    trackSecondScreen: boolean;
    optionalWebcamPresence: boolean;
    adaptiveVerifyOnPaste: boolean;
  };
}

export interface IntegritySignalEvent {
  id: string;
  type: IntegrityEventType;
  severity: IntegritySeverity;
  timestampSec: number;
  occurredAt: string;
  title: string;
  context: string;
  durationSec?: number;
  snippet?: string;
}

export interface IntegrityReport {
  score: number; // 0-100 (higher = cleaner/more authentic signals)
  riskLevel: IntegritySeverity; // low risk = high authenticity
  consentCapturedAt: string;
  webcamOptedIn: boolean;
  audioMonitoringEnabled: boolean;
  summary: string;
  reviewerGuidance: string;
  events: IntegritySignalEvent[];
  counts: {
    tabSwitches: number;
    pasteBursts: number;
    codeInjections: number;
    presenceFlags: number;
    audioAnomalies: number;
    verificationProbes: number;
  };
}

export interface CandidateRubricScore {
  dimension: string;
  score: number; // 1-5
  weight: number;
  evidenceQuote: string;
  note: string;
}

export interface CandidateTranscriptTurn {
  speaker: 'interviewer' | 'candidate' | 'coach';
  text: string;
  timestampSec: number;
}

export type CandidateDecision = 'shortlisted' | 'advance' | 'review_needed' | 'declined' | 'pending';

export interface CandidateEvaluation {
  id: string;
  pipelineId: string;
  pipelineTitle: string;
  candidateName: string;
  candidateEmail: string;
  status: 'invited' | 'in_progress' | 'completed';
  decision: CandidateDecision;
  overallScore: number; // 0-100
  durationSeconds: number;
  submittedAt: string;
  personaUsed: string;
  rubricScores: CandidateRubricScore[];
  strengths: string[];
  gaps: string[];
  summaryRewrite?: string;
  transcript: CandidateTranscriptTurn[];
  codeArtifact?: string;
  integrityReport: IntegrityReport;
}

export interface EnterpriseOverviewStats {
  activePipelines: number;
  totalCandidates: number;
  completedInterviews: number;
  avgRubricScore: number;
  avgIntegrityScore: number;
  reviewQueueCount: number;
  shortlistedCount: number;
  creditsUsed: number;
  creditsLimit: number;
  seatsUsed: number;
  seatLimit: number;
}

export interface EnterpriseSnapshot {
  workspace: EnterpriseWorkspace;
  pipelines: HiringPipeline[];
  candidates: CandidateEvaluation[];
  stats: EnterpriseOverviewStats;
  billingMode?: 'stub' | 'webhook';
}

export interface PipelineTemplate {
  key: string;
  title: string;
  department: string;
  seniority: HiringPipeline['seniority'];
  track: PipelineTrack;
  persona: string;
  targetQuestions: number;
  jdSummary: string;
  rubricDimensions: RubricDimensionConfig[];
}

export const DEFAULT_RUBRIC_DIMENSIONS: RubricDimensionConfig[] = [
  { id: 'relevance', label: 'Relevance', description: 'Addresses the prompt constraints and target role expectations.', weight: 15 },
  { id: 'structure', label: 'Structure', description: 'Clear, logical flow and well-organized decomposition.', weight: 15 },
  { id: 'specificity', label: 'Specificity', description: 'Concrete decisions, tooling, ownership, and examples.', weight: 15 },
  { id: 'impact', label: 'Impact', description: 'Measured business or system outcomes and trade-offs.', weight: 15 },
  { id: 'technical_depth', label: 'Technical Depth', description: 'Correctness, complexity bounds, edge cases, and failure modes.', weight: 20 },
  { id: 'communication', label: 'Communication', description: 'Concise, collaborative explanation under follow-up probing.', weight: 10 },
  { id: 'grounding', label: 'Integrity & Grounding', description: 'Consistent reasoning verified during live comprehension probes.', weight: 10 },
];

export const PIPELINE_TEMPLATES: PipelineTemplate[] = [
  {
    key: 'fullstack',
    title: 'Full-Stack Developer',
    department: 'Product Engineering',
    seniority: 'senior',
    track: 'technical',
    persona: 'Systems Architect',
    targetQuestions: 5,
    jdSummary:
      'Own React/TypeScript interfaces, Node.js APIs, relational data modeling, authentication, testing, and end-to-end production performance.',
    rubricDimensions: DEFAULT_RUBRIC_DIMENSIONS,
  },
  {
    key: 'systems_architect',
    title: 'Systems Architect',
    department: 'Core Infrastructure',
    seniority: 'staff',
    track: 'system_design',
    persona: 'Systems Architect',
    targetQuestions: 5,
    jdSummary:
      'Architect multi-region distributed services, event queues, observability pipelines, zero-downtime migrations, and reliability SLOs.',
    rubricDimensions: [
      { id: 'relevance', label: 'Requirements Clarity', description: 'Frames traffic, latency, and consistency assumptions.', weight: 15 },
      { id: 'structure', label: 'Architecture Structure', description: 'Logical layering and clear component boundaries.', weight: 15 },
      { id: 'specificity', label: 'Data & API Design', description: 'Concrete schemas, partitioning keys, and contracts.', weight: 15 },
      { id: 'impact', label: 'Scalability & Cost', description: 'Throughput scaling, caching, and cost awareness.', weight: 15 },
      { id: 'technical_depth', label: 'Reliability & Failure Modes', description: 'Idempotency, backpressure, failover, and recovery.', weight: 20 },
      { id: 'communication', label: 'Executive Clarity', description: 'Defends trade-offs concisely with peers.', weight: 10 },
      { id: 'grounding', label: 'Integrity & Grounding', description: 'Explains own design choices under probing.', weight: 10 },
    ],
  },
  {
    key: 'product_designer',
    title: 'Product Designer',
    department: 'Design',
    seniority: 'senior',
    track: 'case',
    persona: 'Hiring Manager',
    targetQuestions: 4,
    jdSummary:
      'Lead end-to-end enterprise UX discovery, design systems, accessibility (WCAG AA), interactive prototyping, and measurable adoption outcomes.',
    rubricDimensions: [
      { id: 'relevance', label: 'User Problem Framing', description: 'Grounds proposals in real user workflows.', weight: 15 },
      { id: 'structure', label: 'Case Structure', description: 'Research -> exploration -> validation -> iteration.', weight: 15 },
      { id: 'specificity', label: 'Craft & Systems', description: 'Interaction detail, edge states, and accessibility.', weight: 15 },
      { id: 'impact', label: 'Product Impact', description: 'Adoption, conversion, or task-time outcomes.', weight: 15 },
      { id: 'technical_depth', label: 'Feasibility & Constraints', description: 'Balances engineering cost and system limits.', weight: 15 },
      { id: 'communication', label: 'Storytelling', description: 'Clear rationale for stakeholders and engineers.', weight: 15 },
      { id: 'grounding', label: 'Integrity & Grounding', description: 'Consistent authorship and design decisions.', weight: 10 },
    ],
  },
  {
    key: 'backend_engineer',
    title: 'Backend Engineer',
    department: 'Platform',
    seniority: 'senior',
    track: 'technical',
    persona: 'Systems Architect',
    targetQuestions: 5,
    jdSummary:
      'Build resilient APIs, low-latency storage engines, background job processors, rate limiting, and secure multi-tenant access controls.',
    rubricDimensions: DEFAULT_RUBRIC_DIMENSIONS,
  },
];
