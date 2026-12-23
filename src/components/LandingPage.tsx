import { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowRight, Check, ChevronDown, Shield, Mic, FileText, Code2, BarChart3 } from 'lucide-react';
import { PLAN_LIMITS } from '../types/interviewos';
import { useApp } from '../contexts/AppContext';
import { AntigravityParticleField } from './AntigravityParticleField';
import { InteractiveShowcase } from './InteractiveShowcase';
import { AnimatedNumber, EASE_EDITORIAL, RevealOnScroll } from './MotionPrimitives';

const FAQS = [
  {
    q: 'How does InterviewOS keep answers truthful to candidate evidence?',
    a: 'Every evaluation and draft separates verified excerpts from the resume and transcript, highlights missing metrics explicitly, and flags unsupported claims. Nothing is asserted as verified without evidence.',
  },
  {
    q: 'Can candidates complete interviews without enabling a webcam or mic?',
    a: 'Yes. Every interview performs an optional audio-level check, supports full text-input fallback for accessibility, and keeps webcam self-view strictly opt-in.',
  },
  {
    q: 'How does consent-gated integrity monitoring work?',
    a: 'Integrity signals—focus shifts, paste bursts, non-linear IDE jumps, and optional local presence indicators—run strictly with explicit candidate consent. Reports surface exact timestamps and context instead of black-box accusations.',
  },
  {
    q: 'Is candidate audio or transcript data used to train AI models?',
    a: 'No. Raw audio storage is off by default, candidate transcripts are never used for model training, and teams or candidates can export or delete records anytime from the Privacy Center.',
  },
];

export function LandingPage() {
  const { signInWithGoogle, authError } = useApp();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [signingIn, setSigningIn] = useState(false);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll();
  const smoothScroll = useSpring(scrollYProgress, { stiffness: 110, damping: 26, restDelta: 0.001 });

  // Section-aware ambient chroma washes smoothly cross-faded with scroll depth (GPU opacity only)
  const heroWashOpacity = useTransform(smoothScroll, [0, 0.25, 0.42], [1, 0.45, 0]);
  const midWashOpacity = useTransform(smoothScroll, [0.16, 0.44, 0.68], [0, 0.92, 0.2]);
  const trustWashOpacity = useTransform(smoothScroll, [0.44, 0.66, 0.88], [0, 0.9, 0.18]);
  const closingWashOpacity = useTransform(smoothScroll, [0.7, 0.92, 1], [0, 0.85, 1]);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="relative min-h-screen text-[#121317] overflow-x-clip landing-ambient-canvas">
      {/* Continuous Fixed Ambient Chroma Canvas (zero hard rectangular section seams) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden contain-paint"
      >
        {/* Hero luminous sky/iris mist */}
        <motion.div
          style={prefersReduced ? { opacity: 0.7 } : { opacity: heroWashOpacity }}
          className="absolute inset-0 landing-gpu-layer bg-[radial-gradient(64%_52%_at_50%_18%,rgba(66,133,244,0.09)_0%,rgba(123,97,255,0.05)_42%,transparent_78%)]"
        />
        {/* Mid-page cool slate & soft azure drift (Preview & Capabilities) */}
        <motion.div
          style={prefersReduced ? { opacity: 0.35 } : { opacity: midWashOpacity }}
          className="absolute inset-0 landing-gpu-layer bg-[radial-gradient(68%_56%_at_18%_46%,rgba(86,132,212,0.11)_0%,transparent_72%),radial-gradient(58%_48%_at_86%_56%,rgba(130,108,218,0.09)_0%,transparent_74%)]"
        />
        {/* Trust zone feathered graphite-iris atmospheric veil */}
        <motion.div
          style={prefersReduced ? { opacity: 0.3 } : { opacity: trustWashOpacity }}
          className="absolute inset-0 landing-gpu-layer bg-[radial-gradient(72%_58%_at_50%_52%,rgba(18,24,42,0.09)_0%,rgba(92,110,160,0.08)_46%,transparent_80%)]"
        />
        {/* Closing pearl & soft gold warmth */}
        <motion.div
          style={prefersReduced ? { opacity: 0.25 } : { opacity: closingWashOpacity }}
          className="absolute inset-0 landing-gpu-layer bg-[radial-gradient(66%_52%_at_50%_72%,rgba(251,188,4,0.055)_0%,rgba(66,133,244,0.065)_44%,transparent_78%)]"
        />
      </div>

      {/* Minimal Translucent Sticky Navigation */}
      <header className="sticky top-0 z-40 glass-panel border-b border-[#121317]/[0.07]">
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothScroll }}
          className="h-[1.5px] origin-left bg-[#121317] will-change-transform"
        />
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2 font-display text-[15px] font-semibold tracking-tight text-[#121317] whitespace-nowrap shrink-0"
          >
            <span className="w-6 h-6 rounded-full bg-[#121317] text-white text-[10px] font-semibold flex items-center justify-center">
              OS
            </span>
            <span>InterviewOS</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#4F545A]" aria-label="Primary">
            <a href="#preview" className="hover:text-[#121317] transition-colors whitespace-nowrap shrink-0">
              Product
            </a>
            <a href="#capabilities" className="hover:text-[#121317] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#trust" className="hover:text-[#121317] transition-colors whitespace-nowrap shrink-0">
              Trust
            </a>
            <a href="#pricing" className="hover:text-[#121317] transition-colors whitespace-nowrap shrink-0">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[#121317] transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="px-4 py-1.5 rounded-full bg-[#121317] hover:bg-[#2A2C32] text-white text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* Centered Sparse Hero over Continuous Atmospheric Canvas */}
        <section className="relative min-h-[calc(100svh-56px)] flex items-center justify-center overflow-hidden">
          <AntigravityParticleField />

          <div className="relative z-10 max-w-4xl mx-auto px-6 py-24 text-center">
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease: EASE_EDITORIAL }}
              className="font-display text-[clamp(2.75rem,6.4vw,5.25rem)] leading-[1.03] font-medium tracking-[-0.038em] text-[#121317]"
            >
              Interview intelligence, without the noise.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: EASE_EDITORIAL }}
              className="mt-7 text-base sm:text-lg leading-relaxed text-[#4F545A] max-w-2xl mx-auto font-normal"
            >
              Run real-time voice interviews, score responses against custom 7-dimension rubrics, and review consent-gated integrity evidence in one calm workspace.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16, ease: EASE_EDITORIAL }}
              className="mt-10 flex flex-wrap items-center justify-center gap-3"
            >
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="group inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#121317] hover:bg-[#2A2C32] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <span>Open workspace</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>
              <a
                href="#preview"
                className="px-6 py-3 rounded-full landing-glass-card hover:bg-white/75 text-[#121317] text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Explore walkthrough
              </a>
            </motion.div>

            {authError && (
              <p className="mt-5 text-sm text-[#B3261E]" role="alert">
                {authError}
              </p>
            )}

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.26 }}
              className="mt-8 text-xs text-[#545960]"
            >
              Built for hiring teams and candidates · Raw audio storage off by default
            </motion.p>
          </div>
        </section>

        <div className="max-w-5xl mx-auto px-6">
          <div className="landing-feathered-rule" />
        </div>

        {/* Seamless Quantitative Strip (no opaque box fill) */}
        <section className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-2 lg:grid-cols-4 gap-10">
          <RevealOnScroll delay={0}>
            <p className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#121317] tabular-nums">
              <AnimatedNumber value={7} />
            </p>
            <p className="mt-2 text-sm text-[#4F545A]">Rubric dimensions anchored to direct quotes</p>
          </RevealOnScroll>
          <RevealOnScroll delay={0.06}>
            <p className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#121317] tabular-nums">
              <AnimatedNumber value={4} />
            </p>
            <p className="mt-2 text-sm text-[#4F545A]">Tracks across coding, design, case, and behavioral</p>
          </RevealOnScroll>
          <RevealOnScroll delay={0.12}>
            <p className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#121317]">
              Full-duplex
            </p>
            <p className="mt-2 text-sm text-[#4F545A]">Real-time voice studio with instant text fallback</p>
          </RevealOnScroll>
          <RevealOnScroll delay={0.18}>
            <p className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#121317]">
              Consent-first
            </p>
            <p className="mt-2 text-sm text-[#4F545A]">Transparent integrity timelines with exact context</p>
          </RevealOnScroll>
        </section>

        {/* Interactive Product Preview (Translucent Glass Workbench) */}
        <section id="preview" className="max-w-6xl mx-auto px-6 py-24 lg:py-28 scroll-mt-16">
          <RevealOnScroll className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-[#121317]">
              Every round grounded in evidence.
            </h2>
            <p className="mt-4 text-base text-[#4F545A] leading-relaxed">
              Explore how role targets, live voice turns, 7-dimension rubrics, and consent checks operate together in one streamlined interface.
            </p>
          </RevealOnScroll>
          <RevealOnScroll delay={0.06}>
            <InteractiveShowcase />
          </RevealOnScroll>
        </section>

        {/* Capabilities — Open Canvas with Hairline Translucent Surfaces */}
        <section id="capabilities" className="max-w-6xl mx-auto px-6 py-24 lg:py-28 scroll-mt-16">
          <RevealOnScroll className="max-w-2xl mb-14">
            <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-[#121317]">
              Designed for clarity from first invite to final decision.
            </h2>
          </RevealOnScroll>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              {
                icon: FileText,
                title: 'Hiring pipelines & custom rubrics',
                body: 'Define role-specific tracks, weight all 7 evaluation dimensions, generate unique candidate invite links, and review ranked shortlists without spreadsheet sprawl.',
              },
              {
                icon: Mic,
                title: 'Real-time voice studio',
                body: 'Conduct natural full-duplex conversations with adaptive follow-up questions, live streaming captions, pause controls, and seamless text fallback.',
              },
              {
                icon: Code2,
                title: 'Coding & system-design workspace',
                body: 'Evaluate trade-offs, edge cases, and failure modes directly against candidate code and architecture notes without leaking full solutions.',
              },
              {
                icon: BarChart3,
                title: 'Evidence-linked integrity reports',
                body: 'Pair every technical rubric score with a consent-gated authenticity timeline detailing exact timestamps, severity levels, and adaptive verification prompts.',
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <RevealOnScroll key={item.title} delay={idx * 0.05}>
                  <div className="h-full rounded-2xl p-8 landing-glass-card surface-interactive">
                    <Icon className="w-5 h-5 text-[#121317]" strokeWidth={1.75} />
                    <h3 className="mt-5 font-display text-xl font-medium tracking-tight text-[#121317]">
                      {item.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#4F545A]">
                      {item.body}
                    </p>
                  </div>
                </RevealOnScroll>
              );
            })}
          </div>
        </section>

        <div className="max-w-5xl mx-auto px-6">
          <div className="landing-feathered-rule" />
        </div>

        {/* Seamless Trust Section (Zero Hard Dark Slab) */}
        <section id="trust" className="relative py-24 lg:py-28 scroll-mt-16">
          <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <RevealOnScroll className="lg:col-span-5">
              <Shield className="w-6 h-6 text-[#121317]" strokeWidth={1.6} />
              <h2 className="mt-5 font-display text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-[#121317]">
                Built around consent and verifiable truth.
              </h2>
              <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-[#4F545A]">
                No stealth overlays, no black-box accusations, and no fabricated claims. Every workflow keeps permissions explicit and records auditable.
              </p>
            </RevealOnScroll>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-8">
              {[
                {
                  title: 'Zero stealth or evasion',
                  body: 'All live coaching and integrity monitoring remain visibly disclosed and explicitly opted in.',
                },
                {
                  title: 'No invented biography',
                  body: 'Generated drafts separate verified resume facts from open placeholders requiring confirmation.',
                },
                {
                  title: 'Private by default',
                  body: 'Raw audio is never stored by default and candidate transcripts are excluded from model training.',
                },
                {
                  title: 'Full export & deletion',
                  body: 'Inspect stored data categories, download portable JSON exports, and delete records anytime.',
                },
              ].map((item, idx) => (
                <RevealOnScroll key={item.title} delay={idx * 0.05}>
                  <div className="pt-5 border-t border-[#121317]/[0.12]">
                    <h3 className="text-sm font-medium text-[#121317]">{item.title}</h3>
                    <p className="mt-2 text-sm text-[#4F545A] leading-relaxed">{item.body}</p>
                  </div>
                </RevealOnScroll>
              ))}
            </div>
          </div>
        </section>

        <div className="max-w-5xl mx-auto px-6">
          <div className="landing-feathered-rule" />
        </div>

        {/* Clean Translucent Plans Grid */}
        <section id="pricing" className="max-w-6xl mx-auto px-6 py-24 lg:py-28 scroll-mt-16">
          <RevealOnScroll className="max-w-2xl mb-14">
            <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-[#121317]">
              Straightforward plans with clear quotas.
            </h2>
          </RevealOnScroll>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {(['free', 'pro', 'team'] as const).map((tier, idx) => {
              const p = PLAN_LIMITS[tier];
              const featured = tier === 'pro';
              return (
                <RevealOnScroll key={tier} delay={idx * 0.06}>
                  <div
                    className={`h-full rounded-2xl p-8 flex flex-col justify-between surface-interactive ${
                      featured ? 'landing-glass-strong shadow-editorial-lg' : 'landing-glass-card'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-xl font-medium text-[#121317]">{p.label}</h3>
                        {featured && (
                          <span className="text-xs font-medium text-[#4F545A]">Popular</span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-[#4F545A]">{p.audience}</p>
                      <p className="mt-6 font-display text-3xl font-medium text-[#121317] tabular-nums">
                        {p.price}
                      </p>

                      <dl className="mt-6 py-4 border-y border-[#121317]/[0.08] grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <dt className="text-[#545960]">Mocks / mo</dt>
                          <dd className="mt-1 font-mono font-medium text-[#121317] tabular-nums">{p.mockSessions}</dd>
                        </div>
                        <div>
                          <dt className="text-[#545960]">AI requests</dt>
                          <dd className="mt-1 font-mono font-medium text-[#121317] tabular-nums">{p.aiCalls}</dd>
                        </div>
                        <div>
                          <dt className="text-[#545960]">Speech mins</dt>
                          <dd className="mt-1 font-mono font-medium text-[#121317] tabular-nums">{p.speechMinutes}</dd>
                        </div>
                      </dl>

                      <ul className="mt-6 space-y-3 text-sm text-[#4F545A]">
                        {p.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2.5">
                            <Check className="w-4 h-4 text-[#121317] shrink-0 mt-0.5" strokeWidth={1.8} />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={handleSignIn}
                      className={`mt-8 w-full py-2.5 px-4 rounded-full text-sm font-medium transition-colors ${
                        featured
                          ? 'bg-[#121317] text-white hover:bg-[#2A2C32]'
                          : 'bg-white/60 text-[#121317] border border-[#121317]/15 hover:bg-white/90'
                      }`}
                    >
                      {tier === 'free' ? 'Start free' : 'Select plan'}
                    </button>
                  </div>
                </RevealOnScroll>
              );
            })}
          </div>
        </section>

        {/* Quiet FAQ Flowing Directly on Canvas */}
        <section id="faq" className="max-w-3xl mx-auto px-6 pb-24 scroll-mt-16">
          <RevealOnScroll>
            <h2 className="font-display text-3xl font-medium tracking-[-0.03em] text-[#121317]">
              Questions
            </h2>
          </RevealOnScroll>
          <div className="mt-8 divide-y divide-[#121317]/[0.09] border-y border-[#121317]/[0.09]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left text-[15px] font-medium text-[#121317] hover:text-[#4F545A] transition-colors"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-[#545960] transition-transform duration-300 ${
                        isOpen ? 'rotate-180 text-[#121317]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: EASE_EDITORIAL }}
                        className="overflow-hidden"
                      >
                        <p className="pb-5 text-sm leading-relaxed text-[#4F545A]">{item.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>

        {/* Minimal Centered Closing CTA (No Boxed Section Fill) */}
        <section className="max-w-4xl mx-auto px-6 pt-12 pb-28 text-center">
          <RevealOnScroll>
            <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.035em] text-[#121317]">
              Ready when you are.
            </h2>
            <p className="mt-4 text-base text-[#4F545A]">
              Create a pipeline, invite your first candidate, and review structured evidence in minutes.
            </p>
            <button
              type="button"
              onClick={handleSignIn}
              className="mt-8 inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#121317] hover:bg-[#2A2C32] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <span>Open workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </RevealOnScroll>
        </section>
      </main>

      <footer className="relative z-10">
        <div className="max-w-6xl mx-auto px-6">
          <div className="landing-feathered-rule" />
        </div>
        <div className="max-w-6xl mx-auto px-6 py-9 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px] text-[#545960]">
          <span className="font-display font-medium text-[#121317]">InterviewOS</span>
          <div className="flex items-center gap-6">
            <a href="#preview" className="hover:text-[#121317] transition-colors">Product</a>
            <a href="#capabilities" className="hover:text-[#121317] transition-colors">Capabilities</a>
            <a href="#trust" className="hover:text-[#121317] transition-colors">Trust</a>
            <a href="#pricing" className="hover:text-[#121317] transition-colors">Pricing</a>
          </div>
          <span>© 2026 InterviewOS</span>
        </div>
      </footer>
    </div>
  );
}
