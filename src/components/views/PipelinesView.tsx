import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, ExternalLink, Play, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { useEnterprise } from '../../contexts/EnterpriseContext';
import {
  DEFAULT_RUBRIC_DIMENSIONS,
  PIPELINE_TEMPLATES,
  type HiringPipeline,
  type PipelineTrack,
  type RubricDimensionConfig,
} from '../../types/enterprise';
import { PERSONA_LIST } from '../interviewer/personas';
import { EASE_EDITORIAL } from '../MotionPrimitives';

export function PipelinesView() {
  const { notify, setActiveView, profile } = useApp();
  const {
    pipelines,
    candidates,
    canManagePipelines,
    createPipeline,
    setPipelineStatus,
    removePipeline,
    setSelectedPipelineId,
  } = useEnterprise();

  const [showBuilder, setShowBuilder] = useState(false);
  const [title, setTitle] = useState('Full-Stack Developer');
  const [department, setDepartment] = useState('Product Engineering');
  const [seniority, setSeniority] = useState<HiringPipeline['seniority']>('senior');
  const [track, setTrack] = useState<PipelineTrack>('technical');
  const [persona, setPersona] = useState('Systems Architect');
  const [targetQuestions, setTargetQuestions] = useState(5);
  const [jdSummary, setJdSummary] = useState(PIPELINE_TEMPLATES[0].jdSummary);
  const [rubric, setRubric] = useState<RubricDimensionConfig[]>(DEFAULT_RUBRIC_DIMENSIONS);
  const [trackTabFocus, setTrackTabFocus] = useState(true);
  const [trackClipboardAndIde, setTrackClipboardAndIde] = useState(true);
  const [trackSecondScreen, setTrackSecondScreen] = useState(true);
  const [optionalWebcamPresence, setOptionalWebcamPresence] = useState(true);
  const [adaptiveVerifyOnPaste, setAdaptiveVerifyOnPaste] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const applyTemplate = (key: string) => {
    const tpl = PIPELINE_TEMPLATES.find((t) => t.key === key);
    if (!tpl) return;
    setTitle(tpl.title);
    setDepartment(tpl.department);
    setSeniority(tpl.seniority);
    setTrack(tpl.track);
    setPersona(tpl.persona);
    setTargetQuestions(tpl.targetQuestions);
    setJdSummary(tpl.jdSummary);
    setRubric(tpl.rubricDimensions.map((d) => ({ ...d })));
  };

  const totalWeight = rubric.reduce((s, d) => s + Number(d.weight || 0), 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || jdSummary.trim().length < 10) return;
    setSaving(true);
    try {
      const created = await createPipeline({
        title: title.trim(),
        department: department.trim() || 'Engineering',
        seniority,
        track,
        persona,
        targetQuestions,
        jdSummary: jdSummary.trim(),
        createdBy: profile?.displayName || 'Workspace Admin',
        rubricDimensions: rubric,
        integrityPolicy: {
          trackTabFocus,
          trackClipboardAndIde,
          trackSecondScreen,
          optionalWebcamPresence,
          adaptiveVerifyOnPaste,
        },
      });
      setShowBuilder(false);
      notify(`Created "${created.title}" pipeline with unique invite link.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create pipeline.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyInviteUrl = async (pipe: HiringPipeline) => {
    const url = `${window.location.origin}/?invite=${encodeURIComponent(pipe.inviteCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(pipe.id);
      notify(`Invite link copied for ${pipe.title}.`, 'success');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify(url, 'info');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E8EAED]">
        <div>
          <p className="text-xs font-medium text-[#5F6368]">Role definitions & rubrics</p>
          <h1 className="mt-1 font-display text-3xl font-medium tracking-tight text-[#121317]">
            Hiring Pipelines
          </h1>
          <p className="mt-1.5 text-sm text-[#5F6368]">
            Configure custom 7-dimension rubrics, consent-gated integrity policies, and candidate invite links.
          </p>
        </div>
        {canManagePipelines && (
          <button
            type="button"
            onClick={() => setShowBuilder((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#F8F9FA] bg-[#121317] rounded-lg hover:bg-[#292524] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showBuilder ? 'Close builder' : 'Create pipeline'}</span>
          </button>
        )}
      </div>

      {/* Builder */}
      {showBuilder && canManagePipelines && (
        <motion.form
          onSubmit={handleCreate}
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
          className="rounded-2xl bg-white border border-[#E8EAED] p-7 space-y-6 shadow-editorial"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F3F4]">
            <h2 className="font-display text-xl font-medium text-[#121317]">New hiring pipeline</h2>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#5F6368]">Role templates:</span>
              {PIPELINE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => applyTemplate(tpl.key)}
                  className="px-2.5 py-1 text-xs rounded-md bg-[#F8F9FA] border border-[#E8EAED] text-[#121317] hover:border-[#121317]/30"
                >
                  {tpl.title}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="space-y-1.5 text-xs font-medium text-[#5F6368]">
              <span>Role title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F8F9FA] border border-[#DADCE0] rounded-lg text-[#121317]"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-[#5F6368]">
              <span>Department</span>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F8F9FA] border border-[#DADCE0] rounded-lg text-[#121317]"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-[#5F6368]">
              <span>Seniority</span>
              <select
                value={seniority}
                onChange={(e) => setSeniority(e.target.value as HiringPipeline['seniority'])}
                className="w-full px-3 py-2 text-sm bg-white border border-[#DADCE0] rounded-lg text-[#121317]"
              >
                <option value="entry">Entry</option>
                <option value="mid">Mid</option>
                <option value="senior">Senior</option>
                <option value="staff">Staff</option>
                <option value="lead">Lead</option>
                <option value="executive">Executive</option>
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-[#5F6368]">
              <span>Interview track</span>
              <select
                value={track}
                onChange={(e) => setTrack(e.target.value as PipelineTrack)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#DADCE0] rounded-lg text-[#121317]"
              >
                <option value="technical">Technical</option>
                <option value="system_design">System Design</option>
                <option value="behavioral">Behavioral</option>
                <option value="case">Case Study</option>
                <option value="leadership">Leadership</option>
                <option value="mixed">Mixed Loop</option>
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-[#5F6368]">
              <span>Interviewer persona</span>
              <select
                value={persona}
                onChange={(e) => setPersona(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#DADCE0] rounded-lg text-[#121317]"
              >
                {PERSONA_LIST.map((p) => (
                  <option key={p.id} value={p.label}>
                    {p.interviewerName} — {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-[#5F6368]">
              <span>Primary questions</span>
              <select
                value={targetQuestions}
                onChange={(e) => setTargetQuestions(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-[#DADCE0] rounded-lg text-[#121317]"
              >
                <option value={3}>3 questions (~10 min)</option>
                <option value={4}>4 questions (~15 min)</option>
                <option value={5}>5 questions (~20 min)</option>
                <option value={6}>6 questions (~25 min)</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5 text-xs font-medium text-[#5F6368]">
            <span>Role scope & evaluation expectations</span>
            <textarea
              rows={3}
              required
              value={jdSummary}
              onChange={(e) => setJdSummary(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#F8F9FA] border border-[#DADCE0] rounded-lg text-[#121317]"
            />
          </label>

          {/* 7-Dimension Weights Ledger */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#121317]">7-Dimension rubric weights</span>
              <span className={`font-mono tabular-nums ${totalWeight === 100 ? 'text-[#121317]' : 'text-[#92400E]'}`}>
                Total {totalWeight}%
              </span>
            </div>
            <div className="divide-y divide-[#F1F3F4] border border-[#E8EAED] rounded-xl overflow-hidden">
              {rubric.map((dim, idx) => (
                <div key={dim.id} className="px-4 py-3 flex items-center justify-between gap-4 bg-[#F8F9FA]/60">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#121317]">{dim.label}</p>
                    <p className="text-[11px] text-[#5F6368] truncate">{dim.description}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={dim.weight}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        setRubric((prev) => prev.map((r, i) => (i === idx ? { ...r, weight: val } : r)));
                      }}
                      className="w-16 px-2 py-1 text-right font-mono text-xs bg-white border border-[#DADCE0] rounded-md text-[#121317] tabular-nums"
                    />
                    <span className="text-xs text-[#5F6368]">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Consent-Gated Policy */}
          <div className="space-y-2.5 pt-2 border-t border-[#F1F3F4]">
            <p className="text-xs font-semibold text-[#121317]">Consent-gated integrity policy</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-[#5F6368]">
              {[
                { label: 'Tab / window focus switches', val: trackTabFocus, set: setTrackTabFocus },
                { label: 'Clipboard paste & IDE jump signals', val: trackClipboardAndIde, set: setTrackClipboardAndIde },
                { label: 'Adaptive comprehension probe on paste', val: adaptiveVerifyOnPaste, set: setAdaptiveVerifyOnPaste },
                { label: 'Second-screen context flag', val: trackSecondScreen, set: setTrackSecondScreen },
                { label: 'Optional local webcam presence check', val: optionalWebcamPresence, set: setOptionalWebcamPresence },
              ].map((opt) => (
                <label key={opt.label} className="flex items-center gap-2 cursor-pointer py-1">
                  <input
                    type="checkbox"
                    checked={opt.val}
                    onChange={(e) => opt.set(e.target.checked)}
                    className="accent-[#121317]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="px-4 py-2 text-xs font-medium text-[#5F6368] border border-[#DADCE0] rounded-lg hover:bg-[#F8F9FA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-[#F8F9FA] bg-[#121317] rounded-lg hover:bg-[#2A2C32] disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create pipeline & invite link'}
            </button>
          </div>
        </motion.form>
      )}

      {/* Pipelines Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {pipelines.map((p) => {
          const pipeCandidates = candidates.filter((c) => c.pipelineId === p.id);
          const avgScore = pipeCandidates.length
            ? Math.round(pipeCandidates.reduce((s, c) => s + c.overallScore, 0) / pipeCandidates.length)
            : null;
          const inviteUrl = `${window.location.origin}/?invite=${encodeURIComponent(p.inviteCode)}`;

          return (
            <div
              key={p.id}
              className="rounded-2xl bg-white border border-[#E8EAED] p-6 flex flex-col justify-between gap-5 shadow-editorial surface-interactive"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-medium text-[#121317]">{p.title}</h3>
                    <p className="text-xs text-[#5F6368] mt-0.5 capitalize">
                      {p.department} · {p.seniority} · {p.track.replace('_', ' ')} · {p.targetQuestions} questions
                    </p>
                  </div>
                  <select
                    value={p.status}
                    disabled={!canManagePipelines}
                    onChange={(e) => void setPipelineStatus(p.id, e.target.value as HiringPipeline['status'])}
                    className={`text-xs font-medium px-2 py-1 rounded-md border capitalize bg-white ${
                      p.status === 'active'
                        ? 'text-[#166534] border-[#BBF7D0]'
                        : p.status === 'paused'
                        ? 'text-[#92400E] border-[#FDE68A]'
                        : 'text-[#5F6368] border-[#E8EAED]'
                    }`}
                  >
                    <option value="active">active</option>
                    <option value="paused">paused</option>
                    <option value="archived">archived</option>
                  </select>
                </div>

                <p className="text-xs text-[#5F6368] leading-relaxed line-clamp-2">{p.jdSummary}</p>

                <div className="flex items-center gap-6 pt-2 border-t border-[#F1F3F4] text-xs">
                  <div>
                    <span className="text-[#5F6368]">Screened </span>
                    <span className="font-mono font-semibold text-[#121317] tabular-nums">{pipeCandidates.length}</span>
                  </div>
                  <div>
                    <span className="text-[#5F6368]">Avg rubric </span>
                    <span className="font-mono font-semibold text-[#121317] tabular-nums">
                      {avgScore !== null ? `${avgScore}/100` : '—'}
                    </span>
                  </div>
                  <div className="truncate">
                    <span className="text-[#5F6368]">Interviewer </span>
                    <span className="font-medium text-[#121317]">{p.persona}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-[#F1F3F4]">
                <div className="flex items-center gap-2 bg-[#F8F9FA] border border-[#E8EAED] rounded-lg px-3 py-2">
                  <span className="text-[11px] font-mono text-[#5F6368] truncate flex-1">{inviteUrl}</span>
                  <button
                    type="button"
                    onClick={() => void copyInviteUrl(p)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#121317] hover:underline whitespace-nowrap"
                  >
                    {copiedId === p.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === p.id ? 'Copied' : 'Copy'}</span>
                  </button>
                  <a
                    href={`/?invite=${encodeURIComponent(p.inviteCode)}`}
                    className="text-[#5F6368] hover:text-[#121317]"
                    title="Open candidate invite flow"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPipelineId(p.id);
                      setActiveView('mock');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121317] hover:bg-[#292524] text-xs font-medium text-[#F8F9FA] transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Preview interview</span>
                  </button>

                  {canManagePipelines && (
                    <button
                      type="button"
                      onClick={() => {
                        void removePipeline(p.id).then(() => notify(`Removed ${p.title}.`, 'info'));
                      }}
                      className="p-1.5 text-[#A8A29E] hover:text-[#991B1B] transition-colors"
                      title="Delete pipeline"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
