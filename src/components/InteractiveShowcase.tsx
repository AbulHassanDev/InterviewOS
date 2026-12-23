import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertTriangle, ShieldCheck, Mic, FileText, BarChart3, Lock } from 'lucide-react';
import { AudioWaveform, EASE_EDITORIAL } from './MotionPrimitives';

type DemoTab = 'prepare' | 'mock' | 'rubric' | 'coach';

const DEMO_TABS: Array<{ id: DemoTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'prepare', label: 'Role-Fit & Grounding', icon: FileText },
  { id: 'mock', label: 'Voice Mock Turn', icon: Mic },
  { id: 'rubric', label: '7-Dimension Rubric', icon: BarChart3 },
  { id: 'coach', label: 'Consent Gate', icon: ShieldCheck },
];

export function InteractiveShowcase() {
  const [active, setActive] = useState<DemoTab>('prepare');

  return (
    <div className="rounded-2xl landing-glass-strong shadow-editorial-lg overflow-hidden">
      {/* Window Header + Segmented layoutId Tabs */}
      <div className="px-5 py-3.5 border-b border-[#121317]/[0.08] bg-white/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#4F545A]">
          <span className="font-mono text-[#121317]">InterviewOS Preview</span>
          <span aria-hidden="true">·</span>
          <span>Senior Backend Engineer</span>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-[#121317]/[0.05] p-1 rounded-full">
          {DEMO_TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = active === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActive(tab.id)}
                className={`relative px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  isSelected ? 'text-[#121317]' : 'text-[#4F545A] hover:text-[#121317]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="showcase-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-white/90 rounded-full shadow-sm"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-10 text-[#121317]" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Interactive Stage */}
      <div className="p-6 sm:p-8 min-h-[340px] flex items-center">
        <AnimatePresence mode="wait">
          {active === 'prepare' && (
            <motion.div
              key="prepare"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
              className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="lg:col-span-7 space-y-4">
                <p className="text-xs font-medium text-[#5F6368]">STAR answer draft · Verified provenance</p>
                <h3 className="font-display text-lg font-medium text-[#121317]">
                  “Walk me through a time you stabilized a high-traffic service under incident pressure.”
                </h3>
                <div className="space-y-3 text-sm">
                  {[
                    { k: 'Situation', t: 'Checkout p95 jumped from 180ms to 2.4s during a regional database failover.', verified: true },
                    { k: 'Action', t: 'Enabled read-replica fallback, added bounded retry jitter, and introduced query plan guards.', verified: true },
                    { k: 'Result', t: '[Insert verified metric: confirm recovery time and error-rate drop from your own notes]', verified: false },
                  ].map((row, idx) => (
                    <motion.div
                      key={row.k}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.08 * idx, duration: 0.35, ease: EASE_EDITORIAL }}
                      className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                        row.verified
                          ? 'bg-white/55 border-[#121317]/[0.08] text-[#3F4348]'
                          : 'bg-amber-50/65 border-amber-200/80 text-amber-950'
                      }`}
                    >
                      <span className="font-semibold text-[#121317]">{row.k}:</span> {row.t}
                    </motion.div>
                  ))}
                </div>
              </div>
              <div className="lg:col-span-5 bg-white/45 border border-[#121317]/[0.08] rounded-xl p-5 space-y-4 text-xs">
                <p className="font-semibold text-[#121317]">Grounding verification</p>
                <div className="space-y-2.5 text-slate-700">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>2 claims linked directly to <span className="font-mono">resume_v2</span> excerpts.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>1 missing metric flagged as placeholder — zero fabricated percentages inserted.</span>
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-slate-500">
                  <span>Confidence rating</span>
                  <span className="font-mono font-semibold text-slate-900">Medium</span>
                </div>
              </div>
            </motion.div>
          )}

          {active === 'mock' && (
            <motion.div
              key="mock"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
              className="w-full space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <AudioWaveform active bars={14} heightClass="h-6" />
                  <span className="text-xs font-medium text-slate-700">
                    Adaptive interviewer · Question 2 of 4
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">04:18 elapsed · Audio storage OFF</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-white/45 border border-[#121317]/[0.08] space-y-2">
                  <p className="text-xs font-semibold text-[#4F545A]">Interviewer · Follow-up</p>
                  <p className="text-sm text-[#121317] leading-relaxed">
                    “You mentioned switching to bounded retry jitter. What failure mode did you watch for so retries didn’t amplify the database spike?”
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-white/65 border border-[#121317]/15 space-y-2">
                  <p className="text-xs font-medium text-[#121317]">Your transcript · Editable</p>
                  <p className="text-sm text-slate-800 leading-relaxed">
                    “We capped total retries per request and added a circuit breaker keyed on read-replica lag before falling back to stale cached catalog reads.”
                  </p>
                  <p className="text-[11px] text-slate-500 pt-1">
                    Original speech transcript stays preserved whenever you fix typos.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {active === 'rubric' && (
            <motion.div
              key="rubric"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
              className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
            >
              <div className="lg:col-span-4 space-y-2">
                <p className="text-xs font-medium text-[#5F6368]">Post-session evidence report</p>
                <p className="font-display text-5xl font-medium text-[#121317] tabular-nums">84<span className="text-xl text-[#9AA0A6]">/100</span></p>
                <p className="text-xs text-[#5F6368] leading-relaxed">
                  Every score is paired with a direct transcript quote, separating rule-based checks from AI judgments and your own reflection.
                </p>
              </div>
              <div className="lg:col-span-8 space-y-3">
                {[
                  { d: 'Relevance', s: 4.6 },
                  { d: 'Structure', s: 4.2 },
                  { d: 'Specificity', s: 4.4 },
                  { d: 'Impact', s: 3.6 },
                  { d: 'Technical depth', s: 4.5 },
                  { d: 'Communication', s: 4.1 },
                  { d: 'Integrity / grounding', s: 4.8 },
                ].map((row, idx) => (
                  <div key={row.d} className="grid grid-cols-12 gap-3 items-center text-xs">
                    <span className="col-span-4 font-medium text-[#121317]">{row.d}</span>
                    <div className="col-span-6 h-1.5 bg-[#ECEEF1] rounded-full overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: row.s / 5 }}
                        transition={{ delay: 0.06 * idx, duration: 0.55, ease: EASE_EDITORIAL }}
                        className="h-full origin-left bg-[#121317] rounded-full"
                      />
                    </div>
                    <span className="col-span-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {row.s.toFixed(1)}/5
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {active === 'coach' && (
            <motion.div
              key="coach"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
              className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 items-center"
            >
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#5F6368]">
                  <Lock className="w-4 h-4 text-[#121317]" />
                  <span>Transparent consent architecture</span>
                </div>
                <h3 className="font-display text-xl font-medium text-[#121317]">
                  Built to earn trust, never to hide behind a screen share.
                </h3>
                <p className="text-sm text-[#5F6368] leading-relaxed">
                  Permitted live coaching requires affirmative policy confirmation before activating, keeps an unmistakable session banner on screen, and immediately locks if assistance is prohibited.
                </p>
              </div>
              <div className="rounded-xl bg-[#121317]/[0.92] text-white p-5 space-y-3 text-xs border border-white/10">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <span className="font-medium text-white">Pre-session checklist</span>
                  <span className="font-mono text-white/70">Enforced</span>
                </div>
                {[
                  'All participants informed where required',
                  'Session policy explicitly allows coaching',
                  'Raw audio storage kept OFF by default',
                  'One-click immediate Stop control active',
                ].map((rule) => (
                  <div key={rule} className="flex items-center gap-2.5 text-white/80">
                    <CheckCircle2 className="w-4 h-4 text-white/75 shrink-0" />
                    <span>{rule}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
