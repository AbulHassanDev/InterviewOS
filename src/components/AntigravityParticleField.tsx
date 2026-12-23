import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  angle: number;
  length: number;
  radius: number;
  isDash: boolean;
  color: string;
  alpha: number;
  driftPhase: number;
  driftSpeed: number;
  driftAmp: number;
}

// Restrained multicolored atmospheric spectrum inspired by clean geometric particle fields
const SPECTRUM = [
  '#4285F4', // clean blue
  '#7B61FF', // soft violet
  '#EA4335', // warm red
  '#FBBC04', // amber gold
  '#9AA0A6', // neutral slate
  '#5F6368', // muted ink
  '#C5CDD6', // silver neutral
];

export function AntigravityParticleField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: -9999, y: -9999, active: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const motionQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(motionQuery?.matches);

    let width = window.innerWidth;
    let height = 640;
    let lastBuiltW = 0;
    let lastBuiltH = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles: Particle[] = [];

    // Cached bounding rect to avoid forced synchronous layout on every pointermove
    let cachedRect: DOMRect | null = null;
    let rectDirty = true;
    const getRect = () => {
      if (rectDirty || !cachedRect) {
        cachedRect = canvas.getBoundingClientRect();
        rectDirty = false;
      }
      return cachedRect;
    };

    const buildParticles = () => {
      const count = Math.min(130, Math.max(58, Math.round((width * height) / 7200)));
      particles = [];
      for (let i = 0; i < count; i++) {
        // Keep central typographic zone gently sparser so headline has immaculate legibility
        let px = Math.random() * width;
        let py = Math.random() * height;
        const dxCenter = (px - width * 0.5) / (width * 0.34);
        const dyCenter = (py - height * 0.46) / (height * 0.28);
        if (dxCenter * dxCenter + dyCenter * dyCenter < 0.72) {
          const theta = Math.atan2(py - height * 0.46, px - width * 0.5);
          const push = 0.85 + Math.random() * 0.65;
          px = width * 0.5 + Math.cos(theta) * width * 0.32 * push;
          py = height * 0.46 + Math.sin(theta) * height * 0.28 * push;
        }

        const isDash = Math.random() < 0.52;
        const color = SPECTRUM[Math.floor(Math.random() * SPECTRUM.length)];
        const isNeutral = color === '#9AA0A6' || color === '#5F6368' || color === '#C5CDD6';

        particles.push({
          x: px,
          y: py,
          homeX: px,
          homeY: py,
          vx: 0,
          vy: 0,
          angle: Math.random() * Math.PI * 2,
          length: isDash ? 4.5 + Math.random() * 8.5 : 0,
          radius: isDash ? 0.95 + Math.random() * 0.55 : 1.3 + Math.random() * 1.5,
          isDash,
          color,
          alpha: isNeutral ? 0.35 + Math.random() * 0.3 : 0.48 + Math.random() * 0.36,
          driftPhase: Math.random() * Math.PI * 2,
          driftSpeed: 0.35 + Math.random() * 0.5,
          driftAmp: 5 + Math.random() * 12,
        });
      }
      lastBuiltW = width;
      lastBuiltH = height;
    };

    let raf = 0;
    let resizeRaf = 0;
    let time = 0;
    let last = performance.now();
    let isVisible = true;
    let pageVisible = typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true;
    let running = false;

    const renderSingleFrame = (dt: number) => {
      if (!reducedMotion) {
        time += dt;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round';

      const ptr = pointerRef.current;
      const influenceR = 165;
      const scale = dt * 60;
      const springK = 0.032 * scale;
      const damping = Math.pow(0.88, scale);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        const targetX = p.homeX + Math.cos(time * p.driftSpeed + p.driftPhase) * p.driftAmp;
        const targetY = p.homeY + Math.sin(time * p.driftSpeed * 0.85 + p.driftPhase) * p.driftAmp;

        if (!reducedMotion && ptr.active) {
          const dx = p.x - ptr.x;
          const dy = p.y - ptr.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < influenceR * influenceR && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const force = ((influenceR - dist) / influenceR) * 2.1 * scale;
            p.vx += (dx / dist) * force;
            p.vy += (dy / dist) * force;
          }
        }

        // Frame-rate independent spring return toward floating orbit home
        p.vx += (targetX - p.x) * springK;
        p.vy += (targetY - p.y) * springK;
        p.vx *= damping;
        p.vy *= damping;
        p.x += p.vx * scale;
        p.y += p.vy * scale;

        ctx.globalAlpha = p.alpha;

        if (p.isDash) {
          const drawAngle = reducedMotion ? p.angle : p.angle + time * 0.14 + p.vx * 0.04;
          const halfLen = p.length * 0.5;
          const dx = Math.cos(drawAngle) * halfLen;
          const dy = Math.sin(drawAngle) * halfLen;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.radius * 1.45;
          ctx.beginPath();
          ctx.moveTo(p.x - dx, p.y - dy);
          ctx.lineTo(p.x + dx, p.y + dy);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const draw = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) * 0.001));
      last = now;
      renderSingleFrame(dt);
      if (!reducedMotion && isVisible && pageVisible) {
        raf = requestAnimationFrame(draw);
      } else {
        running = false;
      }
    };

    const startLoop = () => {
      if (reducedMotion) {
        renderSingleFrame(0);
        return;
      }
      if (!running && isVisible && pageVisible) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    };

    const stopLoop = () => {
      running = false;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const resize = () => {
      rectDirty = true;
      const rect = getRect();
      if (!rect.width || !rect.height) return;
      const nextW = rect.width;
      const nextH = rect.height;
      // Ignore sub-2px layout jitter
      if (Math.abs(nextW - width) < 2 && Math.abs(nextH - height) < 2 && particles.length > 0) {
        return;
      }
      width = nextW;
      height = nextH;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Avoid popping particles on mobile address-bar vertical resize
      if (
        particles.length === 0 ||
        Math.abs(width - lastBuiltW) > 24 ||
        Math.abs(height - lastBuiltH) > 120
      ) {
        buildParticles();
      }
      if (reducedMotion) {
        renderSingleFrame(0);
      }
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
        if (isVisible) startLoop();
        else stopLoop();
      },
      { threshold: 0.01 }
    );
    io.observe(canvas);

    const onScroll = () => {
      rectDirty = true;
    };

    const onVisibility = () => {
      pageVisible = document.visibilityState !== 'hidden';
      if (pageVisible) startLoop();
      else stopLoop();
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stopLoop();
        renderSingleFrame(0);
      } else {
        startLoop();
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!isVisible || reducedMotion) return;
      const rect = getRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (inside) {
        pointerRef.current.x = e.clientX - rect.left;
        pointerRef.current.y = e.clientY - rect.top;
        pointerRef.current.active = true;
      } else {
        pointerRef.current.active = false;
      }
    };

    const onLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', scheduleResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    motionQuery?.addEventListener?.('change', onMotionChange);

    startLoop();

    return () => {
      stopLoop();
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', scheduleResize);
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery?.removeEventListener?.('change', onMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full block transform-gpu"
    />
  );
}
