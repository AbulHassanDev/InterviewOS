import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { useEnterprise } from '../../contexts/EnterpriseContext';
import { AnimatedNumber, EASE_EDITORIAL } from '../MotionPrimitives';
import { FluidVoiceOrb } from '../interviewer/FluidVoiceOrb';
import { PERSONA_LIST, resolvePersonaConfig } from '../interviewer/personas';

function riskTextColor(risk: 'low' | 'medium' | 'high') {
  if (risk === 'high') return 'text-[#991B1B]';
  if (risk === 'medium') return 'text-[#92400E]';
  return 'text-[#166534]';
}

export function DashboardView() {
  const { profile, preferredPersona, setPreferredPersona, setActiveView, notify } = useApp();
  const { workspace, pipelines, candidates, stats, setSelectedPipelineId } = useEnterprise();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const selectedPersona = resolvePersonaConfig(preferredPersona);
  const activePipelines = pipelines.filter((p) => p.status === 'active');

  const handleCopyInvite = async (code: string) => {
    const url = `${window.location.origin}/?invite=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      notify('Candidate interview link copied.', 'success');
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      notify(url, 'info');
    }
  };

  return (
    <div className="space-y-9">
      {/* Executive Masthead */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E8EAED]">
        <div>
          <p className="text-xs font-medium text-[#5F6368]">
            {workspace?.name || 'InterviewOS Enterprise'}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#121317]">
            Executive Overview
          </h1>
          <p className="mt-1.5 text-sm text-[#5F6368] max-w-2xl">
            Structured technical interviews, calibrated 7-dimension scorecards, and consent-gated authenticity evaluation.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView('targets')}
            className="px-4 py-2 text-xs font-semibold text-[#121317] bg-white border border-[#DADCE0] rounded-lg hover:border-[#121317]/30 transition-colors whitespace-nowrap"
          >
            New pipeline
          </button>
          <button
            type="button"
            onClick={() => setActiveView('history')}
            className="px-4 py-2 text-xs font-semibold text-[#F8F9FA] bg-[#121317] rounded-lg hover:bg-[#2A2C32] transition-colors whitespace-nowrap"
          >
            Review shortlist
          </button>
        </div>
      </div>

      {/* Private Boardroom Live Interview Launcher */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
        className="rounded-2xl bg-white border border-[#E8EAED] p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-editorial"
      >
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[#121317]">
              Live Interview Studio
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-[#121317]">
              Conduct a calibrated session with {selectedPersona.interviewerName}
            </h2>
            <p className="text-sm text-[#5F6368] leading-relaxed max-w-xl">
              Full-duplex voice interviews tailored to your hiring pipeline. Every session pairs a 7-dimension evidence rubric with fair, adaptive comprehension checks.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {PERSONA_LIST.map((p) => {
              const selected = selectedPersona.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreferredPersona(p.label)}
                  className={`px-3 py-2 rounded-lg border text-left flex items-center gap-2 transition-colors ${
                    selected
                      ? 'bg-[#121317] border-[#121317] text-[#F8F9FA]'
                      : 'bg-[#F8F9FA] border-[#E8EAED] text-[#121317] hover:border-[#121317]/25'
                  }`}
                >
                  {!brokenImages[p.id] ? (
                    <img
                      src={p.portraitUrl}
                      alt={p.interviewerName}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenImages((prev) => ({ ...prev, [p.id]: true }))}
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                      style={{ objectPosition: p.portraitPosition }}
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#F1F3F4] text-[#121317] text-[10px] font-semibold flex items-center justify-center shrink-0">
                      {p.initials}
                    </span>
                  )}
                  <span className="text-xs font-medium whitespace-nowrap">{p.interviewerName}</span>
                  {selected && <Check className="w-3.5 h-3.5 opacity-80 shrink-0" />}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setActiveView('mock')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#121317] hover:bg-[#2A2C32] text-[#F8F9FA] text-sm font-medium transition-colors whitespace-nowrap"
            >
              <span>Launch interview studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveView('billing')}
              className="px-4 py-2.5 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F8F9FA] text-[#121317] text-xs font-semibold whitespace-nowrap"
            >
              Workspace & seats
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col items-center justify-center">
          <FluidVoiceOrb state="speaking" tone="light" reducedMotion={profile?.reducedMotion} size="hero" />
          <p className="text-xs text-[#5F6368] -mt-3">
            {selectedPersona.label} · {selectedPersona.subtitle}
          </p>
        </div>
      </motion.section>

      {/* Hairline Key Metrics Ledger */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E8EAED] rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#E8EAED] overflow-hidden shadow-editorial">
        <div className="p-6">
          <p className="text-xs text-[#5F6368]">Active pipelines</p>
          <p className="mt-2 font-mono text-3xl font-medium text-[#121317] tabular-nums">
            <AnimatedNumber value={stats?.activePipelines ?? 0} />
          </p>
          <p className="mt-1.5 text-xs text-[#5F6368]">{pipelines.length} configured roles</p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#5F6368]">Candidates screened</p>
          <p className="mt-2 font-mono text-3xl font-medium text-[#121317] tabular-nums">
            <AnimatedNumber value={stats?.completedInterviews ?? 0} />
          </p>
          <p className="mt-1.5 text-xs text-[#5F6368]">
            {stats?.shortlistedCount ?? 0} shortlisted or advancing
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#5F6368]">Integrity review queue</p>
          <p className="mt-2 font-mono text-3xl font-medium text-[#121317] tabular-nums">
            <AnimatedNumber value={stats?.reviewQueueCount ?? 0} />
          </p>
          <p className="mt-1.5 text-xs text-[#5F6368]">
            Mean score {stats?.avgIntegrityScore ?? 0}/100
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#5F6368]">Average rubric score</p>
          <p className="mt-2 font-mono text-3xl font-medium text-[#121317] tabular-nums">
            <AnimatedNumber value={stats?.avgRubricScore ?? 0} suffix="/100" />
          </p>
          <p className="mt-1.5 text-xs text-[#5F6368] tabular-nums">
            {stats?.creditsUsed ?? 0}/{stats?.creditsLimit ?? 0} credits used
          </p>
        </div>
      </section>

      {/* Active Role Pipelines Ledger */}
      <section className="bg-white border border-[#E8EAED] rounded-2xl overflow-hidden shadow-editorial">
        <div className="px-6 py-4 border-b border-[#E8EAED] flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-medium text-[#121317]">Active hiring pipelines</h2>
          <button
            type="button"
            onClick={() => setActiveView('targets')}
            className="text-xs font-semibold text-[#121317] hover:underline whitespace-nowrap"
          >
            Manage all
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F1F3F4] text-xs font-medium text-[#5F6368] bg-[#F8F9FA]">
                <th className="py-3 px-6">Role & department</th>
                <th className="py-3 px-4">Track</th>
                <th className="py-3 px-4 text-right">Candidates</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F4] text-sm">
              {activePipelines.slice(0, 5).map((p) => {
                const count = candidates.filter((c) => c.pipelineId === p.id).length;
                return (
                  <tr key={p.id} className="hover:bg-[#F8F9FA] transition-colors">
                    <td className="py-4 px-6">
                      <p className="font-semibold text-[#121317]">{p.title}</p>
                      <p className="text-xs text-[#5F6368]">
                        {p.department} · {p.seniority}
                      </p>
                    </td>
                    <td className="py-4 px-4 text-xs text-[#5F6368] capitalize">
                      {p.track.replace('_', ' ')}
                    </td>
                    <td className="py-4 px-4 text-right font-mono text-xs text-[#121317] tabular-nums">
                      {count}
                    </td>
                    <td className="py-4 px-6 text-right space-x-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite(p.inviteCode)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#5F6368] hover:text-[#121317]"
                      >
                        {copiedCode === p.inviteCode ? (
                          <Check className="w-3.5 h-3.5 text-[#121317]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedCode === p.inviteCode ? 'Copied' : 'Copy invite'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPipelineId(p.id);
                          setActiveView('mock');
                        }}
                        className="text-xs font-semibold text-[#121317] hover:underline"
                      >
                        Preview
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Ranked Shortlist Ledger (Zero Static Pill Badges) */}
      <section className="bg-white border border-[#E8EAED] rounded-2xl overflow-hidden shadow-editorial">
        <div className="px-6 py-4 border-b border-[#E8EAED] flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-medium text-[#121317]">Candidate shortlist</h2>
          <button
            type="button"
            onClick={() => setActiveView('history')}
            className="text-xs font-semibold text-[#121317] hover:underline whitespace-nowrap"
          >
            Inspect reports
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F1F3F4] text-xs font-medium text-[#5F6368] bg-[#F8F9FA]">
                <th className="py-3 px-6">Candidate</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4 text-right">Rubric</th>
                <th className="py-3 px-4 text-right">Integrity</th>
                <th className="py-3 px-6 text-right">Assessment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F4] text-sm">
              {candidates.slice(0, 5).map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setActiveView('history')}
                  className="hover:bg-[#F8F9FA] transition-colors cursor-pointer"
                >
                  <td className="py-4 px-6">
                    <p className="font-semibold text-[#121317]">{c.candidateName}</p>
                    <p className="text-xs text-[#5F6368]">{c.candidateEmail}</p>
                  </td>
                  <td className="py-4 px-4 text-xs text-[#5F6368]">{c.pipelineTitle}</td>
                  <td className="py-4 px-4 text-right font-mono text-xs font-semibold text-[#121317] tabular-nums">
                    {c.overallScore}/100
                  </td>
                  <td className="py-4 px-4 text-right font-mono text-xs text-[#5F6368] tabular-nums">
                    {c.integrityReport.score}/100
                  </td>
                  <td className={`py-4 px-6 text-right text-xs font-semibold capitalize ${riskTextColor(c.integrityReport.riskLevel)}`}>
                    {c.integrityReport.riskLevel} risk
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
