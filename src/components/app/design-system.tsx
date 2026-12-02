"use client";

import * as React from "react";
import { motion, useInView, type Variants } from "framer-motion";
import { cn } from "@/lib/utils";

/* Minimal motion system: short ease-out entrances, ease-in-out moves,
   exits 20% shorter than entrances. No bounce, no overshoot. */
export const EASE_AUTO = [0.16, 1, 0.3, 1] as const;
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
export const EASE_MOVE = [0.45, 0.05, 0.35, 0.95] as const;

export const DUR = {
  viewIn: 0.24, viewOut: 0.18, // full view switches
  cardIn: 0.28, cardOut: 0.22, // cards & big surfaces
  uiIn: 0.16, uiOut: 0.12, // small UI bits
} as const;

/** Stagger list rows by 30ms. */
export const ROW_STAGGER = 0.03;

/** Container/row variants for staggered animated lists. */
export const listContainerVariants: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: ROW_STAGGER } },
};
export const listRowVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: DUR.uiIn, ease: EASE_OUT } },
  exit: { opacity: 0, y: -4, transition: { duration: DUR.uiOut, ease: EASE_OUT } },
};

/* ------------------------------------------------------------------ */
/* Scribble: hand-drawn oval that draws itself around the headline     */
/* highlight word (reference: "About Automara")                        */
/* ------------------------------------------------------------------ */
export function Scribble({
  children,
  className,
  delay = 0.25,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });

  return (
    <span ref={ref} className={cn("scribble", className)}>
      {children}
      <svg viewBox="0 0 220 92" aria-hidden="true" preserveAspectRatio="none">
        <motion.path
          d="M 24 52 C 20 28 64 13 114 12 C 166 11 208 25 208 47 C 208 70 162 85 110 84 C 58 83 27 74 24 52"
          strokeLinecap="round"
          fill="none"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={inView ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 }}
          transition={{ duration: 0.7, delay, ease: EASE_AUTO }}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* SignatureButton: flat minimal button (accent / lime / ghost)        */
/* ------------------------------------------------------------------ */
export function SignatureButton({
  children,
  icon,
  onClick,
  variant = "accent",
  className,
  disabled,
  type = "button",
  ariaLabel,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
  onClick?: () => void;
  variant?: "accent" | "lime" | "ghost";
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit";
  ariaLabel?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cn(
        "btn-x",
        variant === "accent" && "btn-x--accent",
        variant === "lime" && "btn-x--lime",
        variant === "ghost" && "btn-x--ghost",
        className
      )}
    >
      <span>{children}</span>
      <span className="btn-x__icon" aria-hidden="true">
        {icon}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Reveal: quiet scroll-triggered fade-up with stagger support         */
/* ------------------------------------------------------------------ */
const revealVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: DUR.cardIn, delay: i * ROW_STAGGER, ease: EASE_OUT },
  }),
};

export function Reveal({
  children,
  index = 0,
  className,
}: {
  children: React.ReactNode;
  index?: number;
  className?: string;
}) {
  return (
    <motion.div
      variants={revealVariants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-8% 0px" }}
      custom={index}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* CountUp: tabular number that eases toward its value with a cubic    */
/* ease-out (no bounce, snappy) - used for the inbox stat row.         */
/* ------------------------------------------------------------------ */
export function CountUp({
  value,
  duration = 0.5,
  className,
}: {
  value: number;
  duration?: number;
  className?: string;
}) {
  const [display, setDisplay] = React.useState(0);
  const fromRef = React.useRef(0);
  const rafRef = React.useRef(0);

  React.useEffect(() => {
    const from = fromRef.current;
    const to = value;
    fromRef.current = value;
    if (from === to) {
      setDisplay(to);
      return;
    }
    const start = performance.now();
    const ms = Math.max(1, duration * 1000);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value, duration]);

  return (
    <span className={className}>
      {display.toLocaleString()}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* IconSwap: quick crossfade between two states (send <-> loading)     */
/* ------------------------------------------------------------------ */
export function IconSwap({
  active,
  a,
  b,
  className,
}: {
  /** true shows `b`, false shows `a` */
  active: boolean;
  a: React.ReactNode;
  b: React.ReactNode;
  className?: string;
}) {
  const shown = { opacity: 1, scale: 1 };
  const hidden = { opacity: 0, scale: 0.85 };
  return (
    <span className={cn("inline-grid", className)} style={{ gridTemplateAreas: '"swap"' }}>
      <motion.span
        style={{ gridArea: "swap" }}
        className="pointer-events-none inline-flex"
        initial={false}
        animate={active ? hidden : shown}
        transition={{ duration: 0.14, ease: EASE_OUT }}
      >
        {a}
      </motion.span>
      <motion.span
        style={{ gridArea: "swap" }}
        className="pointer-events-none inline-flex"
        initial={false}
        animate={active ? shown : hidden}
        transition={{ duration: 0.14, ease: EASE_OUT }}
      >
        {b}
      </motion.span>
    </span>
  );
}
