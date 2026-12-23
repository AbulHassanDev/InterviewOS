import { useCallback, useEffect, useRef, useState } from 'react';
import { ttsApi } from '../lib/api';
import { resolvePersonaConfig } from '../components/interviewer/personas';

export function useInterviewerVoice() {
  const [speaking, setSpeaking] = useState(false);
  const [ttsLatencyMs, setTtsLatencyMs] = useState<number | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);

  const audioLevelRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const cadenceTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (cadenceTimerRef.current) {
      window.clearInterval(cadenceTimerRef.current);
      cadenceTimerRef.current = null;
    }
    try {
      sourceRef.current?.stop();
      sourceRef.current?.disconnect();
    } catch {
      // ignore if already stopped
    }
    sourceRef.current = null;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    audioLevelRef.current = 0;
    setSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      stop();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
    };
  }, [stop]);

  const speakBrowserFallback = useCallback(
    (text: string) => {
      setUsingFallback(true);
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        audioLevelRef.current = 0;
        setSpeaking(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;

      // Smooth syllable cadence approximation when browser TTS doesn't expose raw PCM amplitude
      let phase = 0;
      const startCadence = () => {
        setSpeaking(true);
        if (cadenceTimerRef.current) window.clearInterval(cadenceTimerRef.current);
        cadenceTimerRef.current = window.setInterval(() => {
          phase += 0.42;
          const envelope = 0.25 + 0.55 * Math.abs(Math.sin(phase)) * (0.65 + 0.35 * Math.sin(phase * 0.37));
          audioLevelRef.current = Math.min(0.9, envelope);
        }, 48);
      };

      const endCadence = () => {
        if (cadenceTimerRef.current) {
          window.clearInterval(cadenceTimerRef.current);
          cadenceTimerRef.current = null;
        }
        audioLevelRef.current = 0;
        setSpeaking(false);
      };

      utter.onstart = startCadence;
      utter.onend = endCadence;
      utter.onerror = endCadence;
      window.speechSynthesis.speak(utter);
      // Safety start in case browser delays onstart event
      startCadence();
    },
    []
  );

  const speak = useCallback(
    async (text: string, personaLabelOrId: string, enabled = true) => {
      stop();
      if (!enabled || !text.trim()) return;

      const persona = resolvePersonaConfig(personaLabelOrId);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await ttsApi(
          {
            text: text.slice(0, 900),
            voice: persona.voiceName,
            style: persona.speechStyle,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;

        setTtsLatencyMs(res.latencyMs);
        setUsingFallback(false);

        const binaryStr = window.atob(res.audioBase64);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) {
          speakBrowserFallback(text);
          return;
        }

        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => undefined);
        }

        const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
        if (controller.signal.aborted) return;

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;

        source.connect(analyser);
        analyser.connect(ctx.destination);
        sourceRef.current = source;

        const timeData = new Uint8Array(analyser.frequencyBinCount);
        setSpeaking(true);

        const pump = () => {
          if (!sourceRef.current) return;
          analyser.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          // Scale voice RMS cleanly to 0..1 for lip-sync mouth aperture
          audioLevelRef.current = Math.min(1, Math.max(0, (rms - 0.015) * 5.2));
          rafRef.current = requestAnimationFrame(pump);
        };
        rafRef.current = requestAnimationFrame(pump);

        source.onended = () => {
          if (rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
          }
          sourceRef.current = null;
          audioLevelRef.current = 0;
          setSpeaking(false);
        };

        source.start(0);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.info('Server TTS unavailable, using browser voice fallback:', err instanceof Error ? err.message : err);
        speakBrowserFallback(text);
      }
    },
    [speakBrowserFallback, stop]
  );

  return {
    speak,
    stop,
    speaking,
    audioLevelRef,
    ttsLatencyMs,
    usingFallback,
  };
}
