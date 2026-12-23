import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import {
  DEFAULT_RUBRIC_DIMENSIONS,
  ENTERPRISE_PLANS,
  type CandidateDecision,
  type CandidateEvaluation,
  type EnterprisePlanTier,
  type EnterpriseRole,
  type EnterpriseSnapshot,
  type EnterpriseWorkspace,
  type HiringPipeline,
  type IntegrityReport,
  type IntegritySignalEvent,
  type WorkspaceMember,
} from '../src/types/enterprise';

import { BOOTSTRAP_ADMIN_EMAIL } from './security';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'enterprise-store.json');

export interface BillingCheckoutRecord {
  id: string;
  tier: EnterprisePlanTier;
  status: 'stub_ready' | 'completed';
  idempotencyKey: string;
  actorEmail: string;
  createdAt: string;
}

interface StoreData {
  workspace: EnterpriseWorkspace;
  pipelines: HiringPipeline[];
  candidates: CandidateEvaluation[];
  processedIdempotencyKeys: string[];
  billingCheckoutSessions: BillingCheckoutRecord[];
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function makeInviteCode(slug: string): string {
  const clean = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 14);
  return `${clean || 'role'}-${crypto.randomBytes(3).toString('hex')}`;
}

function computeStats(data: StoreData): EnterpriseSnapshot['stats'] {
  const completed = data.candidates.filter((c) => c.status === 'completed');
  const avgRubricScore = completed.length
    ? Math.round(completed.reduce((sum, c) => sum + c.overallScore, 0) / completed.length)
    : 0;
  const avgIntegrityScore = completed.length
    ? Math.round(completed.reduce((sum, c) => sum + c.integrityReport.score, 0) / completed.length)
    : 0;
  const reviewQueueCount = completed.filter(
    (c) => c.integrityReport.riskLevel !== 'low' || c.decision === 'review_needed'
  ).length;
  const shortlistedCount = completed.filter(
    (c) => c.decision === 'shortlisted' || c.decision === 'advance'
  ).length;

  return {
    activePipelines: data.pipelines.filter((p) => p.status === 'active').length,
    totalCandidates: data.candidates.length,
    completedInterviews: completed.length,
    avgRubricScore,
    avgIntegrityScore,
    reviewQueueCount,
    shortlistedCount,
    creditsUsed: data.workspace.interviewCreditsUsed,
    creditsLimit: data.workspace.interviewCreditLimit,
    seatsUsed: data.workspace.members.filter((m) => m.active).length,
    seatLimit: data.workspace.seatLimit,
  };
}

function createInitialSeed(): StoreData {
  const now = new Date();
  const iso = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString();
  const renewal = new Date(now.getTime() + 24 * 86_400_000).toISOString().slice(0, 10);

  const fsId = 'pipe_fullstack_01';
  const saId = 'pipe_systems_02';
  const pdId = 'pipe_designer_03';
  const beId = 'pipe_backend_04';

  const workspace: EnterpriseWorkspace = {
    id: 'org_interviewos_ent',
    name: 'InterviewOS Enterprise',
    domain: 'interviewos.talent',
    planTier: 'growth',
    seatLimit: ENTERPRISE_PLANS.growth.seatLimit,
    interviewCreditLimit: ENTERPRISE_PLANS.growth.interviewCreditLimit,
    interviewCreditsUsed: 42,
    renewalDate: renewal,
    billingEmail: 'billing@interviewos.talent',
    requireWebcamConsent: true,
    adaptiveVerificationEnabled: true,
    members: [
      {
        id: 'mem_admin_1',
        name: 'Elena Brooks',
        email: 'elena.brooks@interviewos.talent',
        role: 'admin',
        title: 'VP of Talent Engineering',
        addedAt: iso(45),
        active: true,
      },
      {
        id: 'mem_hm_2',
        name: 'Marcus Chen',
        email: 'marcus.chen@interviewos.talent',
        role: 'hiring_manager',
        title: 'Principal Systems Architect',
        addedAt: iso(38),
        active: true,
      },
      {
        id: 'mem_rec_3',
        name: 'Priya Nair',
        email: 'priya.nair@interviewos.talent',
        role: 'recruiter',
        title: 'Senior Technical Recruiter',
        addedAt: iso(22),
        active: true,
      },
      {
        id: 'mem_rec_4',
        name: 'David Mercer',
        email: 'david.mercer@interviewos.talent',
        role: 'hiring_manager',
        title: 'Director of Product Design',
        addedAt: iso(14),
        active: true,
      },
    ],
    billingAudit: [
      {
        id: 'aud_init_1',
        action: 'PLAN_ACTIVE',
        actorName: 'Elena Brooks',
        detail: 'Growth plan active (20 seats, 250 monthly interview credits).',
        timestamp: iso(30),
      },
      {
        id: 'aud_init_2',
        action: 'INTEGRITY_POLICY_UPDATED',
        actorName: 'Marcus Chen',
        detail: 'Enabled adaptive comprehension probes for large IDE paste bursts.',
        timestamp: iso(12),
      },
    ],
  };

  const pipelines: HiringPipeline[] = [
    {
      id: fsId,
      title: 'Full-Stack Developer',
      department: 'Product Engineering',
      seniority: 'senior',
      track: 'technical',
      persona: 'Systems Architect',
      targetQuestions: 5,
      jdSummary:
        'Lead React/TypeScript frontend architecture, Node.js REST & WebSocket APIs, relational data modeling, authentication, and production performance tuning.',
      inviteCode: 'fullstack-sr-9a4b',
      status: 'active',
      createdBy: 'Elena Brooks',
      createdAt: iso(28),
      rubricDimensions: DEFAULT_RUBRIC_DIMENSIONS,
      integrityPolicy: {
        trackTabFocus: true,
        trackClipboardAndIde: true,
        trackSecondScreen: true,
        optionalWebcamPresence: true,
        adaptiveVerifyOnPaste: true,
      },
    },
    {
      id: saId,
      title: 'Systems Architect',
      department: 'Core Infrastructure',
      seniority: 'staff',
      track: 'system_design',
      persona: 'Systems Architect',
      targetQuestions: 5,
      jdSummary:
        'Design multi-region event-driven systems, high-throughput queues, graceful failover strategies, and tenant isolation controls.',
      inviteCode: 'sysarch-st-4e1c',
      status: 'active',
      createdBy: 'Marcus Chen',
      createdAt: iso(21),
      rubricDimensions: DEFAULT_RUBRIC_DIMENSIONS,
      integrityPolicy: {
        trackTabFocus: true,
        trackClipboardAndIde: true,
        trackSecondScreen: true,
        optionalWebcamPresence: true,
        adaptiveVerifyOnPaste: true,
      },
    },
    {
      id: pdId,
      title: 'Product Designer',
      department: 'Design',
      seniority: 'senior',
      track: 'case',
      persona: 'Hiring Manager',
      targetQuestions: 4,
      jdSummary:
        'Own enterprise SaaS workflow design, interactive prototyping, design system governance, and WCAG AA accessibility reviews.',
      inviteCode: 'designer-sr-7d2f',
      status: 'active',
      createdBy: 'David Mercer',
      createdAt: iso(17),
      rubricDimensions: DEFAULT_RUBRIC_DIMENSIONS,
      integrityPolicy: {
        trackTabFocus: true,
        trackClipboardAndIde: false,
        trackSecondScreen: true,
        optionalWebcamPresence: true,
        adaptiveVerifyOnPaste: false,
      },
    },
    {
      id: beId,
      title: 'Backend Engineer',
      department: 'Platform',
      seniority: 'senior',
      track: 'technical',
      persona: 'Systems Architect',
      targetQuestions: 5,
      jdSummary:
        'Build low-latency distributed APIs, idempotent webhook processors, rate limiters, and PostgreSQL indexing pipelines.',
      inviteCode: 'backend-sr-2c8a',
      status: 'active',
      createdBy: 'Priya Nair',
      createdAt: iso(9),
      rubricDimensions: DEFAULT_RUBRIC_DIMENSIONS,
      integrityPolicy: {
        trackTabFocus: true,
        trackClipboardAndIde: true,
        trackSecondScreen: true,
        optionalWebcamPresence: true,
        adaptiveVerifyOnPaste: true,
      },
    },
  ];

  const candidates: CandidateEvaluation[] = [
    {
      id: 'cand_01',
      pipelineId: fsId,
      pipelineTitle: 'Full-Stack Developer',
      candidateName: 'Maya Lin',
      candidateEmail: 'maya.lin@example.dev',
      status: 'completed',
      decision: 'shortlisted',
      overallScore: 91,
      durationSeconds: 1420,
      submittedAt: iso(1),
      personaUsed: 'Systems Architect',
      rubricScores: [
        { dimension: 'Relevance', score: 5, weight: 15, evidenceQuote: 'Directly scoped auth token refresh, optimistic UI rollback, and p95 latency budgets.', note: 'Sharp alignment with full-stack scope.' },
        { dimension: 'Structure', score: 5, weight: 15, evidenceQuote: 'Laid out client state machine before schema constraints and failure recovery.', note: 'Clean top-down breakdown.' },
        { dimension: 'Specificity', score: 4, weight: 15, evidenceQuote: 'Used composite index (tenant_id, created_at) and React transition boundaries.', note: 'Concrete production details.' },
        { dimension: 'Impact', score: 5, weight: 15, evidenceQuote: 'Reduced checkout API p95 from 840ms to 190ms under 3x peak load.', note: 'Clear, grounded metrics.' },
        { dimension: 'Technical Depth', score: 5, weight: 20, evidenceQuote: 'Identified stale-closure race in WebSocket reconnection and added monotonic sequence IDs.', note: 'Strong systems rigor.' },
        { dimension: 'Communication', score: 4, weight: 10, evidenceQuote: 'Answered follow-up probes directly in under 45 seconds each.', note: 'Concise and collaborative.' },
        { dimension: 'Integrity & Grounding', score: 5, weight: 10, evidenceQuote: 'Typed solution iteratively and explained each edge case unprompted.', note: 'Consistent authentic authorship.' },
      ],
      strengths: [
        'Strong end-to-end debugging intuition across React state and SQL query plans.',
        'Clearly articulated failure modes and rollback strategy before coding.',
      ],
      gaps: ['Could expand on multi-region read-replica lag mitigation during failover.'],
      transcript: [
        { speaker: 'interviewer', text: 'Walk me through how you would prevent duplicate mutations when a flaky client retries a POST request.', timestampSec: 18 },
        { speaker: 'candidate', text: 'I require an Idempotency-Key header generated per user action, persisted atomically with the request hash and status in a unique tenant-scoped table. Retries return the cached result or 409 if the payload differs.', timestampSec: 49 },
        { speaker: 'interviewer', text: 'What happens if the server crashes after committing the domain row but before saving the idempotency response?', timestampSec: 112 },
        { speaker: 'candidate', text: 'Wrap both inserts inside the same database transaction, and drive side-effects like webhooks from a transactional outbox table processed by an idempotent worker.', timestampSec: 146 },
      ],
      codeArtifact: `// Idempotent request handler sketch\nexport async function createOrder(req, db) {\n  const key = req.headers['idempotency-key'];\n  return db.tx(async (tx) => {\n    const existing = await tx.findIdempotency(req.tenantId, key);\n    if (existing) return existing.response;\n    const order = await tx.insertOrder(req.body);\n    await tx.insertOutbox('order.created', order.id);\n    await tx.saveIdempotency(req.tenantId, key, order);\n    return order;\n  });\n}`,
      integrityReport: {
        score: 97,
        riskLevel: 'low',
        consentCapturedAt: iso(1),
        webcamOptedIn: true,
        audioMonitoringEnabled: true,
        summary: 'Highly consistent live session signals. Incremental typing observed in IDE with zero unverified paste bursts and steady single-person presence.',
        reviewerGuidance: 'Ready for final hiring manager calibration — no integrity follow-up required.',
        events: [
          {
            id: 'ev_m1',
            type: 'tab_blur',
            severity: 'low',
            timestampSec: 640,
            occurredAt: iso(1),
            title: 'Brief window focus switch (3s)',
            context: 'Single short focus change midway through the session; immediately returned to interview room.',
            durationSec: 3,
          },
        ],
        counts: {
          tabSwitches: 1,
          pasteBursts: 0,
          codeInjections: 0,
          presenceFlags: 0,
          audioAnomalies: 0,
          verificationProbes: 0,
        },
      },
    },
    {
      id: 'cand_02',
      pipelineId: fsId,
      pipelineTitle: 'Full-Stack Developer',
      candidateName: 'Jordan Vance',
      candidateEmail: 'jordan.vance@example.dev',
      status: 'completed',
      decision: 'review_needed',
      overallScore: 84,
      durationSeconds: 1290,
      submittedAt: iso(2),
      personaUsed: 'Systems Architect',
      rubricScores: [
        { dimension: 'Relevance', score: 4, weight: 15, evidenceQuote: 'Covered API pagination and frontend caching strategies.', note: 'On topic throughout.' },
        { dimension: 'Structure', score: 4, weight: 15, evidenceQuote: 'Organized response into schema, endpoint contract, and UI state.', note: 'Well structured.' },
        { dimension: 'Specificity', score: 4, weight: 15, evidenceQuote: 'Provided cursor-based pagination implementation in TypeScript.', note: 'Solid implementation snippet.' },
        { dimension: 'Impact', score: 4, weight: 15, evidenceQuote: 'Cited lower memory overhead vs offset queries.', note: 'Accurate qualitative impact.' },
        { dimension: 'Technical Depth', score: 4, weight: 20, evidenceQuote: 'Handled tie-breaker sorting after interviewer follow-up.', note: 'Needed probing on duplicate timestamps.' },
        { dimension: 'Communication', score: 4, weight: 10, evidenceQuote: 'Measured tone, though slightly paused before answering probe.', note: 'Adequate clarity.' },
        { dimension: 'Integrity & Grounding', score: 3, weight: 10, evidenceQuote: 'Large code block pasted into IDE; explained core logic but hesitated on edge-case probe.', note: 'Human review recommended.' },
      ],
      strengths: ['Clean cursor pagination abstraction and readable TypeScript style.'],
      gaps: ['Hesitated when explaining how the pasted snippet handles equal `created_at` timestamps.'],
      transcript: [
        { speaker: 'interviewer', text: 'Implement cursor-based pagination in the IDE for a high-churn feed.', timestampSec: 310 },
        { speaker: 'candidate', text: 'Sure, I will put a helper function in the editor now.', timestampSec: 332 },
        { speaker: 'interviewer', text: 'I noticed a complete function appeared quickly — walk me through why line 6 compares both created_at and id, and what happens if a row is deleted between pages?', timestampSec: 398 },
        { speaker: 'candidate', text: 'Right, the tuple comparison keeps ordering deterministic when timestamps match. Deletions just skip that record instead of shifting every row like OFFSET would.', timestampSec: 422 },
      ],
      codeArtifact: `function buildCursorFilter(cursor?: { createdAt: string; id: string }) {\n  if (!cursor) return undefined;\n  return {\n    OR: [\n      { createdAt: { lt: new Date(cursor.createdAt) } },\n      { createdAt: new Date(cursor.createdAt), id: { lt: cursor.id } },\n    ],\n  };\n}`,
      integrityReport: {
        score: 64,
        riskLevel: 'medium',
        consentCapturedAt: iso(2),
        webcamOptedIn: true,
        audioMonitoringEnabled: true,
        summary: 'Multiple focus switches coincided with a 286-character clipboard paste into the IDE. An adaptive verification probe was triggered; candidate explained the tuple tie-breaker accurately after a brief pause.',
        reviewerGuidance: 'Do not auto-reject. Review the 06:08 paste event alongside the live verification reply and consider a 15-minute live pairing follow-up.',
        events: [
          {
            id: 'ev_j1',
            type: 'tab_blur',
            severity: 'medium',
            timestampSec: 344,
            occurredAt: iso(2),
            title: 'Window focus lost (19s)',
            context: 'Switched away from browser during the coding prompt immediately prior to pasting.',
            durationSec: 19,
          },
          {
            id: 'ev_j2',
            type: 'paste_burst',
            severity: 'high',
            timestampSec: 368,
            occurredAt: iso(2),
            title: 'Large IDE paste burst (286 chars)',
            context: 'Non-incremental code block inserted in one clipboard event.',
            snippet: 'function buildCursorFilter(cursor?: { createdAt: string; id: string }) ...',
          },
          {
            id: 'ev_j3',
            type: 'adaptive_verification_asked',
            severity: 'low',
            timestampSec: 398,
            occurredAt: iso(2),
            title: 'Adaptive comprehension probe triggered',
            context: 'AI interviewer asked candidate to justify deterministic tuple ordering and deletion edge case.',
          },
          {
            id: 'ev_j4',
            type: 'second_screen',
            severity: 'low',
            timestampSec: 10,
            occurredAt: iso(2),
            title: 'Extended display detected',
            context: 'Browser reported multi-monitor setup at consent check (common for developers; contextual only).',
          },
        ],
        counts: {
          tabSwitches: 2,
          pasteBursts: 1,
          codeInjections: 1,
          presenceFlags: 0,
          audioAnomalies: 0,
          verificationProbes: 1,
        },
      },
    },
    {
      id: 'cand_03',
      pipelineId: saId,
      pipelineTitle: 'Systems Architect',
      candidateName: 'Priya Deshmukh',
      candidateEmail: 'priya.d@example.dev',
      status: 'completed',
      decision: 'advance',
      overallScore: 93,
      durationSeconds: 1680,
      submittedAt: iso(3),
      personaUsed: 'Systems Architect',
      rubricScores: [
        { dimension: 'Relevance', score: 5, weight: 15, evidenceQuote: 'Quantified write fan-out and SLO error budgets in the opening 2 minutes.', note: 'Executive-grade framing.' },
        { dimension: 'Structure', score: 5, weight: 15, evidenceQuote: 'Separated ingestion, storage, replication, and chaos testing cleanly.', note: 'Exemplary clarity.' },
        { dimension: 'Specificity', score: 5, weight: 15, evidenceQuote: 'Detailed quorum settings and dead-letter replay bounds.', note: 'Deep distributed fluency.' },
        { dimension: 'Impact', score: 4, weight: 15, evidenceQuote: 'Outlined infrastructure cost savings from hot/cold tiering.', note: 'Balanced engineering & FinOps.' },
        { dimension: 'Technical Depth', score: 5, weight: 20, evidenceQuote: 'Correctly analyzed split-brain fencing tokens and clock skew.', note: 'Principal-level bar.' },
        { dimension: 'Communication', score: 5, weight: 10, evidenceQuote: 'Crisp synthesis of trade-offs without over-engineering.', note: 'Outstanding.' },
        { dimension: 'Integrity & Grounding', score: 5, weight: 10, evidenceQuote: 'Continuous presence, natural speech cadence, zero suspicious events.', note: 'Verified authentic session.' },
      ],
      strengths: [
        'Deep mastery of failure-mode engineering and multi-region consistency trade-offs.',
        'Natural, unscripted whiteboarding flow with zero integrity concerns.',
      ],
      gaps: ['Brief coverage of GDPR regional key rotation timing.'],
      transcript: [
        { speaker: 'interviewer', text: 'How do you prevent zombie leaders from corrupting writes during a network partition?', timestampSec: 420 },
        { speaker: 'candidate', text: 'Use monotonically increasing fencing tokens issued by the consensus store, and enforce token checks at the storage layer itself rather than trusting the lease holder.', timestampSec: 455 },
      ],
      integrityReport: {
        score: 99,
        riskLevel: 'low',
        consentCapturedAt: iso(3),
        webcamOptedIn: true,
        audioMonitoringEnabled: true,
        summary: 'Clean authenticity profile. Continuous single-face presence, steady speaking rhythm, and organic whiteboard progression.',
        reviewerGuidance: 'Strong advance recommendation.',
        events: [],
        counts: {
          tabSwitches: 0,
          pasteBursts: 0,
          codeInjections: 0,
          presenceFlags: 0,
          audioAnomalies: 0,
          verificationProbes: 0,
        },
      },
    },
    {
      id: 'cand_04',
      pipelineId: pdId,
      pipelineTitle: 'Product Designer',
      candidateName: 'Sofia Alvarez',
      candidateEmail: 'sofia.a@example.design',
      status: 'completed',
      decision: 'shortlisted',
      overallScore: 88,
      durationSeconds: 1180,
      submittedAt: iso(4),
      personaUsed: 'Hiring Manager',
      rubricScores: [
        { dimension: 'Relevance', score: 5, weight: 15, evidenceQuote: 'Mapped enterprise approval bottlenecks directly to redesigned triage view.', note: 'Strong product sense.' },
        { dimension: 'Structure', score: 4, weight: 15, evidenceQuote: 'Walked through research synthesis, low-fi pivots, and usability metrics.', note: 'Cohesive narrative.' },
        { dimension: 'Specificity', score: 4, weight: 15, evidenceQuote: 'Cited WCAG AA contrast audits and keyboard focus traps fixed.', note: 'High craft bar.' },
        { dimension: 'Impact', score: 5, weight: 15, evidenceQuote: 'Cut reviewer time-to-decision from 9 minutes to 3.4 minutes.', note: 'Compelling outcome.' },
        { dimension: 'Technical Depth', score: 4, weight: 15, evidenceQuote: 'Scoped design tokens cleanly with engineering.', note: 'Pragmatic collaboration.' },
        { dimension: 'Communication', score: 5, weight: 15, evidenceQuote: 'Warm, articulate, and responsive to critique.', note: 'Excellent stakeholder fit.' },
        { dimension: 'Integrity & Grounding', score: 5, weight: 10, evidenceQuote: 'Consistent first-person ownership across follow-ups.', note: 'Clean session.' },
      ],
      strengths: ['Strong accessibility instincts and crisp outcome storytelling.'],
      gaps: ['Share quantitative cohort retention delta post-launch.'],
      transcript: [
        { speaker: 'interviewer', text: 'Tell me about a time you simplified an overly complex enterprise screen.', timestampSec: 45 },
        { speaker: 'candidate', text: 'Our compliance console had 14 nested tabs. I consolidated into 4 decision-first views backed by progressive disclosure and keyboard shortcuts.', timestampSec: 88 },
      ],
      integrityReport: {
        score: 96,
        riskLevel: 'low',
        consentCapturedAt: iso(4),
        webcamOptedIn: false,
        audioMonitoringEnabled: true,
        summary: 'Candidate opted out of webcam presence (audio + focus telemetry only). Zero focus switches or anomalies recorded.',
        reviewerGuidance: 'No integrity concerns; ready for portfolio deep dive.',
        events: [],
        counts: {
          tabSwitches: 0,
          pasteBursts: 0,
          codeInjections: 0,
          presenceFlags: 0,
          audioAnomalies: 0,
          verificationProbes: 0,
        },
      },
    },
    {
      id: 'cand_05',
      pipelineId: beId,
      pipelineTitle: 'Backend Engineer',
      candidateName: 'Marcus Sterling',
      candidateEmail: 'm.sterling@example.dev',
      status: 'completed',
      decision: 'review_needed',
      overallScore: 76,
      durationSeconds: 1120,
      submittedAt: iso(5),
      personaUsed: 'Systems Architect',
      rubricScores: [
        { dimension: 'Relevance', score: 4, weight: 15, evidenceQuote: 'Discussed token bucket rate limiting in Redis.', note: 'Relevant framing.' },
        { dimension: 'Structure', score: 3, weight: 15, evidenceQuote: 'Jumped directly to Lua code before clarifying burst requirements.', note: 'Needs stronger scoping.' },
        { dimension: 'Specificity', score: 4, weight: 15, evidenceQuote: 'Detailed atomic INCR/EXPIRE behavior.', note: 'Good Redis specifics.' },
        { dimension: 'Impact', score: 3, weight: 15, evidenceQuote: 'Limited discussion of latency budget under failover.', note: 'Needs quantification.' },
        { dimension: 'Technical Depth', score: 4, weight: 20, evidenceQuote: 'Handled clock drift once prompted.', note: 'Solid fundamentals.' },
        { dimension: 'Communication', score: 3, weight: 10, evidenceQuote: 'Noticeable background murmur and delayed replies on probes.', note: 'Flagged for human check.' },
        { dimension: 'Integrity & Grounding', score: 2, weight: 10, evidenceQuote: 'Multiple tab switches, absent-face intervals, and large code injection.', note: 'Requires live panel verification.' },
      ],
      strengths: ['Good theoretical grasp of Redis atomic rate limiters.'],
      gaps: ['Needs live, unassisted walkthrough of distributed failover trade-offs.'],
      transcript: [
        { speaker: 'interviewer', text: 'How does your rate limiter behave when Redis fails over mid-window?', timestampSec: 520 },
        { speaker: 'candidate', text: 'We can fall back to fail-open mode locally to avoid blocking healthy traffic while emitting alerts.', timestampSec: 562 },
      ],
      integrityReport: {
        score: 41,
        riskLevel: 'high',
        consentCapturedAt: iso(5),
        webcamOptedIn: true,
        audioMonitoringEnabled: true,
        summary: 'Multiple concurrent integrity flags observed: 4 extended window focus losses, 2 rapid IDE code injections, and brief secondary voice/audio anomalies. Signals are contextual indicators only and require human judgment.',
        reviewerGuidance: 'Recommend a live synchronous technical round with an engineer before advancing.',
        events: [
          {
            id: 'ev_ms1',
            type: 'tab_blur',
            severity: 'high',
            timestampSec: 185,
            occurredAt: iso(5),
            title: 'Extended focus loss (34s)',
            context: 'Browser tab remained hidden while a complex rate-limiter question was active.',
            durationSec: 34,
          },
          {
            id: 'ev_ms2',
            type: 'code_injection',
            severity: 'high',
            timestampSec: 224,
            occurredAt: iso(5),
            title: 'Non-linear code injection (+412 chars / 0.4s)',
            context: 'Full Lua script inserted instantaneously rather than typed incrementally.',
            snippet: 'local current = redis.call("GET", KEYS[1]) ...',
          },
          {
            id: 'ev_ms3',
            type: 'face_absent',
            severity: 'medium',
            timestampSec: 410,
            occurredAt: iso(5),
            title: 'Face absent from frame (12s)',
            context: 'Local webcam detector reported no primary face while audio remained active.',
            durationSec: 12,
          },
          {
            id: 'ev_ms4',
            type: 'audio_anomaly',
            severity: 'medium',
            timestampSec: 530,
            occurredAt: iso(5),
            title: 'Elevated off-mic audio energy spike',
            context: 'Sustained ambient/secondary voice energy spike detected prior to reply.',
          },
        ],
        counts: {
          tabSwitches: 4,
          pasteBursts: 2,
          codeInjections: 2,
          presenceFlags: 2,
          audioAnomalies: 1,
          verificationProbes: 1,
        },
      },
    },
  ];

  return {
    workspace,
    pipelines,
    candidates,
    processedIdempotencyKeys: [],
    billingCheckoutSessions: [],
  };
}

let cachedStore: StoreData | null = null;

function ensureBootstrapAdmin(data: StoreData): boolean {
  const existing = data.workspace.members.find(
    (m) => m.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );
  if (existing) {
    let changed = false;
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      changed = true;
    }
    if (!existing.active) {
      existing.active = true;
      changed = true;
    }
    return changed;
  }
  data.workspace.members.unshift({
    id: 'mem_owner_bootstrap',
    name: 'Workspace Owner',
    email: BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
    role: 'admin',
    title: 'Workspace Owner',
    addedAt: new Date().toISOString(),
    active: true,
  });
  return true;
}

function ensureStoreLoaded(): StoreData {
  if (cachedStore) return cachedStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      if (parsed?.workspace && Array.isArray(parsed.pipelines) && Array.isArray(parsed.candidates)) {
        const loaded: StoreData = {
          workspace: parsed.workspace,
          pipelines: parsed.pipelines,
          candidates: parsed.candidates,
          processedIdempotencyKeys: Array.isArray(parsed.processedIdempotencyKeys)
            ? parsed.processedIdempotencyKeys
            : [],
          billingCheckoutSessions: Array.isArray(parsed.billingCheckoutSessions)
            ? parsed.billingCheckoutSessions
            : [],
        };
        if (ensureBootstrapAdmin(loaded)) {
          persistStore(loaded);
        }
        cachedStore = loaded;
        return cachedStore;
      }
    }
  } catch (err) {
    console.error('[enterprise-store] Failed to read persisted store, regenerating seed:', err);
  }
  const seeded = createInitialSeed();
  ensureBootstrapAdmin(seeded);
  cachedStore = seeded;
  persistStore(cachedStore);
  return cachedStore;
}

function persistStore(data: StoreData): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('[enterprise-store] Failed to persist store:', err);
  }
}

export function getBillingMode(): 'stub' | 'webhook' {
  return process.env.BILLING_MODE === 'webhook' ? 'webhook' : 'stub';
}

export function resolveMemberRole(email: string): EnterpriseRole {
  const clean = email.trim().toLowerCase();
  if (!clean) return 'candidate';
  if (clean === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) return 'admin';
  const data = ensureStoreLoaded();
  const member = data.workspace.members.find((m) => m.active && m.email.toLowerCase() === clean);
  return member ? member.role : 'candidate';
}

export function getEnterpriseSnapshot(): EnterpriseSnapshot {
  const data = ensureStoreLoaded();
  const sortedCandidates = [...data.candidates].sort((a, b) => {
    if (b.overallScore !== a.overallScore) return b.overallScore - a.overallScore;
    return b.integrityReport.score - a.integrityReport.score;
  });
  return {
    workspace: data.workspace,
    pipelines: data.pipelines,
    candidates: sortedCandidates,
    stats: computeStats(data),
    billingMode: getBillingMode(),
  };
}

export const CreatePipelineSchema = z.object({
  title: z.string().min(2).max(120),
  department: z.string().min(2).max(80).default('Engineering'),
  seniority: z.enum(['entry', 'mid', 'senior', 'staff', 'lead', 'executive']).default('senior'),
  track: z.enum(['behavioral', 'technical', 'system_design', 'case', 'leadership', 'mixed']).default('technical'),
  persona: z.string().min(2).max(80).default('Systems Architect'),
  targetQuestions: z.number().int().min(2).max(10).default(5),
  jdSummary: z.string().min(10).max(6000),
  createdBy: z.string().max(120).optional(),
  rubricDimensions: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        label: z.string().min(2).max(60),
        description: z.string().max(240),
        weight: z.number().min(0).max(100),
      })
    )
    .min(3)
    .max(7)
    .optional(),
  integrityPolicy: z
    .object({
      trackTabFocus: z.boolean().default(true),
      trackClipboardAndIde: z.boolean().default(true),
      trackSecondScreen: z.boolean().default(true),
      optionalWebcamPresence: z.boolean().default(true),
      adaptiveVerifyOnPaste: z.boolean().default(true),
    })
    .optional(),
});

export function createPipeline(input: z.infer<typeof CreatePipelineSchema>): HiringPipeline {
  const data = ensureStoreLoaded();
  const pipeline: HiringPipeline = {
    id: makeId('pipe'),
    title: input.title.trim(),
    department: input.department.trim(),
    seniority: input.seniority,
    track: input.track,
    persona: input.persona,
    targetQuestions: input.targetQuestions,
    jdSummary: input.jdSummary.trim(),
    inviteCode: makeInviteCode(input.title),
    status: 'active',
    createdBy: input.createdBy?.trim() || 'Workspace Admin',
    createdAt: new Date().toISOString(),
    rubricDimensions: input.rubricDimensions?.length ? input.rubricDimensions : DEFAULT_RUBRIC_DIMENSIONS,
    integrityPolicy: input.integrityPolicy || {
      trackTabFocus: true,
      trackClipboardAndIde: true,
      trackSecondScreen: true,
      optionalWebcamPresence: true,
      adaptiveVerifyOnPaste: true,
    },
  };
  data.pipelines.unshift(pipeline);
  persistStore(data);
  return pipeline;
}

export function updatePipelineStatus(id: string, status: HiringPipeline['status']): HiringPipeline | null {
  const data = ensureStoreLoaded();
  const target = data.pipelines.find((p) => p.id === id);
  if (!target) return null;
  target.status = status;
  persistStore(data);
  return target;
}

export function deletePipelineById(id: string): boolean {
  const data = ensureStoreLoaded();
  const idx = data.pipelines.findIndex((p) => p.id === id);
  if (idx === -1) return false;
  data.pipelines.splice(idx, 1);
  persistStore(data);
  return true;
}

export function findPipelineByInviteCode(code: string): {
  pipeline: HiringPipeline;
  workspaceName: string;
} | null {
  const data = ensureStoreLoaded();
  const clean = code.trim().toLowerCase();
  const pipeline = data.pipelines.find((p) => p.inviteCode.toLowerCase() === clean && p.status === 'active');
  if (!pipeline) return null;
  return { pipeline, workspaceName: data.workspace.name };
}

export const SubmitCandidateSchema = z.object({
  pipelineId: z.string().min(2).max(80),
  inviteCode: z.string().min(3).max(80).optional(),
  integrityConsented: z.literal(true).optional(),
  candidateName: z.string().min(1).max(120),
  candidateEmail: z.string().email().max(160),
  durationSeconds: z.number().int().min(0).max(14_400).default(0),
  personaUsed: z.string().max(80).default('Systems Architect'),
  overallScore: z.number().min(0).max(100),
  rubricScores: z
    .array(
      z.object({
        dimension: z.string().max(80),
        score: z.number().min(1).max(5),
        weight: z.number().min(0).max(100).default(14),
        evidenceQuote: z.string().max(600),
        note: z.string().max(400),
      })
    )
    .max(10),
  strengths: z.array(z.string().max(300)).max(8).default([]),
  gaps: z.array(z.string().max(300)).max(8).default([]),
  summaryRewrite: z.string().max(2000).optional(),
  transcript: z
    .array(
      z.object({
        speaker: z.enum(['interviewer', 'candidate', 'coach']),
        text: z.string().max(4000),
        timestampSec: z.number().min(0).max(14_400),
      })
    )
    .max(120)
    .default([]),
  codeArtifact: z.string().max(12_000).optional(),
  integrityReport: z.object({
    score: z.number().min(0).max(100),
    riskLevel: z.enum(['low', 'medium', 'high']),
    consentCapturedAt: z.string().max(60),
    webcamOptedIn: z.boolean(),
    audioMonitoringEnabled: z.boolean(),
    summary: z.string().max(1200),
    reviewerGuidance: z.string().max(600),
    events: z
      .array(
        z.object({
          id: z.string().max(60),
          type: z.enum([
            'tab_blur',
            'window_focus_loss',
            'paste_burst',
            'code_injection',
            'face_absent',
            'multi_face',
            'second_screen',
            'audio_anomaly',
            'adaptive_verification_asked',
            'presence_check_unavailable',
          ]),
          severity: z.enum(['low', 'medium', 'high']),
          timestampSec: z.number().min(0).max(14_400),
          occurredAt: z.string().max(60),
          title: z.string().max(140),
          context: z.string().max(400),
          durationSec: z.number().min(0).max(3600).optional(),
          snippet: z.string().max(240).optional(),
        })
      )
      .max(100)
      .default([]),
    counts: z.object({
      tabSwitches: z.number().int().min(0).max(500),
      pasteBursts: z.number().int().min(0).max(500),
      codeInjections: z.number().int().min(0).max(500),
      presenceFlags: z.number().int().min(0).max(500),
      audioAnomalies: z.number().int().min(0).max(500),
      verificationProbes: z.number().int().min(0).max(100),
    }),
  }),
});

export function recordCandidateEvaluation(
  input: z.infer<typeof SubmitCandidateSchema>,
  options?: { requireActiveInvite?: boolean }
): { ok: true; evaluation: CandidateEvaluation } | { ok: false; code: string; message: string; status: number } {
  const data = ensureStoreLoaded();

  const pipeline = options?.requireActiveInvite
    ? data.pipelines.find(
        (p) =>
          p.status === 'active' &&
          p.id === input.pipelineId &&
          input.inviteCode &&
          p.inviteCode.toLowerCase() === input.inviteCode.trim().toLowerCase()
      )
    : data.pipelines.find((p) => p.id === input.pipelineId);

  if (!pipeline) {
    return {
      ok: false,
      status: options?.requireActiveInvite ? 403 : 404,
      code: options?.requireActiveInvite ? 'INVALID_INVITE' : 'PIPELINE_NOT_FOUND',
      message: options?.requireActiveInvite
        ? 'Active interview invite code does not match this pipeline.'
        : 'Target hiring pipeline was not found.',
    };
  }

  // Server-verifiable consent gate: require valid consentCapturedAt timestamp
  const consentDate = new Date(input.integrityReport.consentCapturedAt);
  if (
    !Number.isFinite(consentDate.getTime()) ||
    Math.abs(Date.now() - consentDate.getTime()) > 24 * 60 * 60 * 1000
  ) {
    return {
      ok: false,
      status: 403,
      code: 'CONSENT_INVALID',
      message: 'A valid, recent session consent timestamp is required to submit an integrity report.',
    };
  }

  // Enforce webcam opt-out: strip any presence flags if candidate did not opt in to webcam checks
  const webcamOptedIn = Boolean(input.integrityReport.webcamOptedIn);
  const sanitizedEvents = webcamOptedIn
    ? input.integrityReport.events
    : input.integrityReport.events.filter((e) => e.type !== 'face_absent' && e.type !== 'multi_face');
  const sanitizedCounts = {
    ...input.integrityReport.counts,
    presenceFlags: webcamOptedIn ? input.integrityReport.counts.presenceFlags : 0,
  };

  // Recompute rubric consistency server-side
  const serverOverallScore = input.rubricScores.length
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            (input.rubricScores.reduce((sum, r) => sum + r.score, 0) / input.rubricScores.length) * 20
          )
        )
      )
    : Math.max(0, Math.min(100, Math.round(input.overallScore)));

  const decision: CandidateDecision =
    input.integrityReport.riskLevel === 'high' || input.integrityReport.riskLevel === 'medium'
      ? 'review_needed'
      : serverOverallScore >= 85
      ? 'shortlisted'
      : 'pending';

  const evaluation: CandidateEvaluation = {
    id: makeId('cand'),
    pipelineId: pipeline.id,
    pipelineTitle: pipeline.title,
    candidateName: input.candidateName.trim(),
    candidateEmail: input.candidateEmail.trim().toLowerCase(),
    status: 'completed',
    decision,
    overallScore: serverOverallScore,
    durationSeconds: input.durationSeconds,
    submittedAt: new Date().toISOString(),
    personaUsed: input.personaUsed,
    rubricScores: input.rubricScores,
    strengths: input.strengths,
    gaps: input.gaps,
    summaryRewrite: input.summaryRewrite,
    transcript: input.transcript,
    codeArtifact: input.codeArtifact,
    integrityReport: {
      ...input.integrityReport,
      webcamOptedIn,
      events: sanitizedEvents,
      counts: sanitizedCounts,
    } as IntegrityReport & { events: IntegritySignalEvent[] },
  };

  data.candidates.unshift(evaluation);
  data.workspace.interviewCreditsUsed = Math.min(
    data.workspace.interviewCreditLimit,
    data.workspace.interviewCreditsUsed + 1
  );
  persistStore(data);
  return { ok: true, evaluation };
}

export function updateCandidateDecision(
  candidateId: string,
  decision: CandidateDecision
): CandidateEvaluation | null {
  const data = ensureStoreLoaded();
  const cand = data.candidates.find((c) => c.id === candidateId);
  if (!cand) return null;
  cand.decision = decision;
  persistStore(data);
  return cand;
}

export function createBillingCheckoutSession(params: {
  tier: EnterprisePlanTier;
  actorEmail: string;
  idempotencyKey: string;
}): { session: BillingCheckoutRecord; duplicate: boolean } {
  const data = ensureStoreLoaded();
  const existing = data.billingCheckoutSessions.find(
    (s) => s.idempotencyKey === params.idempotencyKey
  );
  if (existing) {
    return { session: existing, duplicate: true };
  }
  const session: BillingCheckoutRecord = {
    id: makeId('chk'),
    tier: params.tier,
    status: getBillingMode() === 'stub' ? 'stub_ready' : 'completed',
    idempotencyKey: params.idempotencyKey,
    actorEmail: params.actorEmail,
    createdAt: new Date().toISOString(),
  };
  data.billingCheckoutSessions.unshift(session);
  data.billingCheckoutSessions = data.billingCheckoutSessions.slice(0, 100);
  persistStore(data);
  return { session, duplicate: false };
}

export function changeWorkspacePlan(
  tier: EnterprisePlanTier,
  actorName: string,
  options?: { idempotencyKey?: string; source?: 'stub' | 'webhook' }
): { workspace: EnterpriseWorkspace; duplicate: boolean } {
  const data = ensureStoreLoaded();
  const idemKey = options?.idempotencyKey?.trim();
  if (idemKey && data.processedIdempotencyKeys.includes(idemKey)) {
    return { workspace: data.workspace, duplicate: true };
  }
  const plan = ENTERPRISE_PLANS[tier];
  const source = options?.source || 'stub';
  data.workspace.planTier = tier;
  data.workspace.seatLimit = plan.seatLimit;
  data.workspace.interviewCreditLimit = plan.interviewCreditLimit;
  data.workspace.billingAudit.unshift({
    id: makeId('aud'),
    action: source === 'webhook' ? 'PLAN_UPDATED_WEBHOOK' : 'PLAN_UPDATED_STUB',
    actorName: actorName.trim() || 'Workspace Admin',
    detail: `Transitioned subscription tier to ${plan.label} (${plan.seatLimit} seats, ${plan.interviewCreditLimit} credits/mo) via ${source}${idemKey ? ` [key:${idemKey.slice(0, 16)}]` : ''}.`,
    timestamp: new Date().toISOString(),
  });
  data.workspace.billingAudit = data.workspace.billingAudit.slice(0, 200);
  if (idemKey) {
    data.processedIdempotencyKeys.unshift(idemKey);
    data.processedIdempotencyKeys = data.processedIdempotencyKeys.slice(0, 500);
  }
  persistStore(data);
  return { workspace: data.workspace, duplicate: false };
}

export function addWorkspaceMember(input: {
  name: string;
  email: string;
  role: EnterpriseRole;
  title: string;
  actorName: string;
}): WorkspaceMember {
  const data = ensureStoreLoaded();
  const existing = data.workspace.members.find(
    (m) => m.email.toLowerCase() === input.email.trim().toLowerCase()
  );
  if (existing) {
    existing.role = input.role;
    existing.name = input.name.trim();
    existing.title = input.title.trim();
    existing.active = true;
    persistStore(data);
    return existing;
  }
  const member: WorkspaceMember = {
    id: makeId('mem'),
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    role: input.role,
    title: input.title.trim() || 'Hiring Team Member',
    addedAt: new Date().toISOString(),
    active: true,
  };
  data.workspace.members.push(member);
  data.workspace.billingAudit.unshift({
    id: makeId('aud'),
    action: 'MEMBER_INVITED',
    actorName: input.actorName || 'Workspace Admin',
    detail: `Granted ${input.role.replace('_', ' ')} access to ${member.email}.`,
    timestamp: new Date().toISOString(),
  });
  persistStore(data);
  return member;
}

export function updateMemberRole(memberId: string, role: EnterpriseRole): WorkspaceMember | null {
  const data = ensureStoreLoaded();
  const m = data.workspace.members.find((item) => item.id === memberId);
  if (!m) return null;
  if (m.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() && role !== 'admin') {
    return m;
  }
  m.role = role;
  persistStore(data);
  return m;
}

export function updateWorkspacePolicies(updates: {
  name?: string;
  billingEmail?: string;
  requireWebcamConsent?: boolean;
  adaptiveVerificationEnabled?: boolean;
}): EnterpriseWorkspace {
  const data = ensureStoreLoaded();
  if (typeof updates.name === 'string' && updates.name.trim()) {
    data.workspace.name = updates.name.trim().slice(0, 120);
  }
  if (typeof updates.billingEmail === 'string' && updates.billingEmail.trim()) {
    data.workspace.billingEmail = updates.billingEmail.trim().slice(0, 160);
  }
  if (typeof updates.requireWebcamConsent === 'boolean') {
    data.workspace.requireWebcamConsent = updates.requireWebcamConsent;
  }
  if (typeof updates.adaptiveVerificationEnabled === 'boolean') {
    data.workspace.adaptiveVerificationEnabled = updates.adaptiveVerificationEnabled;
  }
  persistStore(data);
  return data.workspace;
}
