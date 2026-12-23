import { auth } from './firebase';
import type {
  CandidateDecision,
  CandidateEvaluation,
  EnterprisePlanTier,
  EnterpriseRole,
  EnterpriseSnapshot,
  EnterpriseWorkspace,
  HiringPipeline,
  WorkspaceMember,
} from '../types/enterprise';

function makeIdempotencyKey(prefix = 'bill'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`;
}

async function entRequest<T>(
  path: string,
  options: RequestInit = {},
  extraHeaders?: Record<string, string>
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string> | undefined) || {}),
    ...(extraHeaders || {}),
  };

  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // let server reject with 401 if auth required
    }
  }

  const res = await fetch(`/api/v1/enterprise${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Enterprise request failed (${res.status}).`);
  }
  return data as T;
}

export function fetchEnterpriseSnapshot(): Promise<EnterpriseSnapshot> {
  return entRequest<EnterpriseSnapshot>('/snapshot');
}

export function createPipelineApi(payload: {
  title: string;
  department: string;
  seniority: HiringPipeline['seniority'];
  track: HiringPipeline['track'];
  persona: string;
  targetQuestions: number;
  jdSummary: string;
  createdBy?: string;
  rubricDimensions?: HiringPipeline['rubricDimensions'];
  integrityPolicy?: HiringPipeline['integrityPolicy'];
}): Promise<{ pipeline: HiringPipeline }> {
  return entRequest('/pipelines', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updatePipelineStatusApi(
  id: string,
  status: HiringPipeline['status']
): Promise<{ pipeline: HiringPipeline }> {
  return entRequest(`/pipelines/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function deletePipelineApi(id: string): Promise<{ ok: boolean }> {
  return entRequest(`/pipelines/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function lookupInviteApi(code: string): Promise<{
  pipeline: HiringPipeline;
  workspaceName: string;
}> {
  return entRequest(`/invites/${encodeURIComponent(code)}`);
}

export function submitCandidateEvaluationApi(payload: {
  pipelineId: string;
  inviteCode?: string;
  integrityConsented?: true;
  candidateName: string;
  candidateEmail: string;
  durationSeconds: number;
  personaUsed: string;
  overallScore: number;
  rubricScores: CandidateEvaluation['rubricScores'];
  strengths: string[];
  gaps: string[];
  summaryRewrite?: string;
  transcript: CandidateEvaluation['transcript'];
  codeArtifact?: string;
  integrityReport: CandidateEvaluation['integrityReport'];
}): Promise<{ evaluation: CandidateEvaluation }> {
  return entRequest(
    '/candidates/submit',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    payload.inviteCode ? { 'x-invite-code': payload.inviteCode } : undefined
  );
}

export function updateCandidateDecisionApi(
  id: string,
  decision: CandidateDecision
): Promise<{ evaluation: CandidateEvaluation }> {
  return entRequest(`/candidates/${encodeURIComponent(id)}/decision`, {
    method: 'PATCH',
    body: JSON.stringify({ decision }),
  });
}

export function createBillingCheckoutApi(
  tier: EnterprisePlanTier,
  idempotencyKey = makeIdempotencyKey('chk')
): Promise<{
  session: { id: string; tier: EnterprisePlanTier; status: string; idempotencyKey: string };
  billingMode: 'stub' | 'webhook';
  duplicate: boolean;
  message: string;
}> {
  return entRequest(
    '/billing/checkout',
    {
      method: 'POST',
      body: JSON.stringify({ tier }),
    },
    { 'Idempotency-Key': idempotencyKey }
  );
}

export function updatePlanTierApi(
  tier: EnterprisePlanTier,
  actorName: string,
  idempotencyKey = makeIdempotencyKey('plan')
): Promise<{ workspace: EnterpriseWorkspace; duplicate?: boolean; billingMode?: 'stub' | 'webhook' }> {
  return entRequest(
    '/billing/plan',
    {
      method: 'POST',
      body: JSON.stringify({ tier, actorName }),
    },
    { 'Idempotency-Key': idempotencyKey }
  );
}

export function inviteMemberApi(payload: {
  name: string;
  email: string;
  role: EnterpriseRole;
  title: string;
  actorName: string;
}): Promise<{ member: WorkspaceMember }> {
  return entRequest('/workspace/members', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateMemberRoleApi(
  memberId: string,
  role: EnterpriseRole
): Promise<{ member: WorkspaceMember }> {
  return entRequest(`/workspace/members/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export function updateWorkspacePoliciesApi(payload: {
  name?: string;
  billingEmail?: string;
  requireWebcamConsent?: boolean;
  adaptiveVerificationEnabled?: boolean;
}): Promise<{ workspace: EnterpriseWorkspace }> {
  return entRequest('/workspace/policies', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
