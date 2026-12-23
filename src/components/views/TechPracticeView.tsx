import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Play, Sparkles, ImagePlus, Compass } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { analyzeScreenshotApi, techReviewApi } from '../../lib/api';
import { CASE_PROMPTS, CODING_PROBLEMS, SYSTEM_DESIGN_PROMPTS } from '../../lib/constants';
import { incrementUsage, recordConsent } from '../../lib/firestoreService';
import { EASE_EDITORIAL } from '../MotionPrimitives';
import { InterviewerStage } from '../interviewer/InterviewerStage';
import { useInterviewerVoice } from '../../hooks/useInterviewerVoice';

export function TechPracticeView() {
  const { firebaseUser, profile, jobTargets, activeTargetId, featureFlags, refreshCoreData, notify } = useApp();
  const [track, setTrack] = useState<'coding' | 'system_design' | 'case'>('coding');
  const activeTarget = jobTargets.find((t) => t.id === activeTargetId) || jobTargets[0];
  const voice = useInterviewerVoice();

  // Coding state
  const [codingIdx, setCodingIdx] = useState(0);
  const [code, setCode] = useState(CODING_PROBLEMS[0].starterCode);
  const [sandboxOutput, setSandboxOutput] = useState<string>('');
  const [runningCode, setRunningCode] = useState(false);

  // System Design / Case state
  const [sdIdx, setSdIdx] = useState(0);
  const [sdNotes, setSdNotes] = useState(
    'Requirements:\n- Functional:\n- Non-functional (p95 latency, privacy, availability):\n\nScale Assumptions:\n- Concurrent sessions:\n\nCore Components:\n- Client -> API Gateway -> Worker Queue -> Store\n\nTrade-offs & Failure Modes:\n- '
  );
  const [caseIdx, setCaseIdx] = useState(0);
  const [caseNotes, setCaseNotes] = useState(
    'Problem Decomposition:\n- \n\nKey Assumptions:\n- \n\nQuantitative Framing:\n- \n\nRecommendation & Next Experiment:\n- '
  );

  // AI review state
  const [review, setReview] = useState<Awaited<ReturnType<typeof techReviewApi>> | null>(null);
  const [reviewing, setReviewing] = useState(false);

  // Screenshot practice import (FR-TECH-006)
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [shotPreview, setShotPreview] = useState<string | null>(null);
  const [shotMime, setShotMime] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [shotBase64, setShotBase64] = useState('');
  const [shotConfirmed, setShotConfirmed] = useState(false);
  const [shotNote, setShotNote] = useState('');
  const [shotResult, setShotResult] = useState<Awaited<ReturnType<typeof analyzeScreenshotApi>> | null>(null);
  const [analyzingShot, setAnalyzingShot] = useState(false);

  const runInSandbox = () => {
    if (!featureFlags.codingSandboxEnabled) {
      notify('Code execution sandbox is currently disabled by administrator policy.', 'info');
      return;
    }
    setRunningCode(true);
    setSandboxOutput('Executing inside isolated iframe sandbox...');

    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.display = 'none';
    const token = `sb_${Math.random().toString(36).slice(2)}`;

    let finished = false;
    const timeout = setTimeout(() => {
      if (finished) return;
      finished = true;
      window.removeEventListener('message', onMsg);
      iframe.remove();
      setSandboxOutput('Execution timed out (2s safety limit). Check for infinite loops.');
      setRunningCode(false);
    }, 2000);

    const onMsg = (e: MessageEvent) => {
      if (!e.data || e.data.token !== token) return;
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      window.removeEventListener('message', onMsg);
      iframe.remove();
      if (e.data.error) {
        setSandboxOutput(`Error: ${e.data.error}`);
      } else {
        setSandboxOutput(JSON.stringify(e.data.result, null, 2));
      }
      setRunningCode(false);
    };
    window.addEventListener('message', onMsg);

    // Strictly isolated srcdoc: no allow-same-origin, zero network/parent DOM access
    iframe.srcdoc = `<script>
      try {
        const fn = new Function(${JSON.stringify(code)});
        const res = fn();
        parent.postMessage({ token: ${JSON.stringify(token)}, result: res }, '*');
      } catch (err) {
        parent.postMessage({ token: ${JSON.stringify(token)}, error: String(err && err.message ? err.message : err) }, '*');
      }
    <\/script>`;
    document.body.appendChild(iframe);
  };

  const handleRequestReview = async (copilotMode: 'checkpoint' | 'review' = 'review') => {
    if (!firebaseUser) return;
    setReviewing(true);
    if (copilotMode === 'review') setReview(null);
    try {
      const promptTitle =
        track === 'coding'
          ? CODING_PROBLEMS[codingIdx].title
          : track === 'system_design'
          ? SYSTEM_DESIGN_PROMPTS[sdIdx].title
          : CASE_PROMPTS[caseIdx].title;
      const promptDetails =
        track === 'coding'
          ? `${CODING_PROBLEMS[codingIdx].constraints} Examples: ${CODING_PROBLEMS[codingIdx].examples}`
          : track === 'system_design'
          ? SYSTEM_DESIGN_PROMPTS[sdIdx].scope
          : CASE_PROMPTS[caseIdx].scope;
      const submission = track === 'coding' ? code : track === 'system_design' ? sdNotes : caseNotes;

      const res = await techReviewApi({
        track,
        promptTitle,
        promptDetails,
        submission,
        language: track === 'coding' ? 'JavaScript' : undefined,
        copilotMode,
        targetCompany: activeTarget?.company,
        targetVersion: activeTarget?.activeJdVersion,
      });
      setReview(res);
      if (res.probingQuestion && copilotMode === 'checkpoint') {
        voice.speak(res.probingQuestion, 'Systems Architect', true);
      }
      await incrementUsage(firebaseUser.uid, 'tech_review', 1, `${track} (${copilotMode}): ${promptTitle}`);
      await refreshCoreData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Review failed.', 'error');
    } finally {
      setReviewing(false);
    }
  };

  const handleScreenshotFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      notify('Choose a PNG, JPEG, or WebP screenshot.', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      notify('Image must be 4 MB or smaller.', 'error');
      return;
    }
    setShotMime(file.type as 'image/png' | 'image/jpeg' | 'image/webp');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setShotPreview(dataUrl);
      setShotBase64(dataUrl.includes(',') ? dataUrl.split(',')[1] : '');
      setShotConfirmed(false);
      setShotResult(null);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeScreenshot = async () => {
    if (!firebaseUser || !shotBase64 || !shotConfirmed) return;
    setAnalyzingShot(true);
    try {
      await recordConsent(firebaseUser.uid, 'screenshot_analysis', 'granted', 'Practice screenshot review');
      const res = await analyzeScreenshotApi({
        mimeType: shotMime,
        imageBase64: shotBase64,
        contextNote: shotNote.trim() || undefined,
        userConfirmedPracticeOnly: true,
      });
      setShotResult(res);
      await incrementUsage(firebaseUser.uid, 'tech_review', 1, 'Practice screenshot analysis');
      await refreshCoreData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Screenshot analysis failed.', 'error');
    } finally {
      setAnalyzingShot(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Technical & Case Practice
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Reviews emphasize trade-offs, complexity, assumptions, and edge cases rather than giving away a final answer.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          {[
            { id: 'coding', label: 'Coding' },
            { id: 'system_design', label: 'System Design' },
            { id: 'case', label: 'Case Study' },
          ].map((tab) => {
            const isSelected = track === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTrack(tab.id as typeof track);
                  setReview(null);
                }}
                className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  isSelected ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="tech-track-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-white rounded-lg shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Systems Architect Co-Pilot */}
      <InterviewerStage
        persona="Systems Architect"
        cue={reviewing ? 'think' : voice.speaking ? 'speak' : review?.probingQuestion ? 'nod' : 'idle'}
        speaking={voice.speaking}
        audioLevelRef={voice.audioLevelRef}
        reducedMotion={profile?.reducedMotion}
        latencyMs={review?.latencyMs ?? voice.ttsLatencyMs}
        connectionState={voice.usingFallback ? 'fallback' : 'connected'}
        captionText={review?.probingQuestion || undefined}
        compact
      />

      {/* Coding Track */}
      <AnimatePresence mode="wait">
      {track === 'coding' && (
        <motion.section
          key="coding-track"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
          className="bg-white border border-slate-200/90 rounded-2xl p-6 space-y-5 shadow-editorial"
        >
          <div className="flex flex-wrap gap-2">
            {CODING_PROBLEMS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setCodingIdx(i);
                  setCode(p.starterCode);
                  setSandboxOutput('');
                  setReview(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  codingIdx === i ? 'border-[#141413] text-[#1C453E] bg-[#141413]/5' : 'border-slate-200 text-slate-700'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
            <p className="font-semibold text-slate-900">
              {CODING_PROBLEMS[codingIdx].title}{' '}
              <span className="font-normal text-xs text-slate-500">· {CODING_PROBLEMS[codingIdx].difficulty}</span>
            </p>
            <p className="text-xs text-slate-700">{CODING_PROBLEMS[codingIdx].constraints}</p>
            <p className="text-xs font-mono text-slate-600">Example: {CODING_PROBLEMS[codingIdx].examples}</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="code-editor">
              JavaScript solution (isolated sandbox with 2s timeout, no outbound network)
            </label>
            <textarea
              id="code-editor"
              rows={12}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="w-full px-4 py-3 font-mono text-xs bg-slate-900 text-slate-100 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-[#141413]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={runInSandbox}
              disabled={runningCode}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              <span>{runningCode ? 'Running...' : 'Run in Sandbox'}</span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleRequestReview('checkpoint')}
                disabled={reviewing}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#1C453E] bg-[#141413]/8 border border-[#141413]/25 rounded-lg hover:bg-[#141413]/14 disabled:opacity-60"
              >
                <Compass className="w-4 h-4" />
                <span>{reviewing ? 'Checking...' : 'Live Co-Pilot Check'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleRequestReview('review')}
                disabled={reviewing}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>{reviewing ? 'Reviewing...' : 'Trade-Off Review'}</span>
              </button>
            </div>
          </div>

          {sandboxOutput && (
            <pre className="p-4 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs text-slate-800 overflow-x-auto">
              {sandboxOutput}
            </pre>
          )}
        </motion.section>
      )}

      {/* System Design Track */}
      {track === 'system_design' && (
        <motion.section
          key="system-design-track"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
          className="bg-white border border-slate-200/90 rounded-2xl p-6 space-y-5 shadow-editorial"
        >
          <div className="flex flex-wrap gap-2">
            {SYSTEM_DESIGN_PROMPTS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSdIdx(i);
                  setReview(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  sdIdx === i ? 'border-[#141413] text-[#1C453E] bg-[#141413]/5' : 'border-slate-200 text-slate-700'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4">
            {SYSTEM_DESIGN_PROMPTS[sdIdx].scope}
          </p>
          <textarea
            rows={10}
            value={sdNotes}
            onChange={(e) => setSdNotes(e.target.value)}
            className="w-full px-4 py-3 text-sm font-mono border border-slate-200 rounded-xl"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => handleRequestReview('checkpoint')}
              disabled={reviewing}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#1C453E] bg-[#141413]/8 border border-[#141413]/25 rounded-lg hover:bg-[#141413]/14 disabled:opacity-60"
            >
              <Compass className="w-4 h-4" />
              <span>{reviewing ? 'Checking...' : 'Live Co-Pilot Check'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleRequestReview('review')}
              disabled={reviewing}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{reviewing ? 'Reviewing Architecture...' : 'Review Architecture & Trade-Offs'}</span>
            </button>
          </div>
        </motion.section>
      )}

      {/* Case Track */}
      {track === 'case' && (
        <motion.section
          key="case-track"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.24, ease: EASE_EDITORIAL }}
          className="bg-white border border-slate-200/90 rounded-2xl p-6 space-y-5 shadow-editorial"
        >
          <div className="flex flex-wrap gap-2">
            {CASE_PROMPTS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setCaseIdx(i);
                  setReview(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  caseIdx === i ? 'border-[#141413] text-[#1C453E] bg-[#141413]/5' : 'border-slate-200 text-slate-700'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4">
            {CASE_PROMPTS[caseIdx].scope}
          </p>
          <textarea
            rows={10}
            value={caseNotes}
            onChange={(e) => setCaseNotes(e.target.value)}
            className="w-full px-4 py-3 text-sm border border-slate-200 rounded-xl"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => handleRequestReview('checkpoint')}
              disabled={reviewing}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#1C453E] bg-[#141413]/8 border border-[#141413]/25 rounded-lg hover:bg-[#141413]/14 disabled:opacity-60"
            >
              <Compass className="w-4 h-4" />
              <span>{reviewing ? 'Checking...' : 'Live Co-Pilot Check'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleRequestReview('review')}
              disabled={reviewing}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              <span>{reviewing ? 'Reviewing Case...' : 'Review Structure & Assumptions'}</span>
            </button>
          </div>
        </motion.section>
      )}
      </AnimatePresence>

      {/* AI Review Output */}
      <AnimatePresence>
        {review && (
          <motion.section
            key="tech-review-output"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
            className="bg-white border border-[#141413]/35 rounded-2xl p-6 space-y-4 text-sm shadow-editorial"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900">Structured coaching review</h2>
              {review.microCues && review.microCues.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {review.microCues.map((cue) => (
                    <span
                      key={cue}
                      className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-[#141413]/8 text-[#1C453E] border border-[#141413]/15"
                    >
                      {cue}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {review.probingQuestion && (
              <div className="p-3.5 rounded-xl bg-[#0B1220] text-white text-xs space-y-1">
                <p className="font-semibold uppercase tracking-[0.06em] text-[#D4B483] text-[10px]">
                  Co-pilot probing question
                </p>
                <p className="text-sm leading-relaxed text-slate-100">{review.probingQuestion}</p>
              </div>
            )}
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <span className="font-semibold text-slate-900">Complexity / Scale notes:</span> {review.complexityOrScaleNotes}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div>
                <p className="font-semibold text-emerald-800 mb-1.5">Strengths</p>
                <ul className="space-y-1 text-slate-700">{review.strengths.map((s) => <li key={s}>· {s}</li>)}</ul>
              </div>
              <div>
                <p className="font-semibold text-slate-900 mb-1.5">Trade-offs to discuss</p>
                <ul className="space-y-1 text-slate-700">{review.tradeOffs.map((s) => <li key={s}>· {s}</li>)}</ul>
              </div>
              <div>
                <p className="font-semibold text-amber-800 mb-1.5">Edge cases & risks</p>
                <ul className="space-y-1 text-slate-700">{review.edgeCasesAndRisks.map((s) => <li key={s}>· {s}</li>)}</ul>
              </div>
              <div>
                <p className="font-semibold text-[#1C453E] mb-1.5">Next practice steps</p>
                <ul className="space-y-1 text-slate-700">{review.suggestedNextSteps.map((s) => <li key={s}>· {s}</li>)}</ul>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* User-Initiated Screenshot Import (FR-TECH-006) */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Practice screenshot import (explicit confirmation)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a diagram or practice problem screenshot for study critique. Images are never captured automatically.
            </p>
          </div>
          <div>
            <input
              ref={fileRef}
              id="shot-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleScreenshotFile}
              className="sr-only"
            />
            <label
              htmlFor="shot-upload"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              Select Screenshot
            </label>
          </div>
        </div>

        {shotPreview && (
          <div className="space-y-4 pt-3 border-t border-slate-200">
            <img
              src={shotPreview}
              alt="Preview of practice screenshot before submission"
              className="max-h-64 rounded-lg border border-slate-200 object-contain"
            />
            <input
              type="text"
              value={shotNote}
              onChange={(e) => setShotNote(e.target.value)}
              placeholder="Optional question or focus area for this diagram/problem..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={shotConfirmed}
                onChange={(e) => setShotConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#1C453E]"
              />
              <span>I confirm this screenshot is strictly for self-study or permitted coaching and does not involve an active proctored assessment.</span>
            </label>
            <button
              type="button"
              onClick={handleAnalyzeScreenshot}
              disabled={!shotConfirmed || analyzingShot}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-50"
            >
              {analyzingShot ? 'Analyzing...' : 'Confirm & Analyze Screenshot'}
            </button>
          </div>
        )}

        <AnimatePresence>
          {shotResult && (
            <motion.div
              key="shot-result"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700"
            >
              <p className="font-semibold text-slate-900">{shotResult.summary}</p>
              <p><span className="font-semibold">Constraints:</span> {shotResult.constraints.join(' · ')}</p>
              <p><span className="font-semibold">Approach:</span> {shotResult.approachOutline.join(' -> ')}</p>
              <p><span className="font-semibold">Edge cases:</span> {shotResult.edgeCases.join(' · ')}</p>
              <p className="text-amber-800">{shotResult.uncertaintyNote}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
}
