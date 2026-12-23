import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  CameraOff,
  Captions,
  CaptionsOff,
  Check,
  Code2,
  Lightbulb,
  MessageSquareText,
  Mic,
  MicOff,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
  Edit3,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { useEnterprise } from '../../contexts/EnterpriseContext';
import { feedbackReportApi, integritySummaryApi, mockHintApi, mockTurnApi } from '../../lib/api';
import { AudioWaveform, EASE_EDITORIAL } from '../MotionPrimitives';
import { FluidVoiceOrb, type OrbActivityState } from '../interviewer/FluidVoiceOrb';
import { PERSONA_LIST, resolvePersonaConfig } from '../interviewer/personas';
import { useInterviewerVoice } from '../../hooks/useInterviewerVoice';
import { useGeminiLiveSession } from '../../hooks/useGeminiLiveSession';
import { useIntegrityMonitor } from '../../hooks/useIntegrityMonitor';
import {
  addSessionTurn,
  correctTurnTranscript,
  createSession,
  incrementUsage,
  recordConsent,
  saveFeedbackReport,
  updateSession,
} from '../../lib/firestoreService';
import type { Difficulty, SessionStatus } from '../../types/interviewos';
import type { HiringPipeline, IntegritySignalEvent } from '../../types/enterprise';

export interface MockInterviewProps {
  invitePipeline?: HiringPipeline;
  inviteCode?: string;
  candidateIdentity?: {
    name: string;
    email: string;
    webcamOptedIn: boolean;
    integrityConsented: boolean;
  };
  onInviteComplete?: () => void;
}

interface LocalTurn {
  id: string;
  sequence: number;
  speaker: 'interviewer' | 'candidate' | 'coach';
  source: 'text' | 'voice' | 'ai';
  originalText: string;
  correctedText?: string;
  isFollowUp?: boolean;
  timestampMs: number;
}

type StudioMode = 'live_voice' | 'turn_mode';
type DrawerTab = 'transcript' | 'coaching' | 'ide';

type SpeechRecInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function MockInterviewView({
  invitePipeline,
  inviteCode,
  candidateIdentity,
  onInviteComplete,
}: MockInterviewProps = {}) {
  const {
    firebaseUser,
    profile,
    jobTargets,
    resumes,
    activeTargetId,
    preferredPersona,
    setPreferredPersona,
    featureFlags,
    refreshCoreData,
    notify,
    setActiveView,
  } = useApp();
  const { pipelines, selectedPipelineId, submitEvaluation, workspace } = useEnterprise();

  const boundPipeline =
    invitePipeline ||
    (selectedPipelineId ? pipelines.find((p) => p.id === selectedPipelineId) : undefined);
  const effectiveInviteCode = inviteCode || invitePipeline?.inviteCode;

  // Launchpad configuration
  const [persona, setPersona] = useState<string>(
    () => resolvePersonaConfig(boundPipeline?.persona || preferredPersona).label
  );
  const [interviewType, setInterviewType] = useState<
    'behavioral' | 'technical' | 'system_design' | 'case' | 'leadership' | 'mixed'
  >(() => boundPipeline?.track || resolvePersonaConfig(preferredPersona).defaultInterviewType);
  const [difficulty, setDifficulty] = useState<Difficulty>('intermediate');
  const [targetQuestions, setTargetQuestions] = useState(boundPipeline?.targetQuestions || 4);
  const [studioMode, setStudioMode] = useState<StudioMode>('live_voice');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [focusGuardEnabled, setFocusGuardEnabled] = useState(
    Boolean(candidateIdentity?.integrityConsented || boundPipeline)
  );
  const [pendingVerifyCue, setPendingVerifyCue] = useState<string | null>(null);

  useEffect(() => {
    if (boundPipeline) {
      setPersona(resolvePersonaConfig(boundPipeline.persona).label);
      setInterviewType(boundPipeline.track);
      setTargetQuestions(boundPipeline.targetQuestions);
      return;
    }
    const resolved = resolvePersonaConfig(preferredPersona);
    if (resolved.label !== persona) {
      setPersona(resolved.label);
      setInterviewType(resolved.defaultInterviewType);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferredPersona, boundPipeline?.id]);

  // Pre-flight audio test
  const [micTested, setMicTested] = useState<'idle' | 'ok' | 'denied'>('idle');
  const [testLevel, setTestLevel] = useState(0);
  const testStreamRef = useRef<MediaStream | null>(null);
  const testRafRef = useRef<number | null>(null);

  // Session state
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [status, setStatus] = useState<SessionStatus>('CREATED');
  const [turns, setTurns] = useState<LocalTurn[]>([]);
  const [primaryAsked, setPrimaryAsked] = useState(0);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [liveArtifact, setLiveArtifact] = useState('');
  const [artifactSynced, setArtifactSynced] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [editingTurnId, setEditingTurnId] = useState<string | null>(null);
  const [editTurnText, setEditTurnText] = useState('');

  // Room UI state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('transcript');
  const [showCaptions, setShowCaptions] = useState(true);
  const [showQuickType, setShowQuickType] = useState(false);
  const [tabBlurWarning, setTabBlurWarning] = useState(false);
  const [microFeedback, setMicroFeedback] = useState<string[]>([]);
  const [probingReason, setProbingReason] = useState('');
  const [activeHint, setActiveHint] = useState<{ hint: string; frameworkTip: string; focusDimension: string } | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [turnLatencyMs, setTurnLatencyMs] = useState<number | null>(null);
  const [pendingRetryAction, setPendingRetryAction] = useState<'next' | 'repeat' | 'skip' | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Opt-in local webcam self-view PiP (never recorded or uploaded)
  const [selfViewOn, setSelfViewOn] = useState(false);
  const selfVideoRef = useRef<HTMLVideoElement | null>(null);
  const selfStreamRef = useRef<MediaStream | null>(null);

  // Turn-mode dictation fallback
  const [listeningDictation, setListeningDictation] = useState(false);
  const recRef = useRef<SpeechRecInstance | null>(null);

  const startMsRef = useRef<number>(0);
  const sessionIdRef = useRef<string | null>(null);
  const seqRef = useRef<number>(0);
  const turnsRef = useRef<LocalTurn[]>([]);
  const userTurnLevelRef = useRef(0);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);
  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  const activeTarget = jobTargets.find((t) => t.id === activeTargetId) || jobTargets[0];
  const activeResume = resumes.find((r) => r.isActive) || resumes[0];
  const personaCfg = resolvePersonaConfig(persona);
  const lastInterviewerTurn = [...turns].reverse().find((t) => t.speaker === 'interviewer');

  // Persist a finalized live turn immediately into Firestore (immutable transcript)
  const commitLiveTurn = useCallback(
    async (speaker: 'interviewer' | 'candidate', text: string) => {
      const uid = firebaseUser?.uid;
      const sid = sessionIdRef.current;
      const clean = text.trim();
      if (!sid || !clean) return;
      const seq = seqRef.current++;
      const ts = Date.now() - startMsRef.current;
      const source = speaker === 'interviewer' ? 'ai' : 'voice';

      const optimisticId = `tmp_${seq}_${ts}`;
      const turnItem: LocalTurn = {
        id: optimisticId,
        sequence: seq,
        speaker,
        source,
        originalText: clean,
        timestampMs: ts,
      };
      setTurns((prev) => [...prev, turnItem]);

      if (!uid) return; // Guest candidate invite flow submits directly to Enterprise API on completion
      try {
        const persistedId = await addSessionTurn(uid, sid, {
          sequence: seq,
          speaker,
          source,
          originalText: clean,
          timestampMs: ts,
        });
        setTurns((prev) => prev.map((t) => (t.id === optimisticId ? { ...t, id: persistedId } : t)));
        await updateSession(uid, sid, { turnCount: seq + 1 });
      } catch (err) {
        console.error('Failed to persist live turn:', err);
      }
    },
    [firebaseUser?.uid]
  );

  const live = useGeminiLiveSession({
    onFinalTurn: (speaker, text) => {
      void commitLiveTurn(speaker, text);
    },
    onErrorMessage: (message) => {
      notify(message, 'info');
    },
  });

  const turnVoice = useInterviewerVoice();

  // Consent-gated Anti-Cheating & Integrity Monitor
  const handleAdaptiveVerify = useCallback(
    (event: IntegritySignalEvent, snippet?: string) => {
      const cue = `${event.title}: ${event.context}`;
      if (studioMode === 'live_voice' && live.connectionState === 'live') {
        live.sendVerifyProbe(cue, snippet);
      } else {
        setPendingVerifyCue(snippet ? `${cue}\nCode/Text:\n${snippet}` : cue);
      }
    },
    [studioMode, live]
  );

  const integrity = useIntegrityMonitor({
    enabled: Boolean(focusGuardEnabled || candidateIdentity?.integrityConsented),
    active: status === 'ACTIVE',
    webcamOptedIn: selfViewOn || Boolean(candidateIdentity?.webcamOptedIn && selfViewOn),
    audioMonitoringEnabled: studioMode === 'live_voice' && live.connectionState === 'live',
    videoElRef: selfVideoRef,
    audioLevelRef: live.userLevelRef,
    trackTabFocus: boundPipeline?.integrityPolicy.trackTabFocus ?? true,
    trackClipboardAndIde: boundPipeline?.integrityPolicy.trackClipboardAndIde ?? true,
    trackSecondScreen: boundPipeline?.integrityPolicy.trackSecondScreen ?? true,
    adaptiveVerifyOnPaste:
      (boundPipeline?.integrityPolicy.adaptiveVerifyOnPaste ?? true) &&
      (workspace?.adaptiveVerificationEnabled ?? true),
    onAdaptiveVerify: handleAdaptiveVerify,
  });

  // Timer
  useEffect(() => {
    if (status !== 'ACTIVE' || live.paused) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [status, live.paused]);

  // Surface latest non-low integrity event notice cleanly
  useEffect(() => {
    if (integrity.latestNotice) {
      setTabBlurWarning(true);
    }
  }, [integrity.latestNotice]);

  // Self-view webcam stream handling
  const stopSelfView = useCallback(() => {
    selfStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    selfStreamRef.current = null;
    if (selfVideoRef.current) selfVideoRef.current.srcObject = null;
    setSelfViewOn(false);
  }, []);

  const toggleSelfView = async () => {
    if (selfViewOn) {
      stopSelfView();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } },
        audio: false,
      });
      selfStreamRef.current = stream;
      setSelfViewOn(true);
    } catch {
      notify('Camera access unavailable. You can continue audio-only.', 'info');
    }
  };

  useEffect(() => {
    if (selfViewOn && selfVideoRef.current && selfStreamRef.current) {
      selfVideoRef.current.srcObject = selfStreamRef.current;
    }
  }, [selfViewOn]);

  useEffect(() => {
    return () => {
      stopMicTest();
      stopSelfView();
      stopDictation();
      live.stop();
      turnVoice.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopMicTest = () => {
    if (testRafRef.current) cancelAnimationFrame(testRafRef.current);
    testStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    testStreamRef.current = null;
    setTestLevel(0);
  };

  const runMicTest = async () => {
    if (!featureFlags.audioCaptureEnabled) {
      notify('Audio capture is disabled by administrator policy. Using Turn Mode.', 'info');
      setStudioMode('turn_mode');
      return;
    }
    try {
      stopMicTest();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      testStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setTestLevel(Math.min(100, Math.round((avg / 128) * 100)));
        testRafRef.current = requestAnimationFrame(tick);
      };
      tick();
      setMicTested('ok');
      if (firebaseUser) {
        await recordConsent(firebaseUser.uid, 'audio_capture', 'granted', 'Live Interview pre-flight check');
      }
      setTimeout(() => {
        stopMicTest();
        ctx.close().catch(() => undefined);
      }, 4000);
    } catch {
      setMicTested('denied');
      setStudioMode('turn_mode');
      notify('Microphone declined. Guided Turn Mode is ready.', 'info');
    }
  };

  const stopDictation = () => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    recRef.current = null;
    setListeningDictation(false);
  };

  const toggleDictation = () => {
    if (listeningDictation) {
      stopDictation();
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecInstance; webkitSpeechRecognition?: new () => SpeechRecInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecInstance }).webkitSpeechRecognition;
    if (!SpeechRec) {
      notify('Browser dictation unavailable. Type your response below.', 'info');
      return;
    }
    turnVoice.stop();
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      let chunk = '';
      for (let i = 0; i < e.results.length; i++) {
        if (e.results[i].isFinal) chunk += `${e.results[i][0].transcript} `;
      }
      if (chunk.trim()) {
        setDraftAnswer((prev) => `${prev ? `${prev.trim()} ` : ''}${chunk.trim()}`);
      }
    };
    rec.onerror = () => setListeningDictation(false);
    rec.onend = () => setListeningDictation(false);
    rec.start();
    recRef.current = rec;
    setListeningDictation(true);
  };

  // Start Turn Mode question turn
  const startTurnModeOpening = async (sid: string) => {
    setThinking(true);
    try {
      const effectiveRole = boundPipeline?.title || activeTarget?.role || 'Software Engineer';
      const effectiveJd = boundPipeline?.jdSummary || activeTarget?.jdText;
      const res = await mockTurnApi({
        role: effectiveRole,
        company: boundPipeline ? workspace?.name : activeTarget?.company,
        targetVersion: activeTarget?.activeJdVersion,
        interviewType,
        difficulty,
        persona,
        language: profile?.preferredLanguage || 'English',
        targetQuestions,
        primaryQuestionsAsked: 0,
        jdText: effectiveJd,
        resumeText: activeResume?.rawText,
        turns: [],
        action: 'next',
        inviteCode: effectiveInviteCode,
      });
      const ts = Date.now() - startMsRef.current;
      let tid = `turn_0_${ts}`;
      if (firebaseUser) {
        tid = await addSessionTurn(firebaseUser.uid, sid, {
          sequence: 0,
          speaker: 'interviewer',
          source: 'ai',
          originalText: res.message,
          isFollowUp: false,
          timestampMs: ts,
        });
        await updateSession(firebaseUser.uid, sid, { turnCount: 1 });
      }
      seqRef.current = 1;
      setTurns([
        {
          id: tid,
          sequence: 0,
          speaker: 'interviewer',
          source: 'ai',
          originalText: res.message,
          isFollowUp: false,
          timestampMs: ts,
        },
      ]);
      setPrimaryAsked(1);
      setTurnLatencyMs(res.latencyMs);
      setMicroFeedback(res.microFeedback || []);
      setProbingReason(res.probingReason || '');
      turnVoice.speak(res.message, persona, ttsEnabled);
    } catch (err) {
      setStatus('FAILED');
      notify(err instanceof Error ? err.message : 'Unable to start interview.', 'error');
    } finally {
      setThinking(false);
    }
  };

  const enterInterviewRoom = async () => {
    stopMicTest();
    integrity.reset();
    setPendingVerifyCue(null);
    setFeedbackError(null);
    setActiveHint(null);
    setMicroFeedback([]);
    setProbingReason('');
    setPendingRetryAction(null);
    setTabBlurWarning(false);
    setTurns([]);
    setPrimaryAsked(0);
    setElapsedSec(0);
    seqRef.current = 0;
    startMsRef.current = Date.now();

    const wantLive = studioMode === 'live_voice' && featureFlags.audioCaptureEnabled;
    const effectiveRole = boundPipeline?.title || activeTarget?.role || 'Software Engineer';
    const effectiveJd = boundPipeline?.jdSummary || activeTarget?.jdText;
    const title = boundPipeline
      ? `${boundPipeline.title} (${interviewType})`
      : activeTarget
      ? `${activeTarget.role} (${interviewType})`
      : `${personaCfg.label} Interview`;

    try {
      let sid = `invite_${Date.now()}`;
      if (firebaseUser) {
        sid = await createSession(firebaseUser.uid, {
          targetId: activeTarget?.id || '',
          title,
          mode: 'mock',
          interviewType,
          difficulty,
          persona,
          language: profile?.preferredLanguage || 'English',
          status: 'ACTIVE',
          targetQuestions,
          turnCount: 0,
          feedbackStatus: 'none',
          consentConfirmed: true,
          audioStorageEnabled: false,
        });
        await incrementUsage(firebaseUser.uid, 'mock_session', 1, title);
      }
      setSessionId(sid);
      sessionIdRef.current = sid;
      setStatus('ACTIVE');

      if (candidateIdentity?.webcamOptedIn && !selfViewOn) {
        void toggleSelfView();
      }

      if (wantLive) {
        const connected = await live.start({
          role: effectiveRole,
          company: boundPipeline ? workspace?.name : activeTarget?.company,
          targetVersion: activeTarget?.activeJdVersion,
          interviewType,
          difficulty,
          persona,
          voiceName: personaCfg.voiceName,
          language: profile?.preferredLanguage || 'English',
          targetQuestions,
          jdText: effectiveJd,
          resumeText: activeResume?.rawText,
          liveArtifact: liveArtifact.trim() || undefined,
          inviteCode: effectiveInviteCode,
          consentConfirmed: true,
        });
        if (!connected) {
          setStudioMode('turn_mode');
          await startTurnModeOpening(sid);
        }
      } else {
        setStudioMode('turn_mode');
        await startTurnModeOpening(sid);
      }
      if (firebaseUser) await refreshCoreData();
    } catch (err) {
      setStatus('FAILED');
      notify(err instanceof Error ? err.message : 'Could not launch interview room.', 'error');
    }
  };

  const switchToTurnMode = async () => {
    live.stop();
    setStudioMode('turn_mode');
    if (turns.length === 0 && sessionId) {
      await startTurnModeOpening(sessionId);
    } else {
      notify('Switched cleanly to Turn Mode. Your transcript is preserved.', 'info');
    }
  };

  const submitTurnOrLiveText = async (action: 'next' | 'repeat' | 'skip' = 'next', reuseLastTurns?: LocalTurn[]) => {
    if (!sessionId || status !== 'ACTIVE') return;
    const clean = draftAnswer.trim();

    // Hybrid typed input inside live voice call
    if (studioMode === 'live_voice' && live.connectionState === 'live' && action === 'next') {
      if (!clean) return;
      live.sendText(clean);
      setDraftAnswer('');
      setShowQuickType(false);
      return;
    }

    stopDictation();
    turnVoice.stop();
    if (!reuseLastTurns && action === 'next' && !clean) {
      notify('Speak or enter a response before submitting.', 'info');
      return;
    }

    setThinking(true);
    setActiveHint(null);
    setPendingRetryAction(null);
    try {
      let nextTurns = reuseLastTurns ? [...reuseLastTurns] : [...turns];
      let nextSeq = seqRef.current;

      if (!reuseLastTurns && action === 'next' && clean) {
        const ts = Date.now() - startMsRef.current;
        let cid = `cand_${nextSeq}_${ts}`;
        if (firebaseUser) {
          cid = await addSessionTurn(firebaseUser.uid, sessionId, {
            sequence: nextSeq,
            speaker: 'candidate',
            source: 'text',
            originalText: clean,
            timestampMs: ts,
          });
        }
        nextTurns = [
          ...nextTurns,
          { id: cid, sequence: nextSeq, speaker: 'candidate', source: 'text', originalText: clean, timestampMs: ts },
        ];
        seqRef.current = nextSeq + 1;
        nextSeq = seqRef.current;
        setDraftAnswer('');
        setTurns(nextTurns);
      }

      const verifyCue = pendingVerifyCue || undefined;
      if (verifyCue) setPendingVerifyCue(null);

      const aiRes = await mockTurnApi({
        role: boundPipeline?.title || activeTarget?.role || 'Software Engineer',
        company: boundPipeline ? workspace?.name : activeTarget?.company,
        targetVersion: activeTarget?.activeJdVersion,
        interviewType,
        difficulty,
        persona,
        language: profile?.preferredLanguage || 'English',
        targetQuestions,
        primaryQuestionsAsked: primaryAsked,
        jdText: boundPipeline?.jdSummary || activeTarget?.jdText,
        resumeText: activeResume?.rawText,
        liveArtifact: liveArtifact.trim() || undefined,
        integrityVerifyCue: verifyCue,
        turns: nextTurns.map((t) => ({ speaker: t.speaker, text: t.correctedText || t.originalText })),
        action,
        inviteCode: effectiveInviteCode,
      });

      const ts2 = Date.now() - startMsRef.current;
      let iid = `ai_${nextSeq}_${ts2}`;
      if (firebaseUser) {
        iid = await addSessionTurn(firebaseUser.uid, sessionId, {
          sequence: nextSeq,
          speaker: 'interviewer',
          source: 'ai',
          originalText: aiRes.message,
          isFollowUp: aiRes.isFollowUp,
          timestampMs: ts2,
        });
      }
      seqRef.current = nextSeq + 1;
      const updated = [
        ...nextTurns,
        {
          id: iid,
          sequence: nextSeq,
          speaker: 'interviewer' as const,
          source: 'ai' as const,
          originalText: aiRes.message,
          isFollowUp: aiRes.isFollowUp,
          timestampMs: ts2,
        },
      ];
      setTurns(updated);
      setTurnLatencyMs(aiRes.latencyMs);
      setMicroFeedback(aiRes.microFeedback || []);
      setProbingReason(aiRes.probingReason || '');
      if (!aiRes.isFollowUp && action !== 'repeat') setPrimaryAsked((p) => p + 1);
      if (firebaseUser) {
        await updateSession(firebaseUser.uid, sessionId, { turnCount: updated.length, durationSeconds: elapsedSec });
      }
      turnVoice.speak(aiRes.message, persona, ttsEnabled);
      if (aiRes.shouldEnd) {
        await endAndEvaluate(updated);
      }
    } catch (err) {
      setPendingRetryAction(action);
      notify(err instanceof Error ? err.message : 'Turn interrupted. Your saved turns are intact.', 'error');
    } finally {
      setThinking(false);
    }
  };

  const handleRequestHint = async () => {
    const currentQ = live.liveCaption || lastInterviewerTurn?.originalText;
    if (!currentQ || hintLoading) return;
    setHintLoading(true);
    setDrawerOpen(true);
    setDrawerTab('coaching');
    try {
      const res = await mockHintApi({
        role: activeTarget?.role || 'Software Engineer',
        interviewType,
        currentQuestion: currentQ,
        partialDraft: draftAnswer.trim() || live.candidateCaption || undefined,
        liveArtifact: liveArtifact.trim() || undefined,
        inviteCode: effectiveInviteCode,
      });
      setActiveHint(res);
      setTurnLatencyMs(res.latencyMs);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not fetch hint right now.', 'error');
    } finally {
      setHintLoading(false);
    }
  };

  const handleSyncWorkspace = () => {
    if (!liveArtifact.trim()) return;
    if (studioMode === 'live_voice' && live.connectionState === 'live') {
      live.sendWorkspaceUpdate(liveArtifact.trim());
    }
    setArtifactSynced(true);
    notify('Workspace notes shared with interviewer.', 'success');
    setTimeout(() => setArtifactSynced(false), 2500);
  };

  const handleTogglePause = async () => {
    if (!firebaseUser || !sessionId) return;
    if (studioMode === 'live_voice' && live.connectionState === 'live') {
      live.togglePause();
      const next = live.paused ? 'ACTIVE' : 'PAUSED';
      setStatus(next);
      await updateSession(firebaseUser.uid, sessionId, { status: next });
      return;
    }
    const next = status === 'PAUSED' ? 'ACTIVE' : 'PAUSED';
    if (next === 'PAUSED') {
      stopDictation();
      turnVoice.stop();
    }
    setStatus(next);
    await updateSession(firebaseUser.uid, sessionId, { status: next });
  };

  const endAndEvaluate = async (turnsOverride?: LocalTurn[]) => {
    if (!sessionId) return;
    live.stop();
    turnVoice.stop();
    stopDictation();
    stopSelfView();
    setStatus('COMPLETING');
    setFeedbackError(null);

    await new Promise((r) => setTimeout(r, 150));
    const turnsToEval = turnsOverride || turnsRef.current;

    try {
      let reportOverall = 0;
      let reportRubric: Array<{ dimension: string; score: number; weight: number; evidenceQuote: string; note: string }> = [];
      let strengths: string[] = [];
      let gaps: string[] = [];
      let suggestedRewrite = '';

      if (turnsToEval.length > 0) {
        const report = await feedbackReportApi({
          title: boundPipeline
            ? `${boundPipeline.title} (${interviewType})`
            : activeTarget
            ? `${activeTarget.role} (${interviewType})`
            : `${personaCfg.label} Interview`,
          interviewType,
          role: boundPipeline?.title || activeTarget?.role,
          targetCompany: boundPipeline ? workspace?.name : activeTarget?.company,
          targetVersion: activeTarget?.activeJdVersion,
          jdText: boundPipeline?.jdSummary || activeTarget?.jdText,
          turns: turnsToEval.map((t) => ({ speaker: t.speaker, text: t.correctedText || t.originalText })),
          resumeText: activeResume?.rawText,
          inviteCode: effectiveInviteCode,
        });
        reportOverall = report.overallScore;
        strengths = report.strengths || [];
        gaps = report.gaps || [];
        suggestedRewrite = report.suggestedRewrite || '';
        reportRubric = (report.rubricScores || []).map((r, idx) => ({
          dimension: r.dimension,
          score: r.score,
          weight: boundPipeline?.rubricDimensions[idx]?.weight ?? 14,
          evidenceQuote: r.evidenceQuote || '',
          note: r.note || '',
        }));

        if (firebaseUser) {
          await saveFeedbackReport(firebaseUser.uid, sessionId, report);
          await updateSession(firebaseUser.uid, sessionId, {
            status: 'COMPLETED',
            turnCount: turnsToEval.length,
            durationSeconds: elapsedSec,
            feedbackStatus: 'ready',
            overallScore: report.overallScore,
          });
        }
      } else if (firebaseUser) {
        await updateSession(firebaseUser.uid, sessionId, {
          status: 'COMPLETED',
          turnCount: 0,
          durationSeconds: elapsedSec,
          feedbackStatus: 'none',
        });
      }

      // Attach Integrity & Authenticity Report to Enterprise shortlist when bound to a pipeline or integrity mode is enabled
      if (boundPipeline || focusGuardEnabled) {
        const aiIntegrity = await integritySummaryApi({
          score: integrity.score,
          riskLevel: integrity.riskLevel,
          webcamOptedIn: selfViewOn || Boolean(candidateIdentity?.webcamOptedIn),
          inviteCode: effectiveInviteCode,
          events: integrity.events.map((e) => ({
            type: e.type,
            severity: e.severity,
            timestampSec: e.timestampSec,
            title: e.title,
            context: e.context,
          })),
        });
        const integrityReport = integrity.buildReport(aiIntegrity);
        if (boundPipeline) {
          await submitEvaluation({
            pipelineId: boundPipeline.id,
            inviteCode: effectiveInviteCode,
            integrityConsented: candidateIdentity?.integrityConsented ? true : undefined,
            candidateName: candidateIdentity?.name || profile?.displayName || 'Workspace Test Candidate',
            candidateEmail: candidateIdentity?.email || firebaseUser?.email || 'candidate@interviewos.talent',
            durationSeconds: elapsedSec,
            personaUsed: personaCfg.label,
            overallScore: reportOverall || 75,
            rubricScores: reportRubric,
            strengths,
            gaps,
            summaryRewrite: suggestedRewrite || undefined,
            transcript: turnsToEval.map((t) => ({
              speaker: t.speaker,
              text: t.correctedText || t.originalText,
              timestampSec: Math.floor(t.timestampMs / 1000),
            })),
            codeArtifact: liveArtifact.trim() || undefined,
            integrityReport,
          });
        }
      }

      if (firebaseUser) {
        await incrementUsage(firebaseUser.uid, 'speech_minute', Math.max(1, Math.round(elapsedSec / 60)), 'Interview studio duration');
        await refreshCoreData();
      }
      setStatus('COMPLETED');
      if (onInviteComplete) {
        onInviteComplete();
      } else {
        notify('Interview completed. Rubric & Integrity Report ready in Candidates & Integrity.', 'success');
      }
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Feedback evaluation failed. Retry below.');
      if (firebaseUser) {
        await updateSession(firebaseUser.uid, sessionId, { status: 'COMPLETED', feedbackStatus: 'failed' });
        await refreshCoreData();
      }
      setStatus('COMPLETED');
    }
  };

  const handleSaveCorrection = async (turn: LocalTurn) => {
    if (!firebaseUser || !sessionId || !editTurnText.trim()) return;
    await correctTurnTranscript(firebaseUser.uid, sessionId, turn.id, editTurnText.trim());
    setTurns((prev) => prev.map((t) => (t.id === turn.id ? { ...t, correctedText: editTurnText.trim() } : t)));
    setEditingTurnId(null);
    notify('Correction saved. Original transcript remains preserved.', 'success');
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  // Derive live orb kinetic state
  const isLiveConnected = studioMode === 'live_voice' && live.connectionState === 'live';
  const isLiveReconnecting = studioMode === 'live_voice' && live.connectionState === 'reconnecting';
  const orbState: OrbActivityState =
    status === 'PAUSED'
      ? 'paused'
      : isLiveReconnecting
      ? 'connecting'
      : isLiveConnected
      ? live.liveState
      : thinking
      ? 'thinking'
      : turnVoice.speaking
      ? 'speaking'
      : listeningDictation
      ? 'listening'
      : 'idle';

  const orbStateLabel: Record<OrbActivityState, string> = {
    connecting: 'Connecting real-time voice...',
    idle: 'Ready',
    listening: 'Listening to you',
    thinking: 'Thinking...',
    speaking: `${personaCfg.interviewerName} is speaking`,
    paused: 'Interview paused',
  };

  const activeCaption = isLiveConnected
    ? live.liveCaption || lastInterviewerTurn?.originalText || ''
    : lastInterviewerTurn?.originalText || '';

  const activeLatency = isLiveConnected ? live.latencyMs : turnLatencyMs ?? turnVoice.ttsLatencyMs;

  // =========================================================================
  // FULL-VIEWPORT IMMERSIVE INTERVIEW ROOM (micro1-style Zara Live Studio)
  // =========================================================================
  if (status === 'ACTIVE' || status === 'PAUSED' || status === 'COMPLETING') {
    return (
      <div className="fixed inset-0 z-50 bg-[#111110] text-[#F8F9FA] flex flex-col overflow-hidden">
        {/* Minimal Top Studio Header */}
        <header className="h-14 px-4 sm:px-6 border-b border-white/[0.08] bg-[#121317] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-7 h-7 rounded-md bg-[#F8F9FA] text-[#121317] font-display font-semibold text-[11px] flex items-center justify-center shrink-0">
              OS
            </span>
            <div className="min-w-0">
              <p className="text-sm font-display font-medium text-[#F8F9FA] truncate">
                {activeTarget ? `${activeTarget.role} · ${activeTarget.company}` : `${personaCfg.label} Interview`}
              </p>
              <p className="text-[11px] text-[#A8A29E] truncate">
                {personaCfg.interviewerName} · {interviewType.replace('_', ' ')} · {isLiveConnected ? 'Full-duplex voice' : 'Turn mode'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs font-mono tabular-nums">
            {(focusGuardEnabled || candidateIdentity?.integrityConsented) && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono ${
                  integrity.riskLevel === 'low'
                    ? 'text-[#A7F3D0]'
                    : integrity.riskLevel === 'medium'
                    ? 'text-[#FDE68A]'
                    : 'text-[#FECACA]'
                }`}
                title="Live consent-gated integrity signal score"
              >
                Integrity {integrity.score}
              </span>
            )}
            <span className="text-[#E7E5E4]">{formatTimer(elapsedSec)}</span>
            {typeof activeLatency === 'number' && activeLatency > 0 && (
              <span className="text-[#5F6368] hidden sm:inline">· {activeLatency}ms</span>
            )}
            <button
              type="button"
              onClick={() => endAndEvaluate()}
              disabled={status === 'COMPLETING'}
              className="px-3.5 py-1.5 rounded-md bg-[#991B1B] hover:bg-[#7F1D1D] text-[#F8F9FA] font-sans font-medium text-xs transition-colors whitespace-nowrap disabled:opacity-50"
            >
              End
            </button>
          </div>
        </header>

        {/* Honest Consent-Gated Integrity Notice */}
        {tabBlurWarning && (
          <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-400/25 flex items-center justify-between gap-3 text-xs text-amber-200 shrink-0">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {integrity.latestNotice?.title || 'Integrity signal logged (contextual only — reviewed fairly alongside your interview).'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setTabBlurWarning(false);
                integrity.dismissNotice();
              }}
              className="underline font-medium hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Reconnecting Notice */}
        {isLiveReconnecting && (
          <div className="px-4 py-2 bg-sky-500/15 border-b border-sky-400/25 flex items-center justify-between gap-3 text-xs text-sky-100 shrink-0">
            <span className="truncate">
              Reconnecting live voice ({live.reconnectAttempt}/{live.maxReconnectAttempts}) — your transcript is preserved.
            </span>
          </div>
        )}

        {/* Transient Error / Mode Switch Bar */}
        {(pendingRetryAction || (studioMode === 'live_voice' && live.connectionState === 'fallback')) && (
          <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-400/25 flex items-center justify-between gap-3 text-xs text-amber-100 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-300" />
              <span className="truncate">
                {pendingRetryAction
                  ? 'Connection interrupted. Your committed turns are saved.'
                  : live.errorMsg || 'Real-time voice unavailable. Continue seamlessly in Turn Mode.'}
              </span>
            </div>
            {pendingRetryAction ? (
              <button
                type="button"
                onClick={() => submitTurnOrLiveText(pendingRetryAction, turns)}
                className="px-3 py-1 rounded-md bg-amber-400 text-slate-950 font-semibold whitespace-nowrap"
              >
                Retry
              </button>
            ) : (
              <button
                type="button"
                onClick={switchToTurnMode}
                className="px-3 py-1 rounded-md bg-white text-slate-950 font-semibold whitespace-nowrap"
              >
                Switch to Turn Mode
              </button>
            )}
          </div>
        )}

        {/* Main Studio Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          {/* Center Stage — Living Voice Orb + Live Streaming Captions */}
          <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-6 relative overflow-hidden">
            {/* Subtle warm champagne-forest vignette */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(28,69,62,0.16),transparent_60%)]"
            />

            {status === 'COMPLETING' ? (
              <div className="relative z-10 text-center space-y-4">
                <FluidVoiceOrb state="thinking" size="compact" tone="dark" reducedMotion={profile?.reducedMotion} />
                <p className="font-display text-xl font-medium text-[#F8F9FA]">
                  Evaluating your interview against the 7-dimension rubric
                </p>
                <p className="text-xs text-[#A8A29E]">
                  Generating evidence quotes, concrete rewrites, and Job Target alignment notes.
                </p>
              </div>
            ) : (
              <div className="relative z-10 flex flex-col items-center text-center max-w-3xl w-full">
                <div className="flex items-center gap-2.5 mb-2">
                  {!brokenImages[personaCfg.id] ? (
                    <img
                      src={personaCfg.portraitUrl}
                      alt={personaCfg.interviewerName}
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenImages((prev) => ({ ...prev, [personaCfg.id]: true }))}
                      className="w-7 h-7 rounded-full object-cover border border-white/20"
                      style={{ objectPosition: personaCfg.portraitPosition }}
                    />
                  ) : null}
                  <span className="text-xs font-medium text-[#D6D3D1]">
                    {personaCfg.interviewerName} · {personaCfg.roleTitle}
                  </span>
                </div>

                {/* Living 60fps Audio-Reactive Fluid Harmonic Orb */}
                <FluidVoiceOrb
                  state={orbState}
                  aiLevelRef={isLiveConnected ? live.aiLevelRef : turnVoice.audioLevelRef}
                  userLevelRef={isLiveConnected ? live.userLevelRef : userTurnLevelRef}
                  reducedMotion={profile?.reducedMotion}
                  size="hero"
                  tone="dark"
                />

                <p className="text-xs font-mono tracking-wide text-[#D4B483] -mt-2">
                  {orbStateLabel[orbState]}
                </p>

                {/* Live Streaming Captions */}
                {showCaptions && (
                  <div className="mt-5 w-full max-w-2xl space-y-2.5 min-h-[76px]">
                    <AnimatePresence mode="wait">
                      {activeCaption ? (
                        <motion.p
                          key={activeCaption.slice(0, 60)}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className="text-base sm:text-lg text-slate-100 leading-relaxed font-normal"
                        >
                          {activeCaption}
                        </motion.p>
                      ) : (
                        <p className="text-sm text-slate-400">
                          {isLiveConnected ? 'Speak naturally — you can interrupt anytime.' : 'Starting interview prompt...'}
                        </p>
                      )}
                    </AnimatePresence>

                    {isLiveConnected && live.candidateCaption && (
                      <p className="text-xs text-slate-400 italic line-clamp-2">
                        You: "{live.candidateCaption}"
                      </p>
                    )}
                  </div>
                )}

                {/* Inline Composer for Turn Mode OR Quick Typed Reply inside Live Voice */}
                {status === 'ACTIVE' && (!isLiveConnected || showQuickType) && (
                  <div className="mt-5 w-full max-w-xl bg-white/[0.05] border border-white/15 rounded-2xl p-2.5 flex items-center gap-2">
                    {!isLiveConnected && (
                      <button
                        type="button"
                        onClick={toggleDictation}
                        className={`p-2.5 rounded-xl transition-colors shrink-0 ${
                          listeningDictation
                            ? 'bg-red-500 text-white'
                            : 'bg-white/10 text-slate-200 hover:bg-white/15'
                        }`}
                        title={listeningDictation ? 'Stop dictation' : 'Speak answer'}
                      >
                        {listeningDictation ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                      </button>
                    )}
                    <input
                      type="text"
                      value={draftAnswer}
                      onChange={(e) => setDraftAnswer(e.target.value)}
                      onPaste={(e) => {
                        const text = e.clipboardData.getData('text');
                        integrity.recordPaste(text, 'response');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && draftAnswer.trim()) {
                          void submitTurnOrLiveText('next');
                        }
                      }}
                      placeholder={
                        isLiveConnected
                          ? 'Send a typed message to the live interviewer...'
                          : 'Speak with mic or type your answer and press Enter...'
                      }
                      className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none px-2"
                    />
                    <button
                      type="button"
                      onClick={() => void submitTurnOrLiveText('next')}
                      disabled={thinking || !draftAnswer.trim()}
                      className="p-2.5 rounded-lg bg-[#F8F9FA] hover:bg-[#E8EAED] text-[#121317] disabled:opacity-40 shrink-0"
                      title="Send response"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Opt-In Candidate Webcam Self-View PiP */}
            {selfViewOn && (
              <div className="absolute bottom-5 right-5 w-32 sm:w-44 aspect-video rounded-xl overflow-hidden border border-white/15 bg-[#1C1917] shadow-2xl z-20">
                <video
                  ref={selfVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                <span className="absolute bottom-1.5 left-2 text-[10px] font-medium text-white/90 drop-shadow">
                  You · Local only
                </span>
              </div>
            )}
          </main>

          {/* Collapsible Right Studio Drawer (Transcript | Coaching & Hint | Code / Design IDE) */}
          <AnimatePresence>
            {drawerOpen && (
              <motion.aside
                initial={{ x: '100%', opacity: 0.4 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: '100%', opacity: 0.4 }}
                transition={{ duration: 0.25, ease: EASE_EDITORIAL }}
                className="w-full sm:w-96 border-l border-white/[0.08] bg-[#161614] flex flex-col shrink-0 z-30 absolute sm:static inset-0 sm:inset-auto"
              >
                <div className="p-2 border-b border-white/[0.08] flex items-center gap-1">
                  {(
                    [
                      { id: 'transcript', label: `Transcript (${turns.length})`, icon: MessageSquareText },
                      { id: 'coaching', label: 'Coach', icon: Lightbulb },
                      { id: 'ide', label: 'IDE', icon: Code2 },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = drawerTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDrawerTab(t.id)}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          active ? 'bg-white/[0.1] text-[#F8F9FA]' : 'text-[#A8A29E] hover:text-[#F8F9FA]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {drawerTab === 'transcript' && (
                    <div className="space-y-3" aria-live="polite">
                      {turns.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          Immutable transcript segments stream here automatically as you speak.
                        </p>
                      ) : (
                        turns.map((turn) => (
                          <div key={turn.id} className="pb-3 border-b border-white/8 last:border-b-0 space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span className="font-semibold text-slate-200">
                                {turn.speaker === 'interviewer' ? personaCfg.interviewerName : `You · ${turn.source}`}
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="font-mono tabular-nums">
                                  {formatTimer(Math.floor(turn.timestampMs / 1000))}
                                </span>
                                {turn.speaker === 'candidate' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTurnId(turn.id);
                                      setEditTurnText(turn.correctedText || turn.originalText);
                                    }}
                                    className="hover:text-[#D4B483]"
                                    title="Correct transcript"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                            {editingTurnId === turn.id ? (
                              <div className="space-y-2 pt-1">
                                <textarea
                                  rows={2}
                                  value={editTurnText}
                                  onChange={(e) => setEditTurnText(e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-xs bg-[#111110] text-[#F8F9FA] border border-white/20 rounded-md"
                                />
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleSaveCorrection(turn)}
                                    className="px-2.5 py-1 text-xs font-medium bg-[#F8F9FA] text-[#121317] rounded-md"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingTurnId(null)}
                                    className="px-2.5 py-1 text-xs text-[#D6D3D1] border border-white/15 rounded-md"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <p className="text-xs text-[#E7E5E4] leading-relaxed">
                                  {turn.correctedText || turn.originalText}
                                </p>
                                {turn.correctedText && turn.correctedText !== turn.originalText && (
                                  <p className="text-[11px] text-[#5F6368]">
                                    Original preserved: "{turn.originalText}"
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {drawerTab === 'coaching' && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-[#F8F9FA]">Real-time micro-feedback</p>
                        {microFeedback.length > 0 ? (
                          <ul className="space-y-1.5 text-xs text-[#D4B483]">
                            {microFeedback.map((cue) => (
                              <li key={cue}>· {cue}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-[#A8A29E]">
                            Targeted cues appear during Turn Mode evaluations, or click Hint below anytime for a non-spoiling nudge.
                          </p>
                        )}
                        {probingReason && <p className="text-xs text-[#A8A29E]">{probingReason}</p>}
                      </div>

                      {activeHint && (
                        <div className="rounded-lg bg-[#121317]/30 border border-[#D4B483]/25 p-3.5 space-y-1.5">
                          <p className="text-xs font-medium text-[#D4B483]">
                            Hint · {activeHint.focusDimension}
                          </p>
                          <p className="text-xs text-[#F8F9FA] leading-relaxed">{activeHint.hint}</p>
                          <p className="text-[11px] text-[#D6D3D1]">{activeHint.frameworkTip}</p>
                        </div>
                      )}

                      {!isLiveConnected && (
                        <div className="pt-3 border-t border-white/10 flex gap-2">
                          <button
                            type="button"
                            onClick={() => void submitTurnOrLiveText('repeat')}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#E7E5E4] bg-white/[0.06] hover:bg-white/[0.1] rounded-md"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Repeat
                          </button>
                          <button
                            type="button"
                            onClick={() => void submitTurnOrLiveText('skip')}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#E7E5E4] bg-white/[0.06] hover:bg-white/[0.1] rounded-md"
                          >
                            <SkipForward className="w-3.5 h-3.5" /> Skip
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {drawerTab === 'ide' && (
                    <div className="flex flex-col h-full gap-3">
                      <p className="text-xs text-[#A8A29E]">
                        Write code, pseudocode, or system-design notes. Sync to let the live interviewer reference your exact artifact.
                      </p>
                      <textarea
                        value={liveArtifact}
                        onChange={(e) => {
                          setLiveArtifact(e.target.value);
                          integrity.recordIdeChange(e.target.value);
                        }}
                        onPaste={(e) => {
                          const pasted = e.clipboardData.getData('text');
                          integrity.recordPaste(pasted, 'ide');
                        }}
                        spellCheck={false}
                        placeholder={`// System design or code notes\nClient -> Edge Gateway -> Queue -> Worker -> Store`}
                        className="flex-1 min-h-[300px] w-full p-3 font-mono text-xs bg-[#111110] text-[#F8F9FA] border border-white/15 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#D4B483]/60"
                      />
                      <button
                        type="button"
                        onClick={handleSyncWorkspace}
                        className="w-full py-2 rounded-md bg-[#F8F9FA] hover:bg-[#E8EAED] text-[#121317] text-xs font-medium transition-colors"
                      >
                        {artifactSynced ? 'Synced with Interviewer' : 'Sync with Interviewer'}
                      </button>
                    </div>
                  )}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Floating Call Control Dock */}
        <footer className="h-[72px] px-4 border-t border-white/[0.08] bg-[#121317] flex items-center justify-center gap-2 sm:gap-3 shrink-0">
          {isLiveConnected ? (
            <button
              type="button"
              onClick={live.toggleMute}
              className={`h-10 px-4 rounded-md inline-flex items-center gap-2 text-xs font-medium transition-colors ${
                live.micMuted
                  ? 'bg-[#991B1B]/30 border border-[#FECACA]/30 text-[#FECACA] hover:bg-[#991B1B]/45'
                  : 'bg-white/[0.07] border border-white/[0.12] text-[#F8F9FA] hover:bg-white/[0.12]'
              }`}
              title={live.micMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {live.micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span className="hidden sm:inline">{live.micMuted ? 'Muted' : 'Mic On'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setTtsEnabled((v) => !v)}
              className="h-10 px-3.5 rounded-md bg-white/[0.07] border border-white/[0.12] text-[#F8F9FA] hover:bg-white/[0.12] inline-flex items-center gap-2 text-xs font-medium"
              title="Toggle voice readout"
            >
              {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={toggleSelfView}
            className={`h-10 px-3.5 rounded-md inline-flex items-center gap-2 text-xs font-medium border transition-colors ${
              selfViewOn
                ? 'bg-[#121317]/50 border-[#D4B483]/40 text-[#F8F9FA]'
                : 'bg-white/[0.07] border-white/[0.12] text-[#D6D3D1] hover:bg-white/[0.12]'
            }`}
            title="Toggle local webcam self-view (never stored)"
          >
            {selfViewOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => void handleTogglePause()}
            className="h-10 px-3.5 rounded-md bg-white/[0.07] border border-white/[0.12] text-[#F8F9FA] hover:bg-white/[0.12] inline-flex items-center gap-1.5 text-xs font-medium"
            title={status === 'PAUSED' ? 'Resume' : 'Pause'}
          >
            {status === 'PAUSED' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            <span className="hidden md:inline">{status === 'PAUSED' ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRequestHint()}
            disabled={hintLoading}
            className="h-10 px-3.5 rounded-md bg-white/[0.07] border border-white/[0.12] text-[#D4B483] hover:bg-white/[0.12] inline-flex items-center gap-1.5 text-xs font-medium disabled:opacity-45"
            title="Request non-spoiling coaching hint"
          >
            <Lightbulb className="w-4 h-4" />
            <span className="hidden md:inline">{hintLoading ? 'Thinking...' : 'Hint'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            className={`h-10 px-3.5 rounded-md border inline-flex items-center gap-1.5 text-xs font-medium ${
              showCaptions
                ? 'bg-white/[0.12] border-white/20 text-[#F8F9FA]'
                : 'bg-white/[0.04] border-white/[0.08] text-[#A8A29E] hover:bg-white/[0.08]'
            }`}
            title="Toggle captions"
          >
            {showCaptions ? <Captions className="w-4 h-4" /> : <CaptionsOff className="w-4 h-4" />}
          </button>

          {isLiveConnected && (
            <button
              type="button"
              onClick={() => setShowQuickType((v) => !v)}
              className="h-10 px-3.5 rounded-md bg-white/[0.07] border border-white/[0.12] text-[#D6D3D1] hover:bg-white/[0.12] inline-flex items-center gap-1.5 text-xs font-medium"
              title="Send typed message"
            >
              <MessageSquareText className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            className={`h-10 px-3.5 rounded-md border inline-flex items-center gap-1.5 text-xs font-medium ${
              drawerOpen
                ? 'bg-white/[0.12] border-white/20 text-[#F8F9FA]'
                : 'bg-white/[0.07] border-white/[0.12] text-[#D6D3D1] hover:bg-white/[0.12]'
            }`}
            title="Toggle Transcript / Coach / IDE drawer"
          >
            {drawerOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            <span className="hidden md:inline">Panel</span>
          </button>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // PRE-FLIGHT LAUNCHPAD & POST-SESSION COMPLETION
  // =========================================================================
  return (
    <div className="space-y-7">
      {status === 'COMPLETED' ? (
        <div className="bg-white border border-[#E8EAED] rounded-xl p-8 space-y-5 shadow-editorial max-w-2xl">
          <h1 className="font-display text-2xl font-medium tracking-tight text-[#121317]">Interview session completed</h1>
          <p className="text-sm text-[#5F6368]">
            Your immutable transcript ({turns.length} turns) and structured 7-dimension rubric report are ready in Candidates & Integrity.
          </p>
          {feedbackError && (
            <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B] flex items-center justify-between gap-3">
              <span>{feedbackError}</span>
              <button
                type="button"
                onClick={() => void endAndEvaluate()}
                className="text-xs font-medium underline whitespace-nowrap"
              >
                Retry Evaluation
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setActiveView('history')}
              className="px-5 py-2.5 text-sm font-medium text-[#F8F9FA] bg-[#121317] rounded-md hover:bg-[#292524] transition-colors"
            >
              View Rubric Report & Integrity
            </button>
            <button
              type="button"
              onClick={() => {
                setStatus('CREATED');
                setSessionId(null);
                setTurns([]);
                setDraftAnswer('');
                setLiveArtifact('');
                setMicroFeedback([]);
                setProbingReason('');
                setActiveHint(null);
              }}
              className="px-5 py-2.5 text-sm font-medium text-[#5F6368] border border-[#E8EAED] rounded-md hover:bg-[#F8F9FA] hover:text-[#121317] transition-colors"
            >
              Start Another Interview
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Executive Live Studio Hero Card */}
          <section className="rounded-xl overflow-hidden bg-white border border-[#E8EAED] shadow-editorial p-6 sm:p-9 flex flex-col lg:flex-row items-center justify-between gap-8">
            <div className="space-y-4 max-w-xl text-center lg:text-left">
              <p className="text-xs font-medium text-[#121317]">
                Live Interview Studio
              </p>
              <h1 className="font-display text-3xl sm:text-[2.15rem] leading-[1.12] font-medium tracking-tight text-[#121317]">
                Voice interviews that probe with composure and rigor
              </h1>
              <p className="text-sm text-[#5F6368] leading-relaxed">
                Speak naturally with live interruption, streaming captions, optional code and system-design workspace sync, and 7-dimension rubric evaluation anchored to{' '}
                {boundPipeline
                  ? `${boundPipeline.title} (${boundPipeline.track.replace('_', ' ')})`
                  : activeTarget
                  ? `${activeTarget.role} at ${activeTarget.company} (JD v${activeTarget.activeJdVersion})`
                  : 'your selected role'}.
              </p>
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStudioMode('live_voice')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium border transition-colors ${
                    studioMode === 'live_voice'
                      ? 'bg-[#121317] border-[#121317] text-[#F8F9FA]'
                      : 'bg-[#F8F9FA] border-[#E8EAED] text-[#5F6368] hover:text-[#121317]'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>Live Voice (Full-Duplex)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode('turn_mode')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium border transition-colors ${
                    studioMode === 'turn_mode'
                      ? 'bg-[#121317] border-[#121317] text-[#F8F9FA]'
                      : 'bg-[#F8F9FA] border-[#E8EAED] text-[#5F6368] hover:text-[#121317]'
                  }`}
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  <span>Turn Mode (Voice / Text)</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center shrink-0">
              <FluidVoiceOrb
                state={studioMode === 'live_voice' ? 'speaking' : 'idle'}
                reducedMotion={profile?.reducedMotion}
                size="compact"
                tone="light"
              />
              <span className="text-[11px] font-mono text-[#5F6368] mt-1">
                {personaCfg.interviewerName} · {personaCfg.label}
              </span>
            </div>
          </section>

          {/* Interviewer Persona Selector */}
          <section className="space-y-3">
            <h2 className="font-display text-lg font-medium tracking-tight text-[#121317]">Select interviewer persona</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {PERSONA_LIST.map((p) => {
                const isSelected = personaCfg.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPersona(p.label);
                      setPreferredPersona(p.label);
                      setInterviewType(p.defaultInterviewType);
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-[border-color,box-shadow] flex items-center gap-3 bg-white ${
                      isSelected
                        ? 'border-[#121317] shadow-editorial'
                        : 'border-[#E8EAED] hover:border-[#D6D3D1]'
                    }`}
                  >
                    {!brokenImages[p.id] ? (
                      <img
                        src={p.portraitUrl}
                        alt={p.interviewerName}
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenImages((prev) => ({ ...prev, [p.id]: true }))}
                        className="w-11 h-11 rounded-full object-cover shrink-0 border border-[#E8EAED]"
                        style={{ objectPosition: p.portraitPosition }}
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#121317] text-[#F8F9FA] text-xs font-medium flex items-center justify-center shrink-0">
                        {p.initials}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#121317] truncate">{p.interviewerName}</p>
                      <p className="text-xs text-[#5F6368] truncate">{p.label}</p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#121317] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Session Setup & Readiness Check */}
          <section className="bg-white border border-[#E8EAED] rounded-xl p-6 space-y-5 shadow-editorial">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5F6368] mb-1.5">Track</label>
                <select
                  value={interviewType}
                  onChange={(e) => setInterviewType(e.target.value as typeof interviewType)}
                  className="w-full px-3 py-2 text-sm border border-[#E8EAED] rounded-md bg-white text-[#121317] focus:outline-none focus:border-[#121317]"
                >
                  <option value="behavioral">Behavioral (STAR/CARL)</option>
                  <option value="technical">Technical</option>
                  <option value="system_design">System Design</option>
                  <option value="case">Case Study</option>
                  <option value="leadership">Leadership</option>
                  <option value="mixed">Mixed loop</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5F6368] mb-1.5">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  className="w-full px-3 py-2 text-sm border border-[#E8EAED] rounded-md bg-white text-[#121317] focus:outline-none focus:border-[#121317]"
                >
                  <option value="foundational">Foundational</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5F6368] mb-1.5">Target questions</label>
                <select
                  value={targetQuestions}
                  onChange={(e) => setTargetQuestions(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#E8EAED] rounded-md bg-white text-[#121317] focus:outline-none focus:border-[#121317]"
                >
                  <option value={2}>2 questions (Quick)</option>
                  <option value={4}>4 questions (Standard)</option>
                  <option value={6}>6 questions (Full loop)</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-[#F1F3F4] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void runMicTest()}
                    className="px-3.5 py-1.5 text-xs font-medium text-[#121317] bg-[#F8F9FA] border border-[#E8EAED] rounded-md hover:bg-[#F1F3F4] transition-colors"
                  >
                    {micTested === 'ok' ? 'Mic Verified' : 'Test Microphone'}
                  </button>
                  {micTested === 'ok' && <AudioWaveform active bars={8} colorClass="bg-[#121317]" heightClass="h-4" />}
                </div>
                {micTested === 'ok' && (
                  <div className="w-40 h-1 bg-[#F1F3F4] rounded-full overflow-hidden">
                    <div className="h-full bg-[#121317] transition-all duration-75" style={{ width: `${testLevel}%` }} />
                  </div>
                )}
                <label className="flex items-center gap-2 text-xs text-[#5F6368] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={focusGuardEnabled}
                    onChange={(e) => setFocusGuardEnabled(e.target.checked)}
                    className="accent-[#121317]"
                  />
                  <span>Enable consent-gated Integrity & Authenticity signals (focus, paste/IDE jumps, optional local presence)</span>
                </label>
              </div>

              <button
                type="button"
                onClick={() => void enterInterviewRoom()}
                className="px-6 py-3 rounded-md bg-[#121317] hover:bg-[#292524] text-[#F8F9FA] text-sm font-medium transition-colors whitespace-nowrap"
              >
                Enter Interview Room
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
