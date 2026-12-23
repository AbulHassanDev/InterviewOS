import React, { useEffect, useRef } from 'react';
import { motion, useInView, useMotionValue, useReducedMotion, useSpring, animate } from 'framer-motion';

export const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

export function PageTransition({
  children,
  viewKey,
}: {
  children: React.ReactNode;
  viewKey: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      key={viewKey}
      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
      transition={{ duration: reduced ? 0.01 : 0.24, ease: EASE_EDITORIAL }}
      className="transform-gpu"
    >
      {children}
    </motion.div>
  );
}

export function RevealOnScroll({
  children,
  delay = 0,
  y = 18,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? { opacity: 1 } : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some', margin: '-24px' }}
      transition={{ duration: reduced ? 0.01 : 0.56, delay: reduced ? 0 : delay, ease: EASE_EDITORIAL }}
      className={`transform-gpu ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function SpotlightCard({
  children,
  className = '',
  dark = false,
}: {
  children: React.ReactNode;
  className?: string;
  dark?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    const glow = glowRef.current;
    if (!el || !glow) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    glow.style.opacity = '1';
    glow.style.background = dark
      ? `radial-gradient(320px circle at ${x}px ${y}px, rgba(212, 180, 131, 0.1), transparent 70%)`
      : `radial-gradient(320px circle at ${x}px ${y}px, rgba(18, 19, 23, 0.045), transparent 70%)`;
  };

  const handleLeave = () => {
    if (glowRef.current) {
      glowRef.current.style.opacity = '0';
    }
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`relative overflow-hidden surface-interactive ${className}`}
    >
      <div
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300"
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

export function AnimatedNumber({
  value,
  suffix = '',
  className = '',
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const reduced = useReducedMotion();
  const mv = useMotionValue(0);
  const spring = useSpring(mv, { stiffness: 120, damping: 26, restDelta: 0.25 });

  useEffect(() => {
    if (!inView) return;
    if (reduced) {
      mv.jump(value);
      if (ref.current) {
        ref.current.textContent = `${Math.round(value)}${suffix}`;
      }
      return;
    }
    const ctrl = animate(mv, value, { duration: 0.85, ease: EASE_EDITORIAL });
    return () => ctrl.stop();
  }, [inView, value, mv, reduced, suffix]);

  useEffect(() => {
    const unsub = spring.on('change', (latest) => {
      if (ref.current) {
        ref.current.textContent = `${Math.round(latest)}${suffix}`;
      }
    });
    return unsub;
  }, [spring, suffix]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {reduced ? `${Math.round(value)}${suffix}` : `0${suffix}`}
    </span>
  );
}

export function AudioWaveform({
  active = true,
  bars = 12,
  colorClass = 'bg-[#1C453E]',
  heightClass = 'h-7',
}: {
  active?: boolean;
  bars?: number;
  colorClass?: string;
  heightClass?: string;
}) {
  const heights = [0.4, 0.75, 0.55, 1, 0.65, 0.9, 0.45, 0.85, 0.6, 0.95, 0.5, 0.7];
  return (
    <div className={`inline-flex items-center gap-[3px] ${heightClass}`} aria-hidden="true">
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          className={`w-[3px] h-full rounded-full ${colorClass} ${
            active ? 'waveform-bar' : 'opacity-30'
          }`}
          style={{
            animationDelay: `${(i * 0.09).toFixed(2)}s`,
            transform: active ? undefined : `scaleY(${heights[i % heights.length] * 0.35})`,
          }}
        />
      ))}
    </div>
  );
}
