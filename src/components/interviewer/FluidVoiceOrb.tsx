import { useEffect, useRef } from 'react';

export type OrbActivityState = 'connecting' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused';

interface FluidVoiceOrbProps {
  state: OrbActivityState;
  aiLevelRef?: { current: number };
  userLevelRef?: { current: number };
  accentHex?: string;
  reducedMotion?: boolean;
  size?: 'hero' | 'compact' | 'mini';
  tone?: 'dark' | 'light';
}

interface Palette {
  coreInner: string;
  coreMid: string;
  coreOuter: string;
  ringA: string;
  ringB: string;
  ringC: string;
  glow: string;
  orbit: string;
  particle: string;
}

// Bespoke Bang & Olufsen / architectural acoustics palette (champagne, obsidian, deep forest ink — zero neon AI glow)
const DARK_PALETTES: Record<OrbActivityState, Palette> = {
  connecting: {
    coreInner: '#E7E2D8',
    coreMid: '#8F887A',
    coreOuter: '#2A2723',
    ringA: 'rgba(214, 206, 191, 0.52)',
    ringB: 'rgba(143, 136, 122, 0.34)',
    ringC: 'rgba(120, 113, 108, 0.18)',
    glow: 'rgba(214, 206, 191, 0.14)',
    orbit: 'rgba(231, 226, 216, 0.14)',
    particle: 'rgba(231, 226, 216, 0.45)',
  },
  idle: {
    coreInner: '#DFDBD2',
    coreMid: '#6E695F',
    coreOuter: '#1E1D1B',
    ringA: 'rgba(201, 192, 174, 0.42)',
    ringB: 'rgba(138, 130, 116, 0.25)',
    ringC: 'rgba(120, 113, 108, 0.14)',
    glow: 'rgba(201, 192, 174, 0.10)',
    orbit: 'rgba(231, 226, 216, 0.11)',
    particle: 'rgba(231, 226, 216, 0.35)',
  },
  listening: {
    coreInner: '#E8F0EC',
    coreMid: '#3C6E63',
    coreOuter: '#172824',
    ringA: 'rgba(167, 199, 189, 0.65)',
    ringB: 'rgba(92, 138, 125, 0.38)',
    ringC: 'rgba(92, 138, 125, 0.18)',
    glow: 'rgba(92, 138, 125, 0.16)',
    orbit: 'rgba(208, 226, 220, 0.14)',
    particle: 'rgba(208, 226, 220, 0.48)',
  },
  thinking: {
    coreInner: '#F1ECE2',
    coreMid: '#8C7A5B',
    coreOuter: '#24201A',
    ringA: 'rgba(207, 185, 146, 0.62)',
    ringB: 'rgba(156, 134, 96, 0.36)',
    ringC: 'rgba(156, 134, 96, 0.16)',
    glow: 'rgba(184, 158, 112, 0.15)',
    orbit: 'rgba(231, 220, 198, 0.14)',
    particle: 'rgba(231, 220, 198, 0.45)',
  },
  speaking: {
    coreInner: '#FAF7F0',
    coreMid: '#B8A689',
    coreOuter: '#23211E',
    ringA: 'rgba(232, 222, 204, 0.78)',
    ringB: 'rgba(176, 158, 128, 0.46)',
    ringC: 'rgba(143, 131, 112, 0.22)',
    glow: 'rgba(212, 196, 168, 0.20)',
    orbit: 'rgba(242, 236, 224, 0.16)',
    particle: 'rgba(242, 236, 224, 0.56)',
  },
  paused: {
    coreInner: '#D6D3CD',
    coreMid: '#57534E',
    coreOuter: '#1C1917',
    ringA: 'rgba(168, 162, 158, 0.3)',
    ringB: 'rgba(120, 113, 108, 0.18)',
    ringC: 'rgba(87, 83, 78, 0.12)',
    glow: 'rgba(120, 113, 108, 0.06)',
    orbit: 'rgba(168, 162, 158, 0.1)',
    particle: 'rgba(168, 162, 158, 0.22)',
  },
};

const LIGHT_PALETTES: Record<OrbActivityState, Palette> = {
  connecting: {
    coreInner: '#57534E',
    coreMid: '#292524',
    coreOuter: '#141413',
    ringA: 'rgba(28, 25, 23, 0.42)',
    ringB: 'rgba(87, 83, 78, 0.24)',
    ringC: 'rgba(120, 113, 108, 0.14)',
    glow: 'rgba(20, 20, 19, 0.07)',
    orbit: 'rgba(20, 20, 19, 0.10)',
    particle: 'rgba(28, 25, 23, 0.32)',
  },
  idle: {
    coreInner: '#44403C',
    coreMid: '#1C1917',
    coreOuter: '#0C0A09',
    ringA: 'rgba(28, 25, 23, 0.34)',
    ringB: 'rgba(87, 83, 78, 0.18)',
    ringC: 'rgba(120, 113, 108, 0.10)',
    glow: 'rgba(20, 20, 19, 0.05)',
    orbit: 'rgba(20, 20, 19, 0.09)',
    particle: 'rgba(28, 25, 23, 0.26)',
  },
  listening: {
    coreInner: '#3F6A60',
    coreMid: '#1C453E',
    coreOuter: '#102622',
    ringA: 'rgba(28, 69, 62, 0.56)',
    ringB: 'rgba(28, 69, 62, 0.30)',
    ringC: 'rgba(28, 69, 62, 0.14)',
    glow: 'rgba(28, 69, 62, 0.11)',
    orbit: 'rgba(28, 69, 62, 0.14)',
    particle: 'rgba(28, 69, 62, 0.38)',
  },
  thinking: {
    coreInner: '#8C7450',
    coreMid: '#52432D',
    coreOuter: '#211B12',
    ringA: 'rgba(116, 94, 62, 0.50)',
    ringB: 'rgba(140, 116, 80, 0.28)',
    ringC: 'rgba(140, 116, 80, 0.14)',
    glow: 'rgba(140, 116, 80, 0.10)',
    orbit: 'rgba(116, 94, 62, 0.14)',
    particle: 'rgba(116, 94, 62, 0.34)',
  },
  speaking: {
    coreInner: '#3B665D',
    coreMid: '#1C453E',
    coreOuter: '#141413',
    ringA: 'rgba(28, 69, 62, 0.62)',
    ringB: 'rgba(116, 94, 62, 0.32)',
    ringC: 'rgba(28, 25, 23, 0.16)',
    glow: 'rgba(28, 69, 62, 0.12)',
    orbit: 'rgba(20, 20, 19, 0.12)',
    particle: 'rgba(28, 69, 62, 0.38)',
  },
  paused: {
    coreInner: '#A8A29E',
    coreMid: '#78716C',
    coreOuter: '#44403C',
    ringA: 'rgba(120, 113, 108, 0.28)',
    ringB: 'rgba(120, 113, 108, 0.16)',
    ringC: 'rgba(120, 113, 108, 0.08)',
    glow: 'rgba(120, 113, 108, 0.04)',
    orbit: 'rgba(120, 113, 108, 0.10)',
    particle: 'rgba(120, 113, 108, 0.22)',
  },
};

const SIZE_CLASSES: Record<NonNullable<FluidVoiceOrbProps['size']>, string> = {
  hero: 'w-60 h-60 sm:w-72 sm:h-72 lg:w-80 lg:h-80',
  compact: 'w-32 h-32 sm:w-36 sm:h-36',
  mini: 'w-24 h-24 sm:w-28 sm:h-28',
};

interface Particle {
  angle: number;
  radiusFrac: number;
  speed: number;
  size: number;
  alpha: number;
}

export function FluidVoiceOrb({
  state,
  aiLevelRef,
  userLevelRef,
  reducedMotion = false,
  size = 'hero',
  tone = 'dark',
}: FluidVoiceOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<OrbActivityState>(state);
  const reducedRef = useRef(reducedMotion);
  const toneRef = useRef(tone);
  const kickRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    stateRef.current = state;
    kickRef.current?.();
  }, [state]);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    kickRef.current?.();
  }, [reducedMotion]);

  useEffect(() => {
    toneRef.current = tone;
    kickRef.current?.();
  }, [tone]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let osReduced = Boolean(motionQuery?.matches);

    let width = 300;
    let height = 300;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const particleCount = size === 'hero' ? 24 : 14;
    const particles: Particle[] = Array.from({ length: particleCount }, (_, i) => ({
      angle: (Math.PI * 2 * i) / particleCount + Math.random() * 0.35,
      radiusFrac: 0.36 + (i % 4) * 0.035,
      speed: (0.1 + (i % 4) * 0.04) * (i % 2 === 0 ? 1 : -1),
      size: size === 'hero' ? 1.1 + (i % 2) * 0.6 : 0.9,
      alpha: 0.25 + (i % 3) * 0.16,
    }));

    const points = 96;
    const xs = new Float32Array(points);
    const ys = new Float32Array(points);
    let smoothEnergy = 0;
    let smoothPhase = 0;
    let raf = 0;
    let resizeRaf = 0;
    let running = false;
    let isVisible = true;
    let pageVisible = typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true;
    let lastTime = performance.now();

    const drawFluidRing = (
      cx: number,
      cy: number,
      baseR: number,
      t: number,
      energy: number,
      freqA: number,
      freqB: number,
      phaseOffset: number,
      ampBase: number,
      strokeColor: string,
      fillColor: string | null,
      lineWidth: number
    ) => {
      for (let i = 0; i < points; i++) {
        const theta = (Math.PI * 2 * i) / points;
        const wave =
          Math.sin(theta * freqA + t * 1.65 + phaseOffset) * 0.55 +
          Math.cos(theta * freqB - t * 1.25 + phaseOffset * 1.5) * 0.35 +
          Math.sin(theta * (freqA + 2) + t * 2.2) * 0.1;
        const r = baseR + wave * (ampBase + energy * baseR * 0.18);
        xs[i] = cx + Math.cos(theta) * r;
        ys[i] = cy + Math.sin(theta) * r;
      }

      ctx.beginPath();
      const firstMidX = (xs[points - 1] + xs[0]) * 0.5;
      const firstMidY = (ys[points - 1] + ys[0]) * 0.5;
      ctx.moveTo(firstMidX, firstMidY);
      for (let i = 0; i < points; i++) {
        const next = (i + 1) % points;
        const midX = (xs[i] + xs[next]) * 0.5;
        const midY = (ys[i] + ys[next]) * 0.5;
        ctx.quadraticCurveTo(xs[i], ys[i], midX, midY);
      }
      ctx.closePath();

      if (fillColor) {
        ctx.fillStyle = fillColor;
        ctx.fill();
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    const drawSingleFrame = (dt: number) => {
      const curState = stateRef.current;
      const palette = toneRef.current === 'light' ? LIGHT_PALETTES[curState] : DARK_PALETTES[curState];
      const calm = reducedRef.current || osReduced || curState === 'paused';

      const aiLevel = aiLevelRef?.current ?? 0;
      const userLevel = userLevelRef?.current ?? 0;
      let targetEnergy = 0;
      if (curState === 'speaking') {
        targetEnergy = Math.max(0.24, aiLevel);
      } else if (curState === 'listening') {
        targetEnergy = Math.max(0.12, userLevel * 0.9);
      } else if (curState === 'thinking' || curState === 'connecting') {
        targetEnergy = 0.16;
      } else if (curState === 'idle') {
        targetEnergy = 0.06;
      }

      const blend = 1 - Math.exp(-(calm ? 5 : 10) * dt);
      smoothEnergy += (targetEnergy - smoothEnergy) * blend;
      smoothPhase += calm ? dt * 0.2 : dt * (0.85 + smoothEnergy * 1.5);

      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const cy = height * 0.5;
      const baseR = Math.min(width, height) * 0.27;

      // Restrained acoustic halo
      const glowR = baseR * (1.75 + smoothEnergy * 0.28);
      const glowGrad = ctx.createRadialGradient(cx, cy, baseR * 0.25, cx, cy, glowR);
      glowGrad.addColorStop(0, palette.glow);
      glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Precision outer hairline compass ring
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * (1.42 + smoothEnergy * 0.08), 0, Math.PI * 2);
      ctx.strokeStyle = palette.orbit;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Thinking / Connecting orbital arc
      if (curState === 'thinking' || curState === 'connecting') {
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 1.42, smoothPhase * 1.5, smoothPhase * 1.5 + Math.PI * 0.45);
        ctx.strokeStyle = palette.ringA;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Layered harmonic ribbons
      const amp = calm ? 0.4 : size === 'hero' ? 4.8 : 2.6;
      drawFluidRing(cx, cy, baseR * (1.18 + smoothEnergy * 0.12), smoothPhase, smoothEnergy, 3, 5, 0, amp * 1.15, palette.ringC, null, 1);
      drawFluidRing(cx, cy, baseR * (1.05 + smoothEnergy * 0.1), smoothPhase * 1.12, smoothEnergy, 4, 3, 1.4, amp, palette.ringB, palette.ringC, 1.25);
      drawFluidRing(cx, cy, baseR * (0.94 + smoothEnergy * 0.08), smoothPhase * 1.28, smoothEnergy, 5, 2, 2.9, amp * 0.85, palette.ringA, null, 1.5);

      // Machined obsidian / champagne acoustic core
      const coreR = baseR * (0.7 + smoothEnergy * 0.08);
      const coreGrad = ctx.createRadialGradient(
        cx - coreR * 0.28,
        cy - coreR * 0.3,
        coreR * 0.06,
        cx,
        cy,
        coreR
      );
      coreGrad.addColorStop(0, palette.coreInner);
      coreGrad.addColorStop(0.48, palette.coreMid);
      coreGrad.addColorStop(1, palette.coreOuter);

      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.fill();

      // Fine specular bevel rim
      ctx.beginPath();
      ctx.arc(cx, cy, coreR - 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = toneRef.current === 'light' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle index dots
      if (!calm) {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.angle += p.speed * dt * (1 + smoothEnergy * 1.6);
          const pr = Math.min(width, height) * (p.radiusFrac + smoothEnergy * 0.04);
          const px = cx + Math.cos(p.angle) * pr;
          const py = cy + Math.sin(p.angle) * pr * 0.94;
          ctx.fillStyle = palette.particle;
          ctx.globalAlpha = p.alpha;
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      return calm;
    };

    const renderFrame = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      const calm = drawSingleFrame(dt);
      if (!calm && isVisible && pageVisible) {
        raf = requestAnimationFrame(renderFrame);
      } else {
        running = false;
      }
    };

    const kick = () => {
      const calm = reducedRef.current || osReduced || stateRef.current === 'paused';
      if (calm) {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        running = false;
        drawSingleFrame(0.016);
        return;
      }
      if (!running && isVisible && pageVisible) {
        running = true;
        lastTime = performance.now();
        raf = requestAnimationFrame(renderFrame);
      }
    };
    kickRef.current = kick;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSingleFrame(0.016);
    };

    const scheduleResize = () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        resize();
      });
    };

    resize();
    const ro = new ResizeObserver(scheduleResize);
    ro.observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
        if (isVisible) kick();
        else {
          running = false;
          if (raf) {
            cancelAnimationFrame(raf);
            raf = 0;
          }
        }
      },
      { threshold: 0.01 }
    );
    io.observe(canvas);

    const onVisibility = () => {
      pageVisible = document.visibilityState !== 'hidden';
      if (pageVisible) kick();
      else {
        running = false;
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      }
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      osReduced = e.matches;
      kick();
    };

    document.addEventListener('visibilitychange', onVisibility);
    motionQuery?.addEventListener?.('change', onMotionChange);

    kick();

    return () => {
      kickRef.current = null;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery?.removeEventListener?.('change', onMotionChange);
    };
  }, [aiLevelRef, userLevelRef, size]);

  return (
    <canvas
      ref={canvasRef}
      className={`block ${SIZE_CLASSES[size]} select-none transform-gpu`}
      aria-label={`Live AI voice visualizer (${state})`}
      role="img"
    />
  );
}
