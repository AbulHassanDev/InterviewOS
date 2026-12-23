import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShieldAlert, Mic, MicOff, Square, Sparkles } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { liveCoachSuggestApi } from '../../lib/api';
import { AudioWaveform, EASE_EDITORIAL } from '../MotionPrimitives';
import { InterviewerStage } from '../interviewer/InterviewerStage';
import {
  addSessionTurn,
  createSession,
  incrementUsage,
  recordConsent,
  updateSession,
} from '../../lib/firestoreService';

type SpeechRecInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function LiveCoachView() {
  const { firebaseUser, profile, jobTargets, resumes, activeTargetId, featureFlags, refreshCoreData, notify } = useApp();

  // Policy & Consent Checklist (FR-LIVE-001–007)
  const [policyDecision, setPolicyDecision] = useState<'unset' | 'permitted' | 'prohibited'>('unset');
  const [participantsInformed, setParticipantsInformed] = useState(false);
  const [audioPermissionAck, setAudioPermissionAck] = useState(false);
  const [personalNotes, setPersonalNotes] = useState('');

  // Live session state
  const [active, setActive] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [manualExcerpt, setManualExcerpt] = useState('');
  const [suggestion, setSuggestion] = useState<Awaited<ReturnType<typeof liveCoachSuggestApi>> | null>(null);
  const [loadingSug, setLoadingSug] = useState(false);
  const [micActive, setMicActive] = useState(false);

  const recRef = useRef<SpeechRecInstance | null>(null);
  const seqRef = useRef(0);

  const activeTarget = jobTargets.find((t) => t.id === activeTargetId) || jobTargets[0];
  const activeResume = resumes.find((r) => r.isActive) || resumes[0];

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  if (!featureFlags.liveCoachingEnabled) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
        <h1 className="font-display text-xl font-semibold text-slate-900">
          Live coaching is currently paused
        </h1>
        <p className="text-sm text-slate-600">
          An administrator has temporarily disabled live coaching via feature controls. Standard mock interviews remain available.
        </p>
      </div>
    );
  }

  const canStart =
    policyDecision === 'permitted' && participantsInformed && audioPermissionAck;

  const handleStart = async () => {
    if (!firebaseUser || !canStart) return;
    await recordConsent(firebaseUser.uid, 'live_coaching', 'granted', 'Permitted web coaching checklist confirmed');
    const sid = await createSession(firebaseUser.uid, {
      targetId: activeTarget?.id || '',
      title: `Permitted Live Coach${activeTarget ? ` — ${activeTarget.company}` : ''}`,
      mode: 'live_coach',
      interviewType: 'mixed',
      difficulty: 'intermediate',
      status: 'ACTIVE',
      targetQuestions: 5,
      turnCount: 0,
      feedbackStatus: 'none',
      consentConfirmed: true,
      audioStorageEnabled: false, // FR-LIVE-005: off by default
    });
    setSessionId(sid);
    setActive(true);
    setTranscript('');
    setSuggestion(null);
    seqRef.current = 0;
    notify('Permitted coaching session started. Audio recording is OFF by default.', 'info');
  };

  const handleStop = async () => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    setMicActive(false);
    setActive(false);
    if (firebaseUser && sessionId) {
      await updateSession(firebaseUser.uid, sessionId, {
        status: 'COMPLETED',
        turnCount: seqRef.current,
      });
      await refreshCoreData();
    }
    notify('Live coaching stopped immediately. Text transcript saved per your retention setting.', 'success');
  };

  const toggleMic = () => {
    if (micActive) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setMicActive(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecInstance; webkitSpeechRecognition?: new () => SpeechRecInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecInstance }).webkitSpeechRecognition;
    if (!SpeechRec) {
      notify('Browser live transcription unavailable — paste or type excerpts manually below.', 'info');
      return;
    }
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      for (let i = 0; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          const line = e.results[i][0].transcript.trim();
          if (line) setTranscript((prev) => `${prev ? `${prev}\n` : ''}${line}`);
        }
      }
    };
    rec.onend = () => setMicActive(false);
    rec.start();
    recRef.current = rec;
    setMicActive(true);
  };

  const requestSuggestion = async () => {
    const excerpt = (manualExcerpt.trim() || transcript.slice(-1500)).trim();
    if (!firebaseUser || !sessionId || excerpt.length < 5) {
      notify('Capture or enter at least a brief question excerpt first.', 'info');
      return;
    }
    setLoadingSug(true);
    try {
      const res = await liveCoachSuggestApi({
        transcriptExcerpt: excerpt,
        resumeText: activeResume?.rawText,
        jdText: activeTarget?.jdText,
        personalNotes: personalNotes.trim() || undefined,
        consentAcknowledged: true,
        policyPermitsAssistance: true,
      });
      setSuggestion(res);
      await addSessionTurn(firebaseUser.uid, sessionId, {
        sequence: seqRef.current++,
        speaker: 'coach',
        source: 'ai',
        originalText: `${res.detectedQuestion} -> ${res.talkingPoints.join(' | ')}`,
        timestampMs: Date.now(),
      });
      await incrementUsage(firebaseUser.uid, 'live_coach_prompt', 1, 'Consent-based live coach prompt');
      await refreshCoreData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suggestion failed.', 'error');
    } finally {
      setLoadingSug(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Permitted Live Coach
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Transparent, visibly indicated coaching strictly for scenarios where all participants are informed and policy allows assistance.
        </p>
      </div>

      {/* Persistent Active Indicator (FR-LIVE-001 & FR-LIVE-008) */}
      <AnimatePresence>
        {active && (
          <motion.div
            key="live-coach-banner"
            role="status"
            aria-live="assertive"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
            className="bg-[#0B1220] bg-dark-grid border border-slate-800 text-white rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-editorial-lg"
          >
            <div className="flex items-center gap-3 text-sm font-medium">
              <AudioWaveform active={micActive} bars={8} colorClass="bg-[#D4B483]" heightClass="h-4" />
              <span>LIVE COACHING ACTIVE — {micActive ? 'Microphone Listening' : 'Manual Excerpt Mode'}</span>
              <span className="text-xs text-slate-300">Audio storage: OFF</span>
            </div>
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop Session Immediately</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {!active ? (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-950">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
            <p className="leading-relaxed">
              <strong>Ethical policy notice:</strong> InterviewOS never hides from screen sharing, bypasses proctoring controls, or records covertly. Use this workspace only when permitted by the interviewer, employer, school, or assessment provider.
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-900">1. Does the session policy permit AI coaching assistance?</p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setPolicyDecision('permitted')}
                className={`px-4 py-2 text-xs font-medium rounded-lg border ${
                  policyDecision === 'permitted'
                    ? 'border-[#141413] bg-[#141413]/10 text-[#1C453E]'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                Yes — policy explicitly permits assistance
              </button>
              <button
                type="button"
                onClick={() => setPolicyDecision('prohibited')}
                className={`px-4 py-2 text-xs font-medium rounded-lg border ${
                  policyDecision === 'prohibited'
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                No / Unsure — assistance is prohibited
              </button>
            </div>
          </div>

          {policyDecision === 'prohibited' && (
            <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900">
              Live coaching is blocked because assistance is prohibited or unconfirmed. Use Mock Interview, Question Bank, or Answer Library to prepare beforehand instead.
            </div>
          )}

          <div className="space-y-3 pt-2 border-t border-slate-200">
            <p className="text-sm font-semibold text-slate-900">2. Mandatory consent checklist</p>
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={participantsInformed}
                onChange={(e) => setParticipantsInformed(e.target.checked)}
                className="mt-1 accent-[#1C453E]"
              />
              <span>All relevant participants have been informed where required.</span>
            </label>
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={audioPermissionAck}
                onChange={(e) => setAudioPermissionAck(e.target.checked)}
                className="mt-1 accent-[#1C453E]"
              />
              <span>I understand raw audio storage is off by default and an active session banner remains visible.</span>
            </label>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200">
            <label className="block text-xs font-medium text-slate-700" htmlFor="lc-notes">
              Context pack notes (optional — paired with {activeResume?.fileName || 'no resume'} and {activeTarget?.company || 'no target'})
            </label>
            <textarea
              id="lc-notes"
              rows={3}
              value={personalNotes}
              onChange={(e) => setPersonalNotes(e.target.value)}
              placeholder="Personal reminders, verified project facts, or topics you want to recall..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleStart}
              disabled={!canStart}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-40"
            >
              Start Visible Coaching Session
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-5">
          {/* Optional Collapsible 3D/2D Companion Stage (starts collapsed to keep live coach uncluttered) */}
          <InterviewerStage
            persona="Behavioral Lead"
            cue={loadingSug ? 'think' : micActive ? 'listen' : suggestion ? 'nod' : 'idle'}
            speaking={false}
            reducedMotion={profile?.reducedMotion}
            compact
            defaultCollapsed
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900">Transcript stream</h2>
              <button
                type="button"
                onClick={toggleMic}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ${
                  micActive ? 'bg-red-50 border-red-200 text-red-800' : 'border-slate-200 text-slate-700'
                }`}
              >
                {micActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{micActive ? 'Pause Mic' : 'Enable Mic'}</span>
              </button>
            </div>
            <div className="h-44 overflow-y-auto p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap">
              {transcript || 'Live transcription will appear here when microphone is enabled, or type a question excerpt below.'}
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700" htmlFor="lc-excerpt">
                Manual question excerpt
              </label>
              <textarea
                id="lc-excerpt"
                rows={3}
                value={manualExcerpt}
                onChange={(e) => setManualExcerpt(e.target.value)}
                placeholder="Paste or type the discussion prompt for talking points..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={requestSuggestion}
                disabled={loadingSug}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#141413] rounded-lg hover:bg-[#292524] disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{loadingSug ? 'Drafting Talking Points...' : 'Generate Grounded Talking Points'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4 shadow-editorial">
            <h2 className="font-display text-sm font-semibold text-slate-900">Coaching talking points</h2>
            <AnimatePresence mode="wait">
              {!suggestion ? (
                <motion.p
                  key="no-suggestion"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-xs text-slate-500"
                >
                  Suggestions will appear here with provenance references and confidence ratings. Nothing is fabricated.
                </motion.p>
              ) : (
                <motion.div
                  key={suggestion.detectedQuestion}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3, ease: EASE_EDITORIAL }}
                  className="space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <span className="font-semibold text-slate-900">{suggestion.detectedQuestion}</span>
                    <span className="font-mono text-slate-500 shrink-0">Confidence: {suggestion.confidence}</span>
                  </div>
                  <ul className="space-y-2 text-slate-800 text-sm">
                    {suggestion.talkingPoints.map((tp) => (
                      <li key={tp}>· {tp}</li>
                    ))}
                  </ul>
                  {suggestion.evidenceReferences.length > 0 && (
                    <p className="text-emerald-800 pt-2 border-t border-slate-100">
                      <span className="font-semibold">Evidence used:</span> {suggestion.evidenceReferences.join(' · ')}
                    </p>
                  )}
                  <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    {suggestion.uncertaintyWarning}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
