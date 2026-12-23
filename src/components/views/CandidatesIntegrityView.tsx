import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Code2,
  EyeOff,
  Monitor,
  ShieldAlert,
  Volume2,
  MessageSquareText,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { useEnterprise } from '../../contexts/EnterpriseContext';
import type { CandidateDecision, CandidateEvaluation, IntegrityEventType, IntegritySeverity } from '../../types/enterprise';
import { SessionHistoryView } from './SessionHistoryView';

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function riskText(level: IntegritySeverity) {
  if (level === 'high') return 'text-[#991B1B]';
  if (level === 'medium') return 'text-[#92400E]';
  return 'text-[#166534]';
}

function riskSurface(level: IntegritySeverity) {
  if (level === 'high') return 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]';
  if (level === 'medium') return 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]';
  return 'bg-[#F0F7F5] border-[#C6DCD5] text-[#14332E]';
}

function eventIcon(type: IntegrityEventType) {
  switch (type) {
    case 'paste_burst':
      return ClipboardPaste;
    case 'code_injection':
      return Code2;
    case 'face_absent':
    case 'multi_face':
      return EyeOff;
    case 'second_screen':
      return Monitor;
    case 'audio_anomaly':
      return Volume2;
    case 'adaptive_verification_asked':
      return MessageSquareText;
    default:
      return ShieldAlert;
  }
}

export function CandidatesIntegrityView() {
  const { notify } = useApp();
  const { candidates, pipelines, canReviewCandidates, setCandidateDecision } = useEnterprise();
  const [mode, setMode] = useState<'shortlist' | 'personal'>('shortlist');
  const [pipelineFilter, setPipelineFilter] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | IntegritySeverity>('all');
  const [selectedId, setSelectedId] = useState<string>('');
  const [detailTab, setDetailTab] = useState<'integrity' | 'rubric' | 'transcript'>('integrity');

  const filtered = candidates.filter((c) => {
    if (pipelineFilter !== 'all' && c.pipelineId !== pipelineFilter) return false;
    if (riskFilter !== 'all' && c.integrityReport.riskLevel !== riskFilter) return false;
    return true;
  });

  useEffect(() => {
    if ((!selectedId || !filtered.some((c) => c.id === selectedId)) && filtered.length > 0) {
      setSelectedId(filtered[0].id);
    }
  }, [filtered, selectedId]);

  const selected: CandidateEvaluation | undefined = filtered.find((c) => c.id === selectedId) || filtered[0];

  const handleDecision = async (decision: CandidateDecision) => {
    if (!selected) return;
    try {
      await setCandidateDecision(selected.id, decision);
      notify(`Updated ${selected.candidateName} to ${decision.replace('_', ' ')}.`, 'success');
    } catch {
      notify('Unable to update decision.', 'error');
    }
  };

  if (mode === 'personal') {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E8EAED]">
          <h1 className="font-display text-2xl font-medium text-[#121317]">Practice transcripts</h1>
          <button
            type="button"
            onClick={() => setMode('shortlist')}
            className="px-3.5 py-1.5 text-xs font-semibold text-[#121317] bg-white border border-[#DADCE0] rounded-lg hover:bg-[#F8F9FA]"
          >
            Back to shortlist
          </button>
        </div>
        <SessionHistoryView />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E8EAED]">
        <div>
          <p className="text-xs font-medium text-[#5F6368]">Shortlist & authenticity review</p>
          <h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-[#121317]">
            Candidates & Integrity
          </h1>
          <p className="mt-1.5 text-sm text-[#5F6368]">
            Calibrated 7-dimension technical scorecards paired with transparent, timestamped session evidence.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMode('personal')}
          className="px-3.5 py-2 text-xs font-medium text-[#121317] bg-white border border-[#DADCE0] rounded-lg hover:bg-[#F8F9FA] whitespace-nowrap shrink-0"
        >
          My practice sessions
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={pipelineFilter}
          onChange={(e) => setPipelineFilter(e.target.value)}
          className="px-3 py-2 text-xs font-medium bg-white border border-[#DADCE0] rounded-lg text-[#121317]"
        >
          <option value="all">All pipelines ({candidates.length})</option>
          {pipelines.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 bg-[#F1F3F4] rounded-lg">
          {(['all', 'low', 'medium', 'high'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRiskFilter(r)}
              className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                riskFilter === r
                  ? 'bg-white text-[#121317] shadow-sm'
                  : 'text-[#5F6368] hover:text-[#121317]'
              }`}
            >
              {r === 'all' ? 'All tiers' : `${r} risk`}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E8EAED] p-10 text-center text-sm text-[#5F6368]">
          No candidate evaluations match the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Ranked Shortlist Ledger */}
          <div className="lg:col-span-4 bg-white border border-[#E8EAED] rounded-2xl overflow-hidden divide-y divide-[#F1F3F4] shadow-editorial">
            {filtered.map((c, idx) => {
              const active = selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    active ? 'bg-[#F5F3EE]' : 'hover:bg-[#F8F9FA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#121317] truncate">
                        <span className="font-mono text-xs text-[#A8A29E] mr-1.5">{idx + 1}.</span>
                        {c.candidateName}
                      </p>
                      <p className="text-xs text-[#5F6368] truncate">{c.pipelineTitle}</p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#121317] tabular-nums shrink-0">
                      {c.overallScore}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className={`font-medium capitalize ${riskText(c.integrityReport.riskLevel)}`}>
                      Integrity {c.integrityReport.score} · {c.integrityReport.riskLevel}
                    </span>
                    <span className="text-[#5F6368] capitalize">{c.decision.replace('_', ' ')}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail Report */}
          {selected && (
            <div className="lg:col-span-8 rounded-2xl bg-white border border-[#E8EAED] overflow-hidden shadow-editorial">
              <div className="p-6 border-b border-[#E8EAED] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-medium text-[#121317]">{selected.candidateName}</h2>
                  <p className="text-xs text-[#5F6368] mt-1">
                    {selected.candidateEmail} · {selected.pipelineTitle} · {formatClock(selected.durationSeconds)} ·{' '}
                    {selected.personaUsed}
                  </p>
                </div>

                <div className="flex items-center gap-5 shrink-0">
                  <div className="text-right">
                    <p className="text-[11px] text-[#5F6368]">Rubric</p>
                    <p className="font-mono text-xl font-semibold text-[#121317] tabular-nums">{selected.overallScore}/100</p>
                  </div>
                  <div className="w-px h-8 bg-[#E8EAED]" />
                  <div className="text-right">
                    <p className="text-[11px] text-[#5F6368]">Integrity</p>
                    <p className={`font-mono text-xl font-semibold tabular-nums ${riskText(selected.integrityReport.riskLevel)}`}>
                      {selected.integrityReport.score}/100
                    </p>
                  </div>
                </div>
              </div>

              {canReviewCandidates && (
                <div className="px-6 py-3 bg-[#F8F9FA] border-b border-[#E8EAED] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#5F6368]">
                    Stage: <strong className="text-[#121317] capitalize">{selected.decision.replace('_', ' ')}</strong>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(['shortlisted', 'advance', 'review_needed', 'declined'] as CandidateDecision[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => void handleDecision(d)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border capitalize transition-colors ${
                          selected.decision === d
                            ? 'bg-[#121317] border-[#121317] text-[#F8F9FA]'
                            : 'bg-white border-[#DADCE0] text-[#5F6368] hover:text-[#121317]'
                        }`}
                      >
                        {d.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="px-6 border-b border-[#E8EAED] flex items-center gap-7 overflow-x-auto">
                {(
                  [
                    { id: 'integrity', label: `Integrity timeline (${selected.integrityReport.events.length})` },
                    { id: 'rubric', label: '7-dimension rubric' },
                    { id: 'transcript', label: `Transcript & code (${selected.transcript.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`py-3 text-xs font-semibold border-b-[1.5px] transition-colors whitespace-nowrap ${
                      detailTab === t.id
                        ? 'border-[#121317] text-[#121317]'
                        : 'border-transparent text-[#5F6368] hover:text-[#121317]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="p-6 space-y-6">
                {detailTab === 'integrity' && (
                  <>
                    <div className={`rounded-xl border p-4 space-y-2 ${riskSurface(selected.integrityReport.riskLevel)}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <p className="font-semibold capitalize">
                          Integrity & Authenticity Summary · {selected.integrityReport.riskLevel} risk
                        </p>
                        <span className="opacity-80">
                          Webcam: {selected.integrityReport.webcamOptedIn ? 'Opted in (local only)' : 'Opted out'}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed">{selected.integrityReport.summary}</p>
                      <p className="text-xs pt-2 border-t border-current/15">
                        <strong>Reviewer guidance:</strong> {selected.integrityReport.reviewerGuidance}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 divide-x divide-[#F1F3F4] border border-[#E8EAED] rounded-xl overflow-hidden text-center">
                      {[
                        { label: 'Focus shifts', val: selected.integrityReport.counts.tabSwitches },
                        { label: 'Pastes', val: selected.integrityReport.counts.pasteBursts },
                        { label: 'Code jumps', val: selected.integrityReport.counts.codeInjections },
                        { label: 'Presence', val: selected.integrityReport.counts.presenceFlags },
                        { label: 'Audio spikes', val: selected.integrityReport.counts.audioAnomalies },
                        { label: 'AI probes', val: selected.integrityReport.counts.verificationProbes },
                      ].map((m) => (
                        <div key={m.label} className="py-3 px-2 bg-[#F8F9FA]">
                          <p className="font-mono text-base font-semibold text-[#121317] tabular-nums">{m.val}</p>
                          <p className="text-[11px] text-[#5F6368]">{m.label}</p>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-[#121317]">Timestamped evidence timeline</p>
                      {selected.integrityReport.events.length === 0 ? (
                        <div className="flex items-center gap-2 p-4 rounded-xl bg-[#F0F7F5] border border-[#C6DCD5] text-xs text-[#14332E]">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>No focus losses, paste bursts, or presence anomalies logged during this session.</span>
                        </div>
                      ) : (
                        <div className="divide-y divide-[#F1F3F4] border border-[#E8EAED] rounded-xl overflow-hidden">
                          {selected.integrityReport.events.map((ev) => {
                            const Icon = eventIcon(ev.type);
                            return (
                              <div key={ev.id} className="p-4 flex items-start gap-3 bg-white">
                                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${riskText(ev.severity)}`} />
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-semibold text-[#121317]">{ev.title}</p>
                                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#5F6368] tabular-nums">
                                      <Clock className="w-3 h-3" />
                                      {formatClock(ev.timestampSec)} · {ev.severity}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#5F6368]">{ev.context}</p>
                                  {ev.snippet && (
                                    <pre className="mt-1.5 p-2.5 rounded-lg bg-[#F8F9FA] border border-[#E8EAED] font-mono text-[11px] text-[#121317] overflow-x-auto">
                                      {ev.snippet}
                                    </pre>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {detailTab === 'rubric' && (
                  <div className="space-y-5">
                    <div className="divide-y divide-[#F1F3F4] border border-[#E8EAED] rounded-xl overflow-hidden">
                      {selected.rubricScores.map((r) => (
                        <div key={r.dimension} className="p-4 bg-white space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#121317]">
                              {r.dimension} <span className="font-normal text-[#5F6368]">· {r.weight}% weight</span>
                            </p>
                            <span className="font-mono text-xs font-semibold text-[#121317] tabular-nums">
                              {r.score} / 5
                            </span>
                          </div>
                          <p className="text-xs text-[#5F6368] italic">"{r.evidenceQuote}"</p>
                          <p className="text-[11px] text-[#5F6368]">{r.note}</p>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E8EAED] space-y-1.5">
                        <p className="text-xs font-semibold text-[#166534]">Observed strengths</p>
                        <ul className="space-y-1 text-xs text-[#5F6368] list-disc pl-4">
                          {selected.strengths.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E8EAED] space-y-1.5">
                        <p className="text-xs font-semibold text-[#92400E]">Follow-up areas</p>
                        <ul className="space-y-1 text-xs text-[#5F6368] list-disc pl-4">
                          {selected.gaps.map((g) => (
                            <li key={g}>{g}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {detailTab === 'transcript' && (
                  <div className="space-y-5">
                    {selected.codeArtifact && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[#121317]">Submitted code artifact</p>
                        <pre className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E8EAED] font-mono text-xs text-[#121317] overflow-x-auto">
                          {selected.codeArtifact}
                        </pre>
                      </div>
                    )}
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#121317]">Immutable transcript</p>
                      <div className="divide-y divide-[#F1F3F4] border border-[#E8EAED] rounded-xl overflow-hidden">
                        {selected.transcript.length === 0 ? (
                          <p className="p-4 text-xs text-[#5F6368]">No transcript turns recorded.</p>
                        ) : (
                          selected.transcript.map((turn, i) => (
                            <div key={`${i}_${turn.timestampSec}`} className="p-4 bg-white space-y-1">
                              <div className="flex items-center justify-between text-[11px] text-[#5F6368]">
                                <span className="font-semibold text-[#121317] capitalize">{turn.speaker}</span>
                                <span className="font-mono tabular-nums">{formatClock(turn.timestampSec)}</span>
                              </div>
                              <p className="text-xs text-[#121317] leading-relaxed">{turn.text}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
