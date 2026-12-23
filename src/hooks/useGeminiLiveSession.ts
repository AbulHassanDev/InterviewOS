import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase';

export type LiveConnectionState = 'idle' | 'connecting' | 'reconnecting' | 'live' | 'fallback' | 'error';
export type LiveActivityState = 'connecting' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused';

const MAX_RECONNECT_ATTEMPTS = 3;
const RECONNECT_DELAYS_MS = [600, 1400, 2800];
const FATAL_ERROR_CODES = new Set(['AI_KEY_MISSING', 'AUTH_REQUIRED', 'VALIDATION_ERROR']);

export interface LiveSessionStartConfig {
  role: string;
  company?: string;
  targetVersion?: number;
  interviewType: 'behavioral' | 'technical' | 'system_design' | 'case' | 'leadership' | 'mixed';
  difficulty: 'foundational' | 'intermediate' | 'advanced';
  persona: string;
  voiceName: string;
  language: string;
  targetQuestions: number;
  jdText?: string;
  resumeText?: string;
  liveArtifact?: string;
  inviteCode?: string;
  consentConfirmed?: boolean;
}

interface UseGeminiLiveOptions {
  onFinalTurn?: (speaker: 'interviewer' | 'candidate', text: string) => void;
  onErrorMessage?: (message: string) => void;
}

function float32ToPcm16Base64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples = input;
  if (inputSampleRate !== targetRate && inputSampleRate > 0) {
    const ratio = inputSampleRate / targetRate;
    const outLength = Math.max(1, Math.floor(input.length / ratio));
    const resampled = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const idx = Math.floor(i * ratio);
      resampled[i] = input[Math.min(idx, input.length - 1)];
    }
    samples = resampled;
  }

  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const count = Math.floor(len / 2);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

function computeRms(data: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i] * data[i];
  }
  return Math.sqrt(sum / Math.max(1, data.length));
}

export function useGeminiLiveSession(options: UseGeminiLiveOptions = {}) {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('idle');
  const [liveState, setLiveState] = useState<LiveActivityState>('idle');
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [liveCaption, setLiveCaption] = useState('');
  const [candidateCaption, setCandidateCaption] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const levelRafRef = useRef<number | null>(null);

  const manualStopRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const lastCfgRef = useRef<LiveSessionStartConfig | null>(null);
  const sessionHistoryRef = useRef<string[]>([]);

  const micMutedRef = useRef(false);
  const pausedRef = useRef(false);
  const aiLevelRef = useRef(0);
  const userLevelRef = useRef(0);
  const aiBufferRef = useRef('');
  const userBufferRef = useRef('');
  const onFinalTurnRef = useRef(options.onFinalTurn);
  const onErrorRef = useRef(options.onErrorMessage);

  useEffect(() => {
    onFinalTurnRef.current = options.onFinalTurn;
    onErrorRef.current = options.onErrorMessage;
  }, [options.onFinalTurn, options.onErrorMessage]);

  const recordTurn = useCallback((speaker: 'interviewer' | 'candidate', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    sessionHistoryRef.current = [...sessionHistoryRef.current.slice(-16), `${speaker}: ${clean}`];
    onFinalTurnRef.current?.(speaker, clean);
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    aiLevelRef.current = 0;
  }, []);

  const flushBuffers = useCallback(() => {
    const u = userBufferRef.current.trim();
    if (u) {
      recordTurn('candidate', u);
      userBufferRef.current = '';
    }
    const a = aiBufferRef.current.trim();
    if (a) {
      recordTurn('interviewer', a);
      aiBufferRef.current = '';
    }
  }, [recordTurn]);

  const cleanupSocketOnly = useCallback(() => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'stop' }));
        } catch {
          // ignore
        }
        ws.close();
      } else if (ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }
  }, []);

  const cleanup = useCallback(() => {
    clearReconnectTimer();
    if (levelRafRef.current) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    stopPlaybackQueue();
    flushBuffers();

    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;

    mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    mediaStreamRef.current = null;

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => undefined);
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => undefined);
      outputCtxRef.current = null;
    }
    outputAnalyserRef.current = null;

    cleanupSocketOnly();

    aiLevelRef.current = 0;
    userLevelRef.current = 0;
  }, [cleanupSocketOnly, clearReconnectTimer, flushBuffers, stopPlaybackQueue]);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      cleanup();
    };
  }, [cleanup]);

  const schedulePcmChunk = useCallback((base64: string) => {
    const ctx = outputCtxRef.current;
    const analyser = outputAnalyserRef.current;
    if (!ctx || !analyser || pausedRef.current) return;

    const floatData = pcm16Base64ToFloat32(base64);
    if (!floatData.length) return;

    const audioBuffer = ctx.createBuffer(1, floatData.length, 24000);
    audioBuffer.getChannelData(0).set(floatData);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(analyser);

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now + 0.02) {
      nextStartTimeRef.current = now + 0.04;
    }
    const startAt = nextStartTimeRef.current;
    nextStartTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setLiveState('speaking');

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && !pausedRef.current) {
        setLiveState('listening');
      }
    };

    source.start(startAt);
  }, []);

  const openSocket = useCallback(
    async (cfg: LiveSessionStartConfig, isReconnect: boolean): Promise<boolean> => {
      const stream = mediaStreamRef.current;
      const inputCtx = inputCtxRef.current;
      if (!stream || !inputCtx) return false;

      cleanupSocketOnly();

      let authToken: string | undefined;
      if (auth.currentUser) {
        try {
          authToken = await auth.currentUser.getIdToken();
        } catch {
          authToken = undefined;
        }
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/live-interview`;
      const resumeTranscript = isReconnect
        ? sessionHistoryRef.current.join('\n').slice(-3800) || undefined
        : undefined;

      return new Promise<boolean>((resolve) => {
        let settled = false;
        let sawFatalError = false;
        let becameReady = false;

        const finish = (ok: boolean) => {
          if (!settled) {
            settled = true;
            resolve(ok);
          }
        };

        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        const connectTimeout = window.setTimeout(() => {
          if (ws.readyState !== WebSocket.OPEN || !becameReady) {
            cleanupSocketOnly();
            finish(false);
          }
        }, 9000);

        const triggerReconnect = () => {
          if (manualStopRef.current || sawFatalError || !lastCfgRef.current) return;
          if (reconnectAttemptRef.current >= MAX_RECONNECT_ATTEMPTS) {
            const msg = 'Live voice disconnected after retries. Switch to Turn Mode to continue.';
            setErrorMsg(msg);
            setConnectionState('fallback');
            setLiveState('idle');
            onErrorRef.current?.(msg);
            return;
          }
          const nextAttempt = reconnectAttemptRef.current + 1;
          reconnectAttemptRef.current = nextAttempt;
          setReconnectAttempt(nextAttempt);
          setConnectionState('reconnecting');
          setLiveState('connecting');
          flushBuffers();

          const delay = RECONNECT_DELAYS_MS[nextAttempt - 1] ?? 2800;
          clearReconnectTimer();
          reconnectTimerRef.current = window.setTimeout(() => {
            if (manualStopRef.current || !lastCfgRef.current) return;
            void openSocket(lastCfgRef.current, true).then((ok) => {
              if (!ok && !manualStopRef.current && !sawFatalError) {
                triggerReconnect();
              }
            });
          }, delay);
        };

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'start',
              role: cfg.role,
              company: cfg.company,
              targetVersion: cfg.targetVersion,
              interviewType: cfg.interviewType,
              difficulty: cfg.difficulty,
              persona: cfg.persona,
              voiceName: cfg.voiceName,
              language: cfg.language,
              targetQuestions: cfg.targetQuestions,
              jdText: cfg.jdText,
              resumeText: cfg.resumeText,
              liveArtifact: cfg.liveArtifact,
              inviteCode: cfg.inviteCode,
              authToken,
              consentConfirmed: true,
              audioStorageEnabled: false,
              resumeTranscript,
            })
          );
        };

        ws.onmessage = (event) => {
          let msg: {
            type: string;
            code?: string;
            audio?: string;
            text?: string;
            latencyMs?: number;
            message?: string;
          };
          try {
            msg = JSON.parse(event.data);
          } catch {
            return;
          }

          if (msg.type === 'ready') {
            window.clearTimeout(connectTimeout);
            becameReady = true;
            reconnectAttemptRef.current = 0;
            setReconnectAttempt(0);
            setErrorMsg(null);
            setConnectionState('live');
            setLiveState('thinking');
            if (typeof msg.latencyMs === 'number') setLatencyMs(msg.latencyMs);

            // Re-wire mic processor to the active WebSocket instance cleanly
            try {
              processorRef.current?.disconnect();
            } catch {
              // ignore
            }
            const srcNode = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              const ch = e.inputBuffer.getChannelData(0);
              const rms = computeRms(ch);
              const activeMic = !micMutedRef.current && !pausedRef.current;
              userLevelRef.current = activeMic ? Math.min(1, Math.max(0, (rms - 0.008) * 6.5)) : 0;

              if (!activeMic || ws.readyState !== WebSocket.OPEN) return;
              const base64 = float32ToPcm16Base64(ch, inputCtx.sampleRate);
              ws.send(JSON.stringify({ type: 'audio', audio: base64 }));
            };
            srcNode.connect(processor);
            const silentGain = inputCtx.createGain();
            silentGain.gain.value = 0;
            processor.connect(silentGain);
            silentGain.connect(inputCtx.destination);
            finish(true);
          } else if (msg.type === 'audio' && msg.audio) {
            schedulePcmChunk(msg.audio);
          } else if (msg.type === 'inputTranscript' && msg.text) {
            if (aiBufferRef.current.trim()) {
              recordTurn('interviewer', aiBufferRef.current);
              aiBufferRef.current = '';
            }
            userBufferRef.current += msg.text;
            setCandidateCaption(userBufferRef.current.trim().slice(-240));
          } else if (msg.type === 'outputTranscript' && msg.text) {
            if (userBufferRef.current.trim()) {
              recordTurn('candidate', userBufferRef.current);
              userBufferRef.current = '';
            }
            aiBufferRef.current += msg.text;
            setLiveCaption(aiBufferRef.current.trim());
          } else if (msg.type === 'interrupted') {
            stopPlaybackQueue();
            if (aiBufferRef.current.trim()) {
              recordTurn('interviewer', `${aiBufferRef.current.trim()} [interrupted]`);
              aiBufferRef.current = '';
            }
            setLiveState('listening');
          } else if (msg.type === 'turnComplete') {
            if (aiBufferRef.current.trim()) {
              recordTurn('interviewer', aiBufferRef.current);
              aiBufferRef.current = '';
            }
            if (activeSourcesRef.current.size === 0 && !pausedRef.current) {
              setLiveState('listening');
            }
          } else if (msg.type === 'error') {
            window.clearTimeout(connectTimeout);
            const message = msg.message || 'Real-time voice session error.';
            if (msg.code && FATAL_ERROR_CODES.has(msg.code)) {
              sawFatalError = true;
              setErrorMsg(message);
              setConnectionState('fallback');
              onErrorRef.current?.(message);
              finish(false);
            } else if (!becameReady) {
              setErrorMsg(message);
              finish(false);
            } else {
              triggerReconnect();
            }
          } else if (msg.type === 'closed') {
            flushBuffers();
            if (!manualStopRef.current && becameReady && !sawFatalError) {
              triggerReconnect();
            } else {
              setConnectionState((prev) => (prev === 'live' ? 'idle' : prev));
              setLiveState('idle');
            }
          }
        };

        ws.onerror = () => {
          window.clearTimeout(connectTimeout);
          if (!becameReady) {
            finish(false);
          }
        };

        ws.onclose = () => {
          window.clearTimeout(connectTimeout);
          if (!settled) {
            if (!isReconnect && !sawFatalError) {
              const msg = 'Could not reach live voice endpoint. Switching to Turn Mode.';
              setErrorMsg(msg);
              setConnectionState('fallback');
            }
            finish(false);
          } else if (becameReady && !manualStopRef.current && !sawFatalError) {
            triggerReconnect();
          }
        };
      });
    },
    [cleanupSocketOnly, clearReconnectTimer, flushBuffers, recordTurn, schedulePcmChunk, stopPlaybackQueue]
  );

  const start = useCallback(
    async (cfg: LiveSessionStartConfig): Promise<boolean> => {
      manualStopRef.current = false;
      reconnectAttemptRef.current = 0;
      setReconnectAttempt(0);
      lastCfgRef.current = cfg;
      sessionHistoryRef.current = [];
      cleanup();
      setErrorMsg(null);
      setLiveCaption('');
      setCandidateCaption('');
      setLatencyMs(null);
      setMicMuted(false);
      micMutedRef.current = false;
      setPaused(false);
      pausedRef.current = false;
      setConnectionState('connecting');
      setLiveState('connecting');

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx || !navigator.mediaDevices?.getUserMedia) {
        const msg = 'Live browser audio unavailable. Switching to guided Turn Mode.';
        setErrorMsg(msg);
        setConnectionState('fallback');
        onErrorRef.current?.(msg);
        return false;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch {
        const msg = 'Microphone permission was declined. You can continue cleanly in Turn Mode.';
        setErrorMsg(msg);
        setConnectionState('fallback');
        onErrorRef.current?.(msg);
        return false;
      }

      mediaStreamRef.current = stream;

      const outputCtx = new AudioCtx({ sampleRate: 24000 });
      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      analyser.connect(outputCtx.destination);
      outputCtxRef.current = outputCtx;
      outputAnalyserRef.current = analyser;
      nextStartTimeRef.current = outputCtx.currentTime;

      const timeData = new Uint8Array(analyser.frequencyBinCount);
      const pumpOutputLevel = () => {
        if (!outputAnalyserRef.current) return;
        if (activeSourcesRef.current.size > 0 && !pausedRef.current) {
          outputAnalyserRef.current.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          aiLevelRef.current = Math.min(1, Math.max(0, (rms - 0.01) * 5.6));
        } else {
          aiLevelRef.current *= 0.85;
        }
        levelRafRef.current = requestAnimationFrame(pumpOutputLevel);
      };
      levelRafRef.current = requestAnimationFrame(pumpOutputLevel);

      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      await Promise.all([
        outputCtx.resume().catch(() => undefined),
        inputCtx.resume().catch(() => undefined),
      ]);

      const ok = await openSocket(cfg, false);
      if (!ok && !manualStopRef.current) {
        cleanup();
        setConnectionState('fallback');
      }
      return ok;
    },
    [cleanup, openSocket]
  );

  const stop = useCallback(() => {
    manualStopRef.current = true;
    lastCfgRef.current = null;
    reconnectAttemptRef.current = 0;
    setReconnectAttempt(0);
    cleanup();
    setConnectionState('idle');
    setLiveState('idle');
  }, [cleanup]);

  const toggleMute = useCallback(() => {
    setMicMuted((prev) => {
      const next = !prev;
      micMutedRef.current = next;
      return next;
    });
  }, []);

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      pausedRef.current = next;
      if (next) {
        stopPlaybackQueue();
        setLiveState('paused');
      } else {
        setLiveState('listening');
      }
      return next;
    });
  }, [stopPlaybackQueue]);

  const sendText = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || wsRef.current?.readyState !== WebSocket.OPEN) return false;
      if (userBufferRef.current.trim()) {
        recordTurn('candidate', userBufferRef.current);
        userBufferRef.current = '';
      }
      recordTurn('candidate', clean);
      setCandidateCaption(clean);
      setLiveState('thinking');
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
      return true;
    },
    [recordTurn]
  );

  const sendWorkspaceUpdate = useCallback((liveArtifact: string) => {
    if (lastCfgRef.current) {
      lastCfgRef.current = { ...lastCfgRef.current, liveArtifact };
    }
    if (wsRef.current?.readyState !== WebSocket.OPEN) return false;
    wsRef.current.send(JSON.stringify({ type: 'context', liveArtifact }));
    return true;
  }, []);

  const sendVerifyProbe = useCallback((reason: string, snippet?: string) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return false;
    wsRef.current.send(JSON.stringify({ type: 'verify_probe', reason, snippet }));
    return true;
  }, []);

  return {
    connectionState,
    liveState,
    reconnectAttempt,
    maxReconnectAttempts: MAX_RECONNECT_ATTEMPTS,
    micMuted,
    paused,
    latencyMs,
    liveCaption,
    candidateCaption,
    errorMsg,
    aiLevelRef,
    userLevelRef,
    start,
    stop,
    toggleMute,
    togglePause,
    sendText,
    sendWorkspaceUpdate,
    sendVerifyProbe,
  };
}
