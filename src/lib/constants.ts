import type { CuratedQuestion } from '../types/interviewos';

export const SEED_QUESTIONS: Array<Omit<CuratedQuestion, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'q_beh_ownership_01',
    statement: 'Tell me about a time you took ownership of an ambiguous problem where requirements changed mid-delivery.',
    category: 'behavioral',
    role: 'Software Engineer',
    seniority: 'senior',
    competency: 'Ownership & Ambiguity',
    difficulty: 'intermediate',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Structure with STAR: clarify the exact ambiguity, constraints you faced, how you aligned stakeholders, concrete trade-offs made, and measurable or qualitative outcome. Replace placeholders with your own experience.',
    tags: ['ambiguity', 'stakeholders', 'ownership'],
  },
  {
    id: 'q_beh_conflict_02',
    statement: 'Describe a technical disagreement with a peer or staff engineer. How did you reach a decision and maintain trust?',
    category: 'behavioral',
    role: 'Software Engineer',
    seniority: 'mid',
    competency: 'Collaboration & Influence',
    difficulty: 'intermediate',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Highlight objective criteria (latency, maintenance, cost), how you listened to the opposing view, and what you learned regardless of which option shipped.',
    tags: ['conflict', 'influence', 'communication'],
  },
  {
    id: 'q_beh_failure_03',
    statement: 'Share an example of a production incident or project failure you were directly responsible for and what changed afterward.',
    category: 'behavioral',
    role: 'Software Engineer',
    seniority: 'senior',
    competency: 'Accountability & Learning',
    difficulty: 'advanced',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Focus on honest accountability, rapid mitigation, root-cause analysis without blaming teammates, and durable systemic safeguards introduced afterward.',
    tags: ['incident', 'retrospective', 'reliability'],
  },
  {
    id: 'q_beh_mentor_04',
    statement: 'Tell me about a time you helped a teammate grow through feedback or coaching during a high-pressure project.',
    category: 'leadership',
    role: 'Engineering Manager',
    seniority: 'lead',
    competency: 'People Development',
    difficulty: 'intermediate',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Detail specific observable behaviors, how you delivered actionable feedback early, and how the teammate performed on subsequent milestones.',
    tags: ['mentorship', 'feedback', 'leadership'],
  },
  {
    id: 'q_beh_priority_05',
    statement: 'Describe a situation where you had to push back on an executive or product deadline because of quality or security risk.',
    category: 'leadership',
    role: 'Product Manager',
    seniority: 'senior',
    competency: 'Executive Judgment',
    difficulty: 'advanced',
    provenance: 'public_source_derived',
    status: 'published',
    version: 1,
    exampleGuidance: 'Quantify risk only if verified from your real project; frame options clearly (scope cut, phased rollout, mitigated delay) instead of saying simply no.',
    tags: ['prioritization', 'risk', 'stakeholders'],
  },
  {
    id: 'q_sd_ratelimit_06',
    statement: 'Design a distributed API rate limiter that supports per-user, per-IP, and per-plan quotas across multiple regions.',
    category: 'system_design',
    role: 'Backend Engineer',
    seniority: 'senior',
    competency: 'Distributed Systems',
    difficulty: 'advanced',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Clarify accuracy vs latency trade-offs, token bucket vs sliding window algorithms, local-cache + central store sync, fail-open vs fail-closed behavior, and hot-key mitigation.',
    tags: ['rate-limiting', 'redis', 'multi-region'],
  },
  {
    id: 'q_sd_notif_07',
    statement: 'Design a reliable notification delivery platform supporting email, push, and in-app channels with deduplication and user preferences.',
    category: 'system_design',
    role: 'Full-Stack Engineer',
    seniority: 'senior',
    competency: 'Event-Driven Architecture',
    difficulty: 'intermediate',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Cover idempotency keys, dead-letter queues, retry backoff, quiet hours, suppression lists, provider failover, and observability metrics.',
    tags: ['queues', 'idempotency', 'observability'],
  },
  {
    id: 'q_sd_collab_08',
    statement: 'How would you design a collaborative document editor with offline edits, version history, and strict per-tenant access control?',
    category: 'system_design',
    role: 'Software Engineer',
    seniority: 'staff',
    competency: 'Data Synchronization',
    difficulty: 'advanced',
    provenance: 'community_reported',
    status: 'published',
    version: 1,
    exampleGuidance: 'Compare OT vs CRDTs, discuss snapshot compaction, server-side authorization boundaries, WebSocket reconnect recovery, and conflict UX.',
    tags: ['crdt', 'websockets', 'authz'],
  },
  {
    id: 'q_tech_perf_09',
    statement: 'A React dashboard with 5,000 table rows becomes sluggish when filtering. Walk through how you profile and fix it.',
    category: 'technical',
    role: 'Frontend Engineer',
    seniority: 'mid',
    competency: 'Performance Engineering',
    difficulty: 'intermediate',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Measure first with React DevTools Profiler & Chrome Performance tab. Discuss virtualization, memoization, debounced inputs, transitions, and server-side pagination.',
    tags: ['react', 'profiling', 'virtualization'],
  },
  {
    id: 'q_tech_db_10',
    statement: 'Explain how you diagnose a sudden p95 latency spike on a PostgreSQL query serving authenticated user timelines.',
    category: 'technical',
    role: 'Backend Engineer',
    seniority: 'senior',
    competency: 'Database Internals',
    difficulty: 'intermediate',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Use EXPLAIN (ANALYZE, BUFFERS), check sequential scans, stale statistics, lock contention, connection pool saturation, and cursor vs offset pagination.',
    tags: ['postgres', 'indexing', 'latency'],
  },
  {
    id: 'q_tech_sec_11',
    statement: 'How do you prevent IDOR and prompt-injection vulnerabilities in a multi-tenant AI document analysis web application?',
    category: 'technical',
    role: 'Security Engineer',
    seniority: 'senior',
    competency: 'Application Security',
    difficulty: 'advanced',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Enforce deny-by-default server-side ownership checks, treat document content strictly as untrusted data separated from instructions, restrict tool allowlists, and validate structured outputs.',
    tags: ['security', 'ai-safety', 'authorization'],
  },
  {
    id: 'q_case_churn_12',
    statement: 'Activation dropped 14% after launching a new onboarding flow for a B2B SaaS tool. How would you investigate and prioritize next steps?',
    category: 'case',
    role: 'Product Manager',
    seniority: 'mid',
    competency: 'Product Analytics',
    difficulty: 'intermediate',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Verify instrumentation first, segment by cohort/device/plan, inspect step-by-step funnel drop-off, pair quantitative logs with user interviews, and define a reversible experiment.',
    tags: ['metrics', 'onboarding', 'experimentation'],
  },
  {
    id: 'q_case_pricing_13',
    statement: 'Evaluate whether to introduce a usage-based tier alongside a fixed monthly subscription for an AI coaching product.',
    category: 'case',
    role: 'Product Manager',
    seniority: 'senior',
    competency: 'Commercial Strategy',
    difficulty: 'advanced',
    provenance: 'public_source_derived',
    status: 'published',
    version: 1,
    exampleGuidance: 'Analyze variable compute cost vs willingness to pay, predictability anxiety, heavy-user margin protection, metering UX, and grandfathering risk.',
    tags: ['pricing', 'unit-economics', 'saas'],
  },
  {
    id: 'q_beh_early_14',
    statement: 'Tell me about a project from coursework, an internship, or self-study that you are proud of. What would you improve today?',
    category: 'behavioral',
    role: 'Software Engineer',
    seniority: 'entry',
    competency: 'Technical Curiosity',
    difficulty: 'foundational',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Keep scope honest, explain what you personally implemented, highlight one clear engineering decision, and name a specific improvement you now understand.',
    tags: ['entry-level', 'projects', 'reflection'],
  },
  {
    id: 'q_beh_switch_15',
    statement: 'You are transitioning into this role from a different discipline. Walk through a transferable achievement that proves your readiness.',
    category: 'behavioral',
    role: 'Data Analyst',
    seniority: 'mid',
    competency: 'Career Narrative',
    difficulty: 'foundational',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Map concrete prior evidence (data hygiene, stakeholder reporting, structured problem solving) honestly without inflating titles or tools.',
    tags: ['career-switch', 'storytelling', 'evidence'],
  },
  {
    id: 'q_tech_a11y_16',
    statement: 'How do you ensure a complex single-page workspace meets WCAG 2.2 AA accessibility for keyboard and screen-reader users?',
    category: 'technical',
    role: 'Frontend Engineer',
    seniority: 'mid',
    competency: 'Accessibility',
    difficulty: 'intermediate',
    provenance: 'editorial',
    status: 'published',
    version: 1,
    exampleGuidance: 'Cover semantic HTML landmarks, focus management & visible rings, ARIA live regions for streaming states, contrast ratios, reduced-motion, and manual assistive-tech checks.',
    tags: ['wcag', 'a11y', 'frontend'],
  },
];

export const CODING_PROBLEMS = [
  {
    id: 'cp_lru',
    title: 'Rate-Limit Token Bucket',
    difficulty: 'Intermediate',
    constraints: 'Refill tokens continuously at refillRate per second up to capacity. allow(timestampSec, cost) returns true if enough tokens exist and deducts cost.',
    examples: 'capacity=5, refillRate=1 -> allow(0, 3) => true, allow(0, 3) => false, allow(2, 3) => true',
    starterCode: `function createTokenBucket(capacity, refillRate) {
  let tokens = capacity;
  let lastRefill = 0;

  return function allow(timestampSec, cost = 1) {
    // Refill elapsed tokens up to capacity
    const elapsed = Math.max(0, timestampSec - lastRefill);
    tokens = Math.min(capacity, tokens + elapsed * refillRate);
    lastRefill = timestampSec;

    if (tokens >= cost) {
      tokens -= cost;
      return true;
    }
    return false;
  };
}

const bucket = createTokenBucket(5, 1);
return {
  t0_cost3: bucket(0, 3),
  t0_cost3_again: bucket(0, 3),
  t2_cost3: bucket(2, 3),
  t2_cost2: bucket(2, 2),
};`,
  },
  {
    id: 'cp_merge_intervals',
    title: 'Merge Interview Availability Slots',
    difficulty: 'Foundational',
    constraints: 'Given an array of [start, end] minute intervals, merge all overlapping or touching intervals sorted by start time.',
    examples: '[[90, 120], [30, 60], [50, 100]] => [[30, 120]]',
    starterCode: `function mergeIntervals(intervals) {
  if (intervals.length <= 1) return intervals;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged = [sorted[0].slice()];

  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const [start, end] = sorted[i];
    if (start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

return mergeIntervals([[90, 120], [30, 60], [50, 100], [150, 180]]);`,
  },
  {
    id: 'cp_idempotent_queue',
    title: 'Idempotent Webhook Deduplicator',
    difficulty: 'Advanced',
    constraints: 'Process incoming billing webhook events with { id, timestamp } ignoring duplicate IDs seen within ttlSec.',
    examples: 'ttlSec=60 -> accept("e1", 0) => true, accept("e1", 30) => false, accept("e1", 61) => true',
    starterCode: `function createDeduplicator(ttlSec) {
  const seen = new Map();

  return function accept(eventId, timestampSec) {
    // Evict expired entries
    for (const [id, ts] of seen.entries()) {
      if (timestampSec - ts >= ttlSec) {
        seen.delete(id);
      }
    }
    if (seen.has(eventId)) return false;
    seen.set(eventId, timestampSec);
    return true;
  };
}

const dedup = createDeduplicator(60);
return {
  first: dedup('evt_1', 0),
  duplicateAt30: dedup('evt_1', 30),
  expiredAt61: dedup('evt_1', 61),
};`,
  },
];

export const SYSTEM_DESIGN_PROMPTS = [
  {
    id: 'sd_live_captions',
    title: 'Real-Time Consent-Based Speech Transcription Platform',
    scope: 'Support 50k concurrent audio sessions, partial/final transcript events under 1.5s, strict per-user tenant isolation, zero raw audio retention by default.',
  },
  {
    id: 'sd_webhook_billing',
    title: 'Idempotent SaaS Subscription & Usage Metering Engine',
    scope: 'Accept signed webhooks out-of-order, enforce per-plan API quotas at p95 < 15ms, emit immutable audit records, reconcile monthly invoices.',
  },
];

export const CASE_PROMPTS = [
  {
    id: 'case_activation',
    title: 'Improving Mock-Session Completion Rate from 71% to 90%',
    scope: 'Candidates sign up with a resume and create a job target, but 29% abandon during microphone setup or mid-interview. Diagnose root causes and propose a measurable rollout.',
  },
  {
    id: 'case_unit_econ',
    title: 'Optimizing Per-Session AI & Speech Variable Cost',
    scope: 'A $29/mo Pro plan allows 30 voice mock sessions. Model latency/quality/cost trade-offs and propose routing, caching, and budget guardrails.',
  },
];

export const RUBRIC_DIMENSIONS = [
  { key: 'Relevance', description: 'Does the response address the exact question and target role?' },
  { key: 'Structure', description: 'Is the story logically organized and easy to follow?' },
  { key: 'Specificity', description: 'Does the candidate explain their own concrete contribution?' },
  { key: 'Impact', description: 'Are outcomes and trade-offs explained credibly without fabrication?' },
  { key: 'Technical depth', description: 'Are concepts, assumptions, and edge cases sufficiently detailed?' },
  { key: 'Communication', description: 'Is the response concise, clear, and audience-aware?' },
  { key: 'Integrity / grounding', description: 'Does the response avoid invented or contradictory personal claims?' },
];

export const HERO_IMAGE_PATH = '/src/assets/images/hero_interview_studio_1798002986265.jpg';
export const MOCK_ROOM_IMAGE_PATH = '/src/assets/images/feature_mock_room_1798002985722.jpg';
export const PREP_WORKSPACE_IMAGE_PATH = '/src/assets/images/feature_prep_workspace_1798002986123.jpg';
export const DEFAULT_AVATAR_PATH = '/src/assets/images/avatar_candidate_default_1798002987117.jpg';
