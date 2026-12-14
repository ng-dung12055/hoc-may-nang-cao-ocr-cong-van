import { useEffect, useRef, useState } from "react";
import { motion, useSpring, useInView as useMotionInView } from "motion/react";

// ── CountUp number ─────────────────────────────────────────────────────────────
export function CountUp({ to, duration = 1200, delay = 0, prefix = "", suffix = "", className = "" }: {
  to: number; duration?: number; delay?: number; prefix?: string; suffix?: string; className?: string;
}) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useMotionInView(ref, { once: true, margin: "-40px" });

  useEffect(() => {
    if (!inView) return;
    const t = setTimeout(() => {
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min((now - start) / duration, 1);
        const ease = 1 - Math.pow(1 - p, 3);
        setVal(Math.round(to * ease));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, delay);
    return () => clearTimeout(t);
  }, [inView, to, duration, delay]);

  const display = to >= 1000 ? val.toLocaleString("vi-VN") : String(val);
  return <span ref={ref} className={className}>{prefix}{display}{suffix}</span>;
}

// ── Staggered list container ───────────────────────────────────────────────────
export function StaggerList({ children, className = "", stagger = 0.07 }: {
  children: React.ReactNode; className?: string; stagger?: number;
}) {
  return (
    <motion.div className={className}
      initial="hidden" whileInView="show" viewport={{ once: true, margin: "-30px" }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: stagger } } }}>
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className}
      variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } } }}>
      {children}
    </motion.div>
  );
}

// ── Fade + slide in ────────────────────────────────────────────────────────────
export function FadeIn({ children, delay = 0, className = "", direction = "up" }: {
  children: React.ReactNode; delay?: number; className?: string; direction?: "up" | "down" | "left" | "right";
}) {
  const dirs = { up: { y: 18 }, down: { y: -18 }, left: { x: 18 }, right: { x: -18 } };
  return (
    <motion.div className={className}
      initial={{ opacity: 0, ...dirs[direction] }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, margin: "-20px" }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}

// ── Scale pop on hover card ────────────────────────────────────────────────────
export function HoverCard({ children, className = "", onClick }: {
  children: React.ReactNode; className?: string; onClick?: () => void;
}) {
  return (
    <motion.div className={className} onClick={onClick}
      whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.10)" }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}>
      {children}
    </motion.div>
  );
}

// ── Animated progress bar ──────────────────────────────────────────────────────
export function AnimatedProgress({ value, color = "#3b82f6", className = "" }: {
  value: number; color?: string; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useMotionInView(ref, { once: true });
  return (
    <div ref={ref} className={`h-1.5 bg-gray-100 rounded-full overflow-hidden ${className}`}>
      <motion.div className="h-full rounded-full"
        style={{ backgroundColor: color }}
        initial={{ width: 0 }}
        animate={inView ? { width: `${value}%` } : { width: 0 }}
        transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  );
}

// ── Pulse badge ────────────────────────────────────────────────────────────────
export function PulseDot({ color = "bg-red-500" }: { color?: string }) {
  return (
    <span className="relative flex h-2 w-2">
      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${color} opacity-60`} />
      <span className={`relative inline-flex rounded-full h-2 w-2 ${color}`} />
    </span>
  );
}

// ── Number ticker (for status counts) ─────────────────────────────────────────
export function Ticker({ value, className = "" }: { value: number; className?: string }) {
  const spring = useSpring(0, { stiffness: 80, damping: 20 });
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useMotionInView(ref, { once: true });

  useEffect(() => {
    if (inView) spring.set(value);
  }, [inView, value, spring]);

  useEffect(() => spring.on("change", v => setDisplay(Math.round(v))), [spring]);

  return <span ref={ref} className={className}>{display}</span>;
}

// ── Skeleton shimmer ───────────────────────────────────────────────────────────
export function Shimmer({ className = "" }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-gray-100 rounded ${className}`}>
      <motion.div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/60 to-transparent"
        animate={{ translateX: ["−100%", "100%"] }}
        transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }} />
    </div>
  );
}
