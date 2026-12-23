import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { EASE_EDITORIAL } from './MotionPrimitives';

type StageMode = 'voice' | 'probing' | 'integrity';

interface ModeConfig {
  id: StageMode;
  label: string;
  caption: string;
  metricLabel: string;
  metricValue: string;
  ringColor: string;
  accentColor: string;
  secondaryColor: string;
  dotLight: string;
  coreStops: [string, string, string];
  auraRgba: string;
  ellipseRgb: string;
  rotationSpeed: number;
  waveAmp: number;
}

const MODES: Record<StageMode, ModeConfig> = {
  voice: {
    id: 'voice',
    label: 'Live Voice',
    caption: '“Walk me through how you prevented cascading retries during the regional failover.”',
    metricLabel: 'Latency',
    metricValue: '184 ms',
    ringColor: 'rgba(140, 107, 67, 0.78)',
    accentColor: '#8C6B43',
    secondaryColor: 'rgba(20, 20, 19, 0.22)',
    dotLight: '#57534E',
    coreStops: ['#5A5041', '#25211B', '#0E0D0B'],
    auraRgba: 'rgba(140, 107, 67, 0.08)',
    ellipseRgb: '28, 25, 23',
    rotationSpeed: 0.34,
    waveAmp: 1.0,
  },
  probing: {
    id: 'probing',
    label: 'Adaptive Probe',
    caption: 'Quantify recovery time and explain the trade-off between read staleness and latency.',
    metricLabel: 'Depth',
    metricValue: '4.6 / 5',
    ringColor: 'rgba(28, 69, 62, 0.82)',
    accentColor: '#1C453E',
    secondaryColor: 'rgba(28, 69, 62, 0.28)',
    dotLight: '#4A6B64',
    coreStops: ['#3F6A60', '#1C453E', '#0F2420'],
    auraRgba: 'rgba(28, 69, 62, 0.09)',
    ellipseRgb: '28, 69, 62',
    rotationSpeed: 0.52,
    waveAmp: 1.32,
  },
  integrity: {
    id: 'integrity',
    label: 'Integrity',
    caption: 'Continuous cadence verification active across focus, IDE input, and response timing.',
    metricLabel: 'Authenticity',
    metricValue: '98 / 100',
    ringColor: 'rgba(20, 20, 19, 0.72)',
    accentColor: '#141413',
    secondaryColor: 'rgba(87, 83, 78, 0.24)',
    dotLight: '#78716C',
    coreStops: ['#57534E', '#292524', '#141413'],
    auraRgba: 'rgba(20, 20, 19, 0.06)',
    ellipseRgb: '20, 20, 19',
    rotationSpeed: 0.22,
    waveAmp: 0.55,
  },
};

const MODE_LIST: StageMode[] = ['voice', 'probing', 'integrity'];

interface SphereNode {
  lat: number;
  lon: number;
  label?: string;
}

const RUBRIC_NODES: SphereNode[] = [
  { lat: 0.38, lon: 0.2, label: 'REL' },
  { lat: -0.22, lon: 1.15, label: 'STR' },
  { lat: 0.52, lon: 2.35, label: 'SPC' },
  { lat: -0.45, lon: 3.1, label: 'IMP' },
  { lat: 0.14, lon: 4.2, label: 'TEC' },
  { lat: -0.18, lon: 5.05, label: 'COM' },
  { lat: 0.62, lon: 5.65, label: 'INT' },
];

export function HeroQuantumStage() {
  const [mode, setMode] = useState<StageMode>('voice');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0, tx: 0, ty: 0 });
  const modeRef = useRef<StageMode>(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    let width = 540;
    let height = 420;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    let resizeRaf = 0;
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

    // Fibonacci geodesic lattice points
    const latticeCount = 160;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const lattice: Array<{ x: number; y: number; z: number; phase: number }> = [];
    for (let i = 0; i < latticeCount; i++) {
      const y = 1 - (i / (latticeCount - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      lattice.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        phase: i * 0.27,
      });
    }

    const waveSamples = 96;
    let time = 0;
    let last = performance.now();
    let raf = 0;

    const project = (
      x: number,
      y: number,
      z: number,
      rotY: number,
      rotX: number,
      radius: number,
      cx: number,
      cy: number
    ) => {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const perspective = 3.2 / (3.2 - z2);
      return {
        px: cx + x1 * radius * perspective,
        py: cy + y2 * radius * perspective,
        depth: (z2 + 1) * 0.5,
      };
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) * 0.001);
      last = now;
      const cfg = MODES[modeRef.current];

      // Frame-rate independent smooth pointer parallax easing
      const ptrBlend = 1 - Math.exp(-4.5 * dt);
      pointerRef.current.x += (pointerRef.current.tx - pointerRef.current.x) * ptrBlend;
      pointerRef.current.y += (pointerRef.current.ty - pointerRef.current.y) * ptrBlend;

      if (!reducedMotion) {
        time += dt * cfg.rotationSpeed;
      }

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5 + pointerRef.current.x * 10;
      const cy = height * 0.5 + pointerRef.current.y * 8;
      const baseR = Math.min(width, height) * 0.31;
      const rotY = time * 1.15 + pointerRef.current.x * 0.6;
      const rotX = 0.26 + Math.sin(time * 0.55) * 0.08 + pointerRef.current.y * 0.42;

      // Subtle atmospheric aura directly on alabaster canvas
      const aura = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, baseR * 1.65);
      aura.addColorStop(0, cfg.auraRgba);
      aura.addColorStop(1, 'rgba(246, 245, 241, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // Outer calibrated compass ring & azimuth ticks (ink-on-ivory)
      const dialR = baseR * 1.46;
      ctx.strokeStyle = 'rgba(20, 20, 19, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, dialR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(20, 20, 19, 0.07)';
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.24, 0, Math.PI * 2);
      ctx.stroke();

      const tickCount = 72;
      for (let i = 0; i < tickCount; i++) {
        const angle = (Math.PI * 2 * i) / tickCount;
        const isMajor = i % 6 === 0;
        const inner = dialR - (isMajor ? 8 : 3.5);
        ctx.strokeStyle = isMajor ? 'rgba(20, 20, 19, 0.32)' : 'rgba(20, 20, 19, 0.12)';
        ctx.lineWidth = isMajor ? 1 : 0.75;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * dialR, cy + Math.sin(angle) * dialR);
        ctx.stroke();
      }

      // Rotating telemetry scan arcs
      ctx.strokeStyle = cfg.ringColor;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      const scanStart = time * 1.85;
      ctx.beginPath();
      ctx.arc(cx, cy, dialR, scanStart, scanStart + Math.PI * 0.28);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, dialR, scanStart + Math.PI, scanStart + Math.PI * 1.14);
      ctx.stroke();

      // Tilted 3D meridian ellipses
      const ellipses = [
        { tilt: 0.42, phase: 0, alpha: 0.22 },
        { tilt: -0.68, phase: 1.1, alpha: 0.14 },
        { tilt: 1.15, phase: 2.2, alpha: 0.1 },
      ];
      for (const el of ellipses) {
        ctx.beginPath();
        for (let i = 0; i <= 72; i++) {
          const theta = (Math.PI * 2 * i) / 72;
          const x = Math.cos(theta);
          const y = Math.sin(theta) * Math.sin(el.tilt);
          const z = Math.sin(theta) * Math.cos(el.tilt);
          const p = project(x, y, z, rotY * 0.8 + el.phase, rotX, baseR * 1.12, cx, cy);
          if (i === 0) ctx.moveTo(p.px, p.py);
          else ctx.lineTo(p.px, p.py);
        }
        ctx.strokeStyle = `rgba(${cfg.ellipseRgb}, ${el.alpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Layered undulating harmonic acoustic ribbons
      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath();
        for (let i = 0; i <= waveSamples; i++) {
          const theta = (Math.PI * 2 * i) / waveSamples;
          const mod =
            Math.sin(theta * (3 + layer * 2) + time * 4.2 + layer * 1.7) * 0.07 * cfg.waveAmp +
            Math.cos(theta * 5 - time * 2.9 + layer) * 0.036 * cfg.waveAmp;
          const r = 0.96 + mod + layer * 0.09;
          const x = Math.cos(theta) * r;
          const y = Math.sin(theta * 2 + time * 1.6) * 0.15 * cfg.waveAmp;
          const z = Math.sin(theta) * r;
          const p = project(x, y, z, rotY * (layer === 0 ? 1 : -0.7), rotX + layer * 0.25, baseR, cx, cy);
          if (i === 0) ctx.moveTo(p.px, p.py);
          else ctx.lineTo(p.px, p.py);
        }
        ctx.strokeStyle = layer === 0 ? cfg.ringColor : cfg.secondaryColor;
        ctx.lineWidth = layer === 0 ? 1.55 : 1;
        ctx.stroke();
      }

      // Machined obsidian / bronze sculptural core sphere
      const coreR = baseR * 0.43;
      const coreGrad = ctx.createRadialGradient(
        cx - coreR * 0.34,
        cy - coreR * 0.36,
        coreR * 0.06,
        cx,
        cy,
        coreR
      );
      coreGrad.addColorStop(0, cfg.coreStops[0]);
      coreGrad.addColorStop(0.5, cfg.coreStops[1]);
      coreGrad.addColorStop(1, cfg.coreStops[2]);

      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.fill();

      // Subtle rim highlight on core
      ctx.beginPath();
      ctx.arc(cx, cy, coreR - 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 3D Fibonacci acoustic lattice dots (depth-attenuated dark ink on linen)
      for (let i = 0; i < lattice.length; i++) {
        const pt = lattice[i];
        const pulse =
          1 +
          Math.sin(time * 3.8 + pt.phase) * 0.048 * cfg.waveAmp +
          (modeRef.current === 'integrity' ? 0 : Math.cos(time * 2.1 + i * 0.13) * 0.024);
        const p = project(pt.x * pulse, pt.y * pulse, pt.z * pulse, rotY, rotX, baseR, cx, cy);
        const alpha = 0.12 + p.depth * 0.65;
        const size = 0.75 + p.depth * 1.35;
        ctx.fillStyle = p.depth > 0.62 ? cfg.accentColor : cfg.dotLight;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.px, p.py, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 7 labeled rubric orbital nodes floating in front hemisphere
      ctx.font = '500 9.5px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textBaseline = 'middle';
      for (const node of RUBRIC_NODES) {
        const x = Math.cos(node.lat) * Math.cos(node.lon);
        const y = Math.sin(node.lat);
        const z = Math.cos(node.lat) * Math.sin(node.lon);
        const p = project(x * 1.19, y * 1.19, z * 1.19, rotY, rotX, baseR, cx, cy);

        if (p.depth > 0.45) {
          const inner = project(x * 0.98, y * 0.98, z * 0.98, rotY, rotX, baseR, cx, cy);
          ctx.strokeStyle = cfg.secondaryColor;
          ctx.globalAlpha = (p.depth - 0.35) * 0.9;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(inner.px, inner.py);
          ctx.lineTo(p.px, p.py);
          ctx.stroke();

          ctx.fillStyle = cfg.accentColor;
          ctx.globalAlpha = Math.min(1, p.depth + 0.15);
          ctx.beginPath();
          ctx.arc(p.px, p.py, 2.3, 0, Math.PI * 2);
          ctx.fill();

          if (node.label && p.depth > 0.6) {
            ctx.fillStyle = 'rgba(20, 20, 19, 0.8)';
            ctx.fillText(node.label, p.px + 6, p.py);
          }
        }
      }
      ctx.globalAlpha = 1;

      // Crisp horizontal horizon calibration ticks
      ctx.strokeStyle = 'rgba(20, 20, 19, 0.18)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cx - dialR - 18, cy);
      ctx.lineTo(cx - dialR - 6, cy);
      ctx.moveTo(cx + dialR + 6, cy);
      ctx.lineTo(cx + dialR + 18, cy);
      ctx.stroke();

      if (!reducedMotion) {
        raf = requestAnimationFrame(draw);
      }
    };

    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
    };
  }, []);

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    pointerRef.current.tx = Math.max(-1, Math.min(1, nx));
    pointerRef.current.ty = Math.max(-1, Math.min(1, ny));
  };

  const handlePointerLeave = () => {
    pointerRef.current.tx = 0;
    pointerRef.current.ty = 0;
  };

  const active = MODES[mode];

  return (
    <div
      ref={stageRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className="relative h-full min-h-[420px] lg:min-h-[460px] flex flex-col items-center justify-between select-none"
    >
      {/* Frameless Live 3D Acoustic Field floating directly on the hero canvas */}
      <div className="relative w-full flex-1 min-h-[320px] sm:min-h-[360px] flex items-center justify-center">
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          role="img"
          aria-label={`Interactive 3D acoustic intelligence visualizer showing ${active.label} mode`}
        />
      </div>

      {/* Unboxed quiet caption + underline mode switcher directly on canvas */}
      <div className="w-full max-w-md flex flex-col items-center text-center gap-3 pt-1">
        <div className="flex items-center justify-center gap-6">
          {MODE_LIST.map((m) => {
            const item = MODES[m];
            const isSelected = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`relative pb-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isSelected ? 'text-[#141413]' : 'text-[#78716C] hover:text-[#141413]'
                }`}
              >
                <span>{item.label}</span>
                {isSelected && (
                  <motion.span
                    layoutId="hero-stage-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#1C453E]"
                  />
                )}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
            className="space-y-1 min-h-[42px]"
          >
            <p className="text-xs text-[#57534E] leading-relaxed">{active.caption}</p>
            <p className="font-mono text-[11px] text-[#78716C] tabular-nums">
              {active.metricLabel} · <span className="text-[#141413] font-medium">{active.metricValue}</span>
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
