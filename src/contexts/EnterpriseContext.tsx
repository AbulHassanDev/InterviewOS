import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createPipelineApi,
  deletePipelineApi,
  fetchEnterpriseSnapshot,
  inviteMemberApi,
  submitCandidateEvaluationApi,
  updateCandidateDecisionApi,
  updateMemberRoleApi,
  updatePipelineStatusApi,
  updatePlanTierApi,
  updateWorkspacePoliciesApi,
} from '../lib/enterpriseApi';
import type {
  CandidateDecision,
  CandidateEvaluation,
  EnterpriseOverviewStats,
  EnterprisePlanTier,
  EnterpriseRole,
  EnterpriseWorkspace,
  HiringPipeline,
} from '../types/enterprise';

interface EnterpriseContextValue {
  workspace: EnterpriseWorkspace | null;
  pipelines: HiringPipeline[];
  candidates: CandidateEvaluation[];
  stats: EnterpriseOverviewStats | null;
  activeRole: EnterpriseRole;
  setActiveRole: (role: EnterpriseRole) => void;
  selectedPipelineId: string | null;
  setSelectedPipelineId: (id: string | null) => void;
  loading: boolean;
  error: string | null;
  refreshEnterprise: () => Promise<void>;
  createPipeline: Parameters<typeof createPipelineApi>[0] extends infer P
    ? (payload: P) => Promise<HiringPipeline>
    : never;
  setPipelineStatus: (id: string, status: HiringPipeline['status']) => Promise<void>;
  removePipeline: (id: string) => Promise<void>;
  setCandidateDecision: (id: string, decision: CandidateDecision) => Promise<void>;
  submitEvaluation: (
    payload: Parameters<typeof submitCandidateEvaluationApi>[0]
  ) => Promise<CandidateEvaluation>;
  changePlanTier: (tier: EnterprisePlanTier, actorName: string) => Promise<void>;
  inviteMember: (payload: Parameters<typeof inviteMemberApi>[0]) => Promise<void>;
  setMemberRole: (memberId: string, role: EnterpriseRole) => Promise<void>;
  patchPolicies: (payload: Parameters<typeof updateWorkspacePoliciesApi>[0]) => Promise<void>;
  canManagePipelines: boolean;
  canManageBilling: boolean;
  canReviewCandidates: boolean;
}

const EnterpriseContext = createContext<EnterpriseContextValue | null>(null);

export function EnterpriseProvider({ children }: { children: React.ReactNode }) {
  const [workspace, setWorkspace] = useState<EnterpriseWorkspace | null>(null);
  const [pipelines, setPipelines] = useState<HiringPipeline[]>([]);
  const [candidates, setCandidates] = useState<CandidateEvaluation[]>([]);
  const [stats, setStats] = useState<EnterpriseOverviewStats | null>(null);
  const [activeRole, setActiveRole] = useState<EnterpriseRole>('admin');
  const [selectedPipelineId, setSelectedPipelineId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshEnterprise = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const snap = await fetchEnterpriseSnapshot();
      setWorkspace(snap.workspace);
      setPipelines(snap.pipelines);
      setCandidates(snap.candidates);
      setStats(snap.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load enterprise workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshEnterprise();
  }, [refreshEnterprise]);

  const createPipeline = useCallback(
    async (payload: Parameters<typeof createPipelineApi>[0]) => {
      const res = await createPipelineApi(payload);
      await refreshEnterprise();
      return res.pipeline;
    },
    [refreshEnterprise]
  );

  const setPipelineStatus = useCallback(
    async (id: string, status: HiringPipeline['status']) => {
      await updatePipelineStatusApi(id, status);
      await refreshEnterprise();
    },
    [refreshEnterprise]
  );

  const removePipeline = useCallback(
    async (id: string) => {
      await deletePipelineApi(id);
      await refreshEnterprise();
    },
    [refreshEnterprise]
  );

  const setCandidateDecision = useCallback(
    async (id: string, decision: CandidateDecision) => {
      await updateCandidateDecisionApi(id, decision);
      await refreshEnterprise();
    },
    [refreshEnterprise]
  );

  const submitEvaluation = useCallback(
    async (payload: Parameters<typeof submitCandidateEvaluationApi>[0]) => {
      const res = await submitCandidateEvaluationApi(payload);
      await refreshEnterprise();
      return res.evaluation;
    },
    [refreshEnterprise]
  );

  const changePlanTier = useCallback(
    async (tier: EnterprisePlanTier, actorName: string) => {
      await updatePlanTierApi(tier, actorName);
      await refreshEnterprise();
    },
    [refreshEnterprise]
  );

  const inviteMember = useCallback(
    async (payload: Parameters<typeof inviteMemberApi>[0]) => {
      await inviteMemberApi(payload);
      await refreshEnterprise();
    },
    [refreshEnterprise]
  );

  const setMemberRole = useCallback(
    async (memberId: string, role: EnterpriseRole) => {
      await updateMemberRoleApi(memberId, role);
      await refreshEnterprise();
    },
    [refreshEnterprise]
  );

  const patchPolicies = useCallback(
    async (payload: Parameters<typeof updateWorkspacePoliciesApi>[0]) => {
      await updateWorkspacePoliciesApi(payload);
      await refreshEnterprise();
    },
    [refreshEnterprise]
  );

  const canManagePipelines = activeRole === 'admin' || activeRole === 'hiring_manager' || activeRole === 'recruiter';
  const canManageBilling = activeRole === 'admin';
  const canReviewCandidates = activeRole !== 'candidate';

  return (
    <EnterpriseContext.Provider
      value={{
        workspace,
        pipelines,
        candidates,
        stats,
        activeRole,
        setActiveRole,
        selectedPipelineId,
        setSelectedPipelineId,
        loading,
        error,
        refreshEnterprise,
        createPipeline,
        setPipelineStatus,
        removePipeline,
        setCandidateDecision,
        submitEvaluation,
        changePlanTier,
        inviteMember,
        setMemberRole,
        patchPolicies,
        canManagePipelines,
        canManageBilling,
        canReviewCandidates,
      }}
    >
      {children}
    </EnterpriseContext.Provider>
  );
}

export function useEnterprise() {
  const ctx = useContext(EnterpriseContext);
  if (!ctx) throw new Error('useEnterprise must be used inside EnterpriseProvider');
  return ctx;
}
