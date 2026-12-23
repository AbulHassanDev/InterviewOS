import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { FluidVoiceOrb, type OrbActivityState } from './FluidVoiceOrb';
import { resolvePersonaConfig, type AvatarCue } from './personas';

interface InterviewerStageProps {
  persona: string;
  cue: AvatarCue;
  speaking: boolean;
  audioLevelRef?: { current: number };
  userLevelRef?: { current: number };
  reducedMotion?: boolean;
  paused?: boolean;
  elapsedLabel?: string;
  latencyMs?: number | null;
  connectionState?: 'connected' | 'reconnecting' | 'fallback';
  compact?: boolean;
  defaultCollapsed?: boolean;
  captionText?: string;
}

const CUE_TO_ORB: Record<AvatarCue, OrbActivityState> = {
  idle: 'idle',
  listen: 'listening',
  think: 'thinking',
  speak: 'speaking',
  nod: 'listening',
  encourage: 'idle',
};

const CUE_LABEL: Record<AvatarCue, string> = {
  idle: 'Ready',
  listen: 'Listening',
  think: 'Thinking',
  speak: 'Speaking',
  nod: 'Following along',
  encourage: 'Hint ready',
};

export function InterviewerStage({
  persona,
  cue,
  speaking,
  audioLevelRef,
  userLevelRef,
  reducedMotion = false,
  paused = false,
  elapsedLabel,
  latencyMs,
  connectionState = 'connected',
  compact = false,
  defaultCollapsed = false,
  captionText,
}: InterviewerStageProps) {
  const personaCfg = useMemo(() => resolvePersonaConfig(persona), [persona]);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const orbState: OrbActivityState = paused ? 'paused' : speaking ? 'speaking' : CUE_TO_ORB[cue];
  const stateLabel = paused ? 'Paused' : CUE_LABEL[cue];

  return (
    <div className="rounded-xl overflow-hidden border border-[#292524] bg-[#111110] text-[#FAF9F6] shadow-editorial-lg">
      <div className="px-4 py-2.5 bg-[#141413] border-b border-white/[0.08] flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-display font-medium text-[#FAF9F6] truncate">
            {personaCfg.interviewerName}
          </span>
          <span className="text-[#78716C] hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-[#D6D3D1] hidden sm:inline truncate">{personaCfg.label}</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="font-mono text-[11px] text-[#D4B483] tabular-nums">{stateLabel}</span>
          {elapsedLabel && (
            <span className="font-mono text-[11px] text-[#A8A29E] tabular-nums">· {elapsedLabel}</span>
          )}
          {typeof latencyMs === 'number' && latencyMs > 0 && (
            <span className="font-mono text-[11px] text-[#A8A29E] tabular-nums hidden md:inline">
              · {latencyMs}ms
            </span>
          )}
          {connectionState === 'reconnecting' && (
            <span className="text-[11px] text-[#FDE68A]">· Reconnecting</span>
          )}
          {connectionState === 'fallback' && (
            <span className="text-[11px] text-[#D6D3D1]">· Voice fallback</span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/15 bg-white/[0.06] text-[11px] font-medium text-[#E7E5E4] hover:bg-white/[0.12] whitespace-nowrap"
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{collapsed ? 'Show' : 'Hide'}</span>
          </button>
        </div>
      </div>

      {!collapsed && (
        <div
          className={`relative w-full ${
            compact ? 'py-5 px-6' : 'py-8 px-6'
          } flex flex-col sm:flex-row items-center justify-center gap-6`}
        >
          <FluidVoiceOrb
            state={orbState}
            aiLevelRef={audioLevelRef}
            userLevelRef={userLevelRef}
            reducedMotion={reducedMotion}
            size="compact"
            tone="dark"
          />
          <div className="text-center sm:text-left max-w-xl space-y-1.5">
            <p className="text-xs text-[#A8A29E]">{personaCfg.roleTitle} · {personaCfg.subtitle}</p>
            <p className="text-sm text-[#FAF9F6] leading-relaxed">
              {captionText || 'Ready to guide your practice with targeted probing questions and trade-off analysis.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
