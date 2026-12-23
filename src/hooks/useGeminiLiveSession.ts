import { useCallback, useEffect, useRef, useState } from 'react';

export type LiveConnectionState = 'idle' | 'connecting' | 'live' | 'fallback' | 'error';
export type LiveActivityState = 'connecting' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused';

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
}

interface UseGeminiLiveOptions {
  onFinalTurn?: (speaker: 'interviewer' | 'candidate', text: string) => void;
  onErrorMessage?: (message: string) => void;
}

// Convert Float32 PCM at any browser sampleRate down to 16kHz signed 16-bit PCM base64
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

// Decode base64 little-endian 16-bit PCM into Float32Array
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

  // Refs read inside audio callbacks & 60fps Canvas loop (no stale closures)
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
      onFinalTurnRef.current?.('candidate', u);
      userBufferRef.current = '';
    }
    const a = aiBufferRef.current.trim();
    if (a) {
      onFinalTurnRef.current?.('interviewer', a);
      aiBufferRef.current = '';
    }
  }, []);

  const cleanup = useCallback(() => {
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

    const ws = wsRef.current;
    wsRef.current = null;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'stop' }));
      } catch {
        // ignore
      }
      ws.close();
    } else if (ws && ws.readyState === WebSocket.CONNECTING) {
      ws.close();
    }

    aiLevelRef.current = 0;
    userLevelRef.current = 0;
  }, [flushBuffers, stopPlaybackQueue]);

  useEffect(() => {
    return () => {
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

  const start = useCallback(
    async (cfg: LiveSessionStartConfig): Promise<boolean> => {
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

      // Dedicated 24kHz playback context per Gemini Live API guidelines
      const outputCtx = new AudioCtx({ sampleRate: 24000 });
      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      analyser.connect(outputCtx.destination);
      outputCtxRef.current = outputCtx;
      outputAnalyserRef.current = analyser;
      nextStartTimeRef.current = outputCtx.currentTime;

      // Pump real-time 24kHz output audio RMS into aiLevelRef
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

      // Dedicated 16kHz input capture context
      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      await Promise.all([
        outputCtx.resume().catch(() => undefined),
        inputCtx.resume().catch(() => undefined),
      ]);

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/live-interview`;

      return new Promise<boolean>((resolve) => {
        let settled = false;
        const finish = (ok: boolean) => {
          if (!settled) {
            settled = true;
            resolve(ok);
          }
        };

        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        const connectTimeout = window.setTimeout(() => {
          if (ws.readyState !== WebSocket.OPEN) {
            const msg = 'Live voice connection timed out. Switch to Turn Mode to keep practicing.';
            setErrorMsg(msg);
            setConnectionState('fallback');
            cleanup();
            finish(false);
          }
        }, 9000);

        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'start', ...cfg }));
        };

        ws.onmessage = (event) => {
          let msg: {
            type: string;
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
            setConnectionState('live');
            setLiveState('thinking');
            if (typeof msg.latencyMs === 'number') setLatencyMs(msg.latencyMs);

            // Wire microphone streaming once Gemini Live session is ready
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
            // Connect through zero-gain sink so we never echo the user's mic back to speakers
            const silentGain = inputCtx.createGain();
            silentGain.gain.value = 0;
            processor.connect(silentGain);
            silentGain.connect(inputCtx.destination);
            finish(true);
          } else if (msg.type === 'audio' && msg.audio) {
            schedulePcmChunk(msg.audio);
          } else if (msg.type === 'inputTranscript' && msg.text) {
            // If interviewer was mid-turn, commit its transcript cleanly
            if (aiBufferRef.current.trim()) {
              onFinalTurnRef.current?.('interviewer', aiBufferRef.current.trim());
              aiBufferRef.current = '';
            }
            userBufferRef.current += msg.text;
            setCandidateCaption(userBufferRef.current.trim().slice(-240));
          } else if (msg.type === 'outputTranscript' && msg.text) {
            // Commit candidate turn when interviewer begins replying
            if (userBufferRef.current.trim()) {
              onFinalTurnRef.current?.('candidate', userBufferRef.current.trim());
              userBufferRef.current = '';
            }
            aiBufferRef.current += msg.text;
            setLiveCaption(aiBufferRef.current.trim());
          } else if (msg.type === 'interrupted') {
            stopPlaybackQueue();
            if (aiBufferRef.current.trim()) {
              onFinalTurnRef.current?.('interviewer', `${aiBufferRef.current.trim()} [interrupted]`);
              aiBufferRef.current = '';
            }
            setLiveState('listening');
          } else if (msg.type === 'turnComplete') {
            if (aiBufferRef.current.trim()) {
              onFinalTurnRef.current?.('interviewer', aiBufferRef.current.trim());
              aiBufferRef.current = '';
            }
            if (activeSourcesRef.current.size === 0 && !pausedRef.current) {
              setLiveState('listening');
            }
          } else if (msg.type === 'error') {
            window.clearTimeout(connectTimeout);
            const message = msg.message || 'Real-time voice session error.';
            setErrorMsg(message);
            setConnectionState('fallback');
            onErrorRef.current?.(message);
            finish(false);
          } else if (msg.type === 'closed') {
            flushBuffers();
            setConnectionState((prev) => (prev === 'live' ? 'idle' : prev));
            setLiveState('idle');
          }
        };

        ws.onerror = () => {
          window.clearTimeout(connectTimeout);
          const msg = 'Could not reach live voice endpoint. Switching to Turn Mode.';
          setErrorMsg(msg);
          setConnectionState('fallback');
          onErrorRef.current?.(msg);
          finish(false);
        };

        ws.onclose = () => {
          window.clearTimeout(connectTimeout);
          if (!settled) {
            setConnectionState('fallback');
            finish(false);
          }
        };
      });
    },
    [cleanup, flushBuffers, schedulePcmChunk, stopPlaybackQueue]
  );

  const stop = useCallback(() => {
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

  const sendText = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean || wsRef.current?.readyState !== WebSocket.OPEN) return false;
    if (userBufferRef.current.trim()) {
      onFinalTurnRef.current?.('candidate', userBufferRef.current.trim());
      userBufferRef.current = '';
    }
    onFinalTurnRef.current?.('candidate', clean);
    setCandidateCaption(clean);
    setLiveState('thinking');
    wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    return true;
  }, []);

  const sendWorkspaceUpdate = useCallback((liveArtifact: string) => {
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
