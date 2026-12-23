import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { IntegrityEventType, IntegrityReport, IntegritySeverity, IntegritySignalEvent } from '../types/enterprise';

interface IntegrityMonitorConfig {
  enabled: boolean; // strictly true only AFTER explicit candidate consent
  active: boolean; // true while interview status === 'ACTIVE'
  webcamOptedIn: boolean;
  audioMonitoringEnabled: boolean;
  videoElRef?: React.RefObject<HTMLVideoElement | null>;
  audioLevelRef?: React.RefObject<number>;
  trackTabFocus?: boolean;
  trackClipboardAndIde?: boolean;
  trackSecondScreen?: boolean;
  adaptiveVerifyOnPaste?: boolean;
  onAdaptiveVerify?: (event: IntegritySignalEvent, snippet?: string) => void;
}

interface NativeFaceDetector {
  detect(video: HTMLVideoElement): Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

function makeEventId(): string {
  return `sig_${Math.random().toString(36).slice(2, 9)}`;
}

function severityPenalty(sev: IntegritySeverity): number {
  if (sev === 'high') return 14;
  if (sev === 'medium') return 7;
  return 2;
}

export function useIntegrityMonitor(cfg: IntegrityMonitorConfig) {
  const [events, setEvents] = useState<IntegritySignalEvent[]>([]);
  const [latestNotice, setLatestNotice] = useState<IntegritySignalEvent | null>(null);
  const [consentCapturedAt, setConsentCapturedAt] = useState<string>('');
  const [faceCount, setFaceCount] = useState<number | null>(null);
  const [secondScreenDetected, setSecondScreenDetected] = useState(false);

  const startedAtRef = useRef<number>(Date.now());
  const blurStartRef = useRef<number | null>(null);
  const lastIdeValueRef = useRef<string>('');
  const lastIdeTimeRef = useRef<number>(Date.now());
  const secondScreenLoggedRef = useRef(false);
  const presenceUnavailableLoggedRef = useRef(false);
  const absentConsecutiveRef = useRef(0);
  const multiFaceCooldownRef = useRef(0);
  const audioSpikeCountRef = useRef(0);
  const audioCooldownRef = useRef(0);
  const onAdaptiveVerifyRef = useRef(cfg.onAdaptiveVerify);

  useEffect(() => {
    onAdaptiveVerifyRef.current = cfg.onAdaptiveVerify;
  }, [cfg.onAdaptiveVerify]);

  useEffect(() => {
    if (cfg.enabled && cfg.active && !consentCapturedAt) {
      setConsentCapturedAt(new Date().toISOString());
      startedAtRef.current = Date.now();
    }
  }, [cfg.enabled, cfg.active, consentCapturedAt]);

  const elapsedSec = useCallback(() => {
    return Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000));
  }, []);

  const pushEvent = useCallback(
    (
      type: IntegrityEventType,
      severity: IntegritySeverity,
      title: string,
      context: string,
      extra?: { durationSec?: number; snippet?: string; triggerProbe?: boolean }
    ): IntegritySignalEvent => {
      const ev: IntegritySignalEvent = {
        id: makeEventId(),
        type,
        severity,
        timestampSec: elapsedSec(),
        occurredAt: new Date().toISOString(),
        title,
        context,
        durationSec: extra?.durationSec,
        snippet: extra?.snippet?.slice(0, 220),
      };
      setEvents((prev) => [...prev.slice(-79), ev]);
      if (severity !== 'low' || type === 'adaptive_verification_asked') {
        setLatestNotice(ev);
      }
      if (extra?.triggerProbe && onAdaptiveVerifyRef.current) {
        onAdaptiveVerifyRef.current(ev, extra.snippet);
      }
      return ev;
    },
    [elapsedSec]
  );

  const reset = useCallback(() => {
    setEvents([]);
    setLatestNotice(null);
    setConsentCapturedAt('');
    setFaceCount(null);
    setSecondScreenDetected(false);
    startedAtRef.current = Date.now();
    blurStartRef.current = null;
    lastIdeValueRef.current = '';
    lastIdeTimeRef.current = Date.now();
    secondScreenLoggedRef.current = false;
    presenceUnavailableLoggedRef.current = false;
    absentConsecutiveRef.current = 0;
    audioSpikeCountRef.current = 0;
  }, []);

  // 1. Tab & window focus monitoring (consent-gated)
  useEffect(() => {
    if (!cfg.enabled || !cfg.active || cfg.trackTabFocus === false) return;

    const handleLeave = (kind: 'tab_blur' | 'window_focus_loss') => {
      if (blurStartRef.current === null) {
        blurStartRef.current = Date.now();
        if (kind === 'tab_blur') {
          pushEvent(
            'tab_blur',
            'low',
            'Tab focus left interview room',
            'Browser tab became hidden during an active question.'
          );
        }
      }
    };

    const handleReturn = () => {
      if (blurStartRef.current !== null) {
        const dur = Math.max(1, Math.round((Date.now() - blurStartRef.current) / 1000));
        blurStartRef.current = null;
        if (dur >= 8) {
          pushEvent(
            'tab_blur',
            dur >= 25 ? 'high' : 'medium',
            `Extended focus loss (${dur}s)`,
            `Candidate remained outside the interview window for ${dur} seconds.`
          , { durationSec: dur });
        }
      }
    };

    const onVis = () => {
      if (document.hidden) handleLeave('tab_blur');
      else handleReturn();
    };
    const onBlur = () => handleLeave('window_focus_loss');
    const onFocus = () => handleReturn();

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [cfg.enabled, cfg.active, cfg.trackTabFocus, pushEvent]);

  // 2. Second-screen indicator (screen.isExtended where supported)
  useEffect(() => {
    if (!cfg.enabled || !cfg.active || cfg.trackSecondScreen === false || secondScreenLoggedRef.current) return;
    const scr = window.screen as Screen & { isExtended?: boolean };
    if (scr.isExtended === true) {
      secondScreenLoggedRef.current = true;
      setSecondScreenDetected(true);
      pushEvent(
        'second_screen',
        'low',
        'Extended display detected',
        'Browser reported a multi-monitor setup. Logged strictly as benign technical context.'
      );
    }
  }, [cfg.enabled, cfg.active, cfg.trackSecondScreen, pushEvent]);

  // 3. Opt-in browser-local webcam face presence (FaceDetector API — zero video leaves device)
  useEffect(() => {
    if (!cfg.enabled || !cfg.active || !cfg.webcamOptedIn) {
      setFaceCount(null);
      return;
    }

    const FaceDetectorCtor = (
      window as unknown as {
        FaceDetector?: new (opts?: { maxDetectedFaces?: number; fastMode?: boolean }) => NativeFaceDetector;
      }
    ).FaceDetector;

    if (!FaceDetectorCtor) {
      if (!presenceUnavailableLoggedRef.current) {
        presenceUnavailableLoggedRef.current = true;
        pushEvent(
          'presence_check_unavailable',
          'low',
          'Automated face count unavailable in this browser',
          'Opt-in local camera remained active for visual presence; browser lacks native FaceDetector API.'
        );
      }
      return;
    }

    const detector = new FaceDetectorCtor({ maxDetectedFaces: 3, fastMode: true });
    const interval = window.setInterval(async () => {
      const video = cfg.videoElRef?.current;
      if (!video || video.readyState < 2 || video.paused) return;
      try {
        const faces = await detector.detect(video);
        setFaceCount(faces.length);
        const now = Date.now();
        if (faces.length === 0) {
          absentConsecutiveRef.current += 1;
          if (absentConsecutiveRef.current === 4) {
            pushEvent(
              'face_absent',
              'medium',
              'Candidate face absent from frame (~8s)',
              'Local presence detector found no primary face in view. Video is never uploaded or stored.',
              { durationSec: 8 }
            );
          }
        } else {
          absentConsecutiveRef.current = 0;
          if (faces.length >= 2 && now - multiFaceCooldownRef.current > 25_000) {
            multiFaceCooldownRef.current = now;
            pushEvent(
              'multi_face',
              'high',
              `Multiple faces detected (${faces.length})`,
              'Browser-local detector noticed more than one face in frame. Context logged without storing imagery.'
            );
          }
        }
      } catch {
        // Ignore transient frame decode errors
      }
    }, 2000);

    return () => window.clearInterval(interval);
  }, [cfg.enabled, cfg.active, cfg.webcamOptedIn, cfg.videoElRef, pushEvent]);

  // 4. Audio anomaly indicator (elevated rapid RMS energy spikes when mic active)
  useEffect(() => {
    if (!cfg.enabled || !cfg.active || !cfg.audioMonitoringEnabled || !cfg.audioLevelRef) return;
    const interval = window.setInterval(() => {
      const lvl = cfg.audioLevelRef?.current ?? 0;
      const now = Date.now();
      if (lvl > 0.72) {
        audioSpikeCountRef.current += 1;
        if (audioSpikeCountRef.current >= 5 && now - audioCooldownRef.current > 35_000) {
          audioCooldownRef.current = now;
          audioSpikeCountRef.current = 0;
          pushEvent(
            'audio_anomaly',
            'medium',
            'Elevated ambient audio energy spike',
            'Sustained high-volume audio energy detected (possible overlapping speech or background noise).'
          );
        }
      } else {
        audioSpikeCountRef.current = Math.max(0, audioSpikeCountRef.current - 1);
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [cfg.enabled, cfg.active, cfg.audioMonitoringEnabled, cfg.audioLevelRef, pushEvent]);

  // 5. Clipboard paste burst detector (IDE & quick composer)
  const recordPaste = useCallback(
    (pastedText: string, source: 'ide' | 'response') => {
      if (!cfg.enabled || !cfg.active || cfg.trackClipboardAndIde === false) return;
      const len = pastedText.trim().length;
      if (len < 65) return;
      const sev: IntegritySeverity = len >= 180 ? 'high' : 'medium';
      const ev = pushEvent(
        'paste_burst',
        sev,
        `Clipboard paste burst (${len} chars in ${source.toUpperCase()})`,
        len >= 180
          ? 'Large text or code block inserted in one paste action. Adaptive comprehension check queued.'
          : 'Moderate block pasted into the workspace.',
        {
          snippet: pastedText.trim().slice(0, 220),
          triggerProbe: cfg.adaptiveVerifyOnPaste !== false && len >= 140,
        }
      );
      if (cfg.adaptiveVerifyOnPaste !== false && len >= 140) {
        pushEvent(
          'adaptive_verification_asked',
          'low',
          'Adaptive comprehension probe triggered',
          `AI interviewer prompted to verify reasoning behind pasted ${source.toUpperCase()} block (${ev.timestampSec}s).`
        );
      }
    },
    [cfg.enabled, cfg.active, cfg.trackClipboardAndIde, cfg.adaptiveVerifyOnPaste, pushEvent]
  );

  // 6. Non-linear IDE code injection detector (rapid delta chars/sec)
  const recordIdeChange = useCallback(
    (nextValue: string) => {
      const now = Date.now();
      const prevValue = lastIdeValueRef.current;
      const dtSec = Math.max(0.15, (now - lastIdeTimeRef.current) / 1000);
      const delta = nextValue.length - prevValue.length;
      lastIdeValueRef.current = nextValue;
      lastIdeTimeRef.current = now;

      if (!cfg.enabled || !cfg.active || cfg.trackClipboardAndIde === false) return;
      const charsPerSec = delta / dtSec;
      if (delta >= 120 && charsPerSec >= 180) {
        const snippet = nextValue.slice(-220).trim();
        pushEvent(
          'code_injection',
          'high',
          `Non-linear code jump (+${delta} chars / ${dtSec.toFixed(1)}s)`,
          'Large block of code appeared faster than typical typing speed.',
          {
            snippet,
            triggerProbe: cfg.adaptiveVerifyOnPaste !== false,
          }
        );
      }
    },
    [cfg.enabled, cfg.active, cfg.trackClipboardAndIde, cfg.adaptiveVerifyOnPaste, pushEvent]
  );

  // Computed score & risk tier
  const metrics = useMemo(() => {
    const rawPenalty = events.reduce((sum, ev) => {
      if (ev.type === 'adaptive_verification_asked' || ev.type === 'presence_check_unavailable') return sum;
      return sum + severityPenalty(ev.severity);
    }, 0);
    const score = Math.max(15, Math.min(100, 100 - rawPenalty));
    const riskLevel: IntegritySeverity = score >= 80 ? 'low' : score >= 55 ? 'medium' : 'high';
    const counts = {
      tabSwitches: events.filter((e) => e.type === 'tab_blur' || e.type === 'window_focus_loss').length,
      pasteBursts: events.filter((e) => e.type === 'paste_burst').length,
      codeInjections: events.filter((e) => e.type === 'code_injection').length,
      presenceFlags: events.filter((e) => e.type === 'face_absent' || e.type === 'multi_face').length,
      audioAnomalies: events.filter((e) => e.type === 'audio_anomaly').length,
      verificationProbes: events.filter((e) => e.type === 'adaptive_verification_asked').length,
    };
    return { score, riskLevel, counts };
  }, [events]);

  const buildReport = useCallback(
    (aiSummary?: { summary: string; reviewerGuidance: string }): IntegrityReport => {
      return {
        score: metrics.score,
        riskLevel: metrics.riskLevel,
        consentCapturedAt: consentCapturedAt || new Date().toISOString(),
        webcamOptedIn: cfg.webcamOptedIn,
        audioMonitoringEnabled: cfg.audioMonitoringEnabled,
        summary:
          aiSummary?.summary ||
          (events.length === 0
            ? 'Clean consented session telemetry. No focus losses, paste bursts, or presence anomalies were detected.'
            : `Logged ${events.length} contextual integrity signal(s) during the session (score ${metrics.score}/100).`),
        reviewerGuidance:
          aiSummary?.reviewerGuidance ||
          (metrics.riskLevel === 'low'
            ? 'Proceed with standard rubric evaluation.'
            : 'Review the timestamped signals alongside the live transcript before advancing.'),
        events,
        counts: metrics.counts,
      };
    },
    [metrics, consentCapturedAt, cfg.webcamOptedIn, cfg.audioMonitoringEnabled, events]
  );

  return {
    events,
    score: metrics.score,
    riskLevel: metrics.riskLevel,
    counts: metrics.counts,
    latestNotice,
    dismissNotice: () => setLatestNotice(null),
    faceCount,
    secondScreenDetected,
    recordPaste,
    recordIdeChange,
    buildReport,
    reset,
  };
}
