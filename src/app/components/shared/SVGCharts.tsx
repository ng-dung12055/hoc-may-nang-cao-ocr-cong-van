import { useState, useEffect, useRef } from "react";

type DataRow = Record<string, number | string>;
type Series = { key: string; label: string; color: string };

const PAD = { top: 10, right: 12, bottom: 24, left: 40 };

function yTicks(maxVal: number, count = 4) {
  return Array.from({ length: count + 1 }, (_, i) => Math.round((maxVal * i) / count));
}

interface TooltipState {
  x: number; y: number;
  label: string;
  values: { name: string; value: number | string; color: string }[];
}

function ChartTooltip({ tip, svgW }: { tip: TooltipState; svgW: number }) {
  const w = 148;
  const lineH = 18;
  const h = 30 + tip.values.length * lineH;
  const tx = tip.x + w + 16 > svgW ? tip.x - w - 8 : tip.x + 8;
  const ty = Math.max(4, tip.y - h / 2);
  return (
    <g style={{ pointerEvents: "none" }}>
      <rect x={tx} y={ty} width={w} height={h} rx={7} fill="var(--chart-tooltip-bg)"
        stroke="var(--chart-tooltip-border)" strokeWidth={1}
        style={{ filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.10))" }} />
      <text x={tx + 10} y={ty + 14} fontSize={10} fill="var(--chart-label)" fontWeight={600}>{tip.label}</text>
      {tip.values.map((v, i) => (
        <g key={`tv-${i}`}>
          <rect x={tx + 10} y={ty + 22 + i * lineH} width={8} height={8} rx={2} fill={v.color} />
          <text x={tx + 22} y={ty + 30 + i * lineH} fontSize={10} fill="var(--chart-tooltip-text)">
            {v.name}: <tspan fontWeight={600}>{v.value}</tspan>
          </text>
        </g>
      ))}
    </g>
  );
}

// ── useInView hook ─────────────────────────────────────────────────────────────
function useInView() {
  const ref = useRef<SVGSVGElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); obs.disconnect(); } }, { threshold: 0.1 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return { ref, inView };
}

// ── Animated bar height helper ─────────────────────────────────────────────────
function useAnimatedValue(target: number, inView: boolean, delay = 0) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const t = setTimeout(() => {
      const start = performance.now();
      const dur = 700;
      const step = (now: number) => {
        const p = Math.min(Math.max((now - start) / dur, 0), 1);
        const ease = 1 - Math.pow(1 - p, 3);
        setVal(target * ease);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, delay);
    return () => clearTimeout(t);
  }, [inView, target, delay]);
  return val;
}

// ── Grouped Bar Chart ──────────────────────────────────────────────────────────
function AnimatedBar({ x, baseY, w, h, fill, delay, inView, opacity }: {
  x: number; baseY: number; w: number; h: number; fill: string; delay: number; inView: boolean; opacity: number;
}) {
  const animH = useAnimatedValue(h, inView, delay);
  // baseY is the bottom of the chart (chartH); bars grow upward from there
  return <rect x={x} y={baseY - animH} width={w} height={Math.max(animH, 0)} fill={fill} rx={2} opacity={opacity} />;
}

export function GroupedBarChart({ data, series, height = 260, xKey = "m" }: {
  data: DataRow[]; series: Series[]; height?: number; xKey?: string;
}) {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const { ref, inView } = useInView();
  const W = 680; const H = height;
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const allVals = data.flatMap(d => series.map(s => d[s.key] as number));
  const maxVal = Math.max(...allVals, 1);
  const ticks = yTicks(maxVal);
  const groupW = chartW / data.length;
  const barW = Math.min(22, (groupW * 0.78) / series.length);
  const groupGap = (groupW - barW * series.length) / 2;

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} style={{ display: "block" }}
      onMouseLeave={() => setTip(null)}>
      <g transform={`translate(${PAD.left},${PAD.top})`}>
        {ticks.map((t, ti) => {
          const y = chartH - (t / maxVal) * chartH;
          return (
            <g key={`yt-${ti}`}>
              <line x1={0} y1={y} x2={chartW} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
              <text x={-4} y={y + 4} textAnchor="end" fontSize={10} fill="var(--chart-label)">{t}</text>
            </g>
          );
        })}
        {data.map((d, di) => {
          const groupX = di * groupW;
          const cx = PAD.left + groupX + groupW / 2;
          const cy = PAD.top + chartH / 2;
          return (
            <g key={`g-${di}`}
              onMouseEnter={() => setTip({
                x: cx, y: cy, label: d[xKey] as string,
                values: series.map(s => ({ name: s.label, value: d[s.key] as number, color: s.color })),
              })}
              style={{ cursor: "crosshair" }}>
              <rect x={groupX} y={0} width={groupW} height={chartH} fill="transparent" />
              {series.map((s, si) => {
                const val = d[s.key] as number;
                const bh = Math.max((val / maxVal) * chartH, 1);
                const bx = groupX + groupGap + si * barW;
                const isHovered = tip?.label === (d[xKey] as string);
                return (
                  <AnimatedBar key={`b-${di}-${si}`}
                    x={bx} baseY={chartH} w={Math.max(barW - 2, 2)} h={bh}
                    fill={s.color} delay={di * 60 + si * 30} inView={inView}
                    opacity={tip && !isHovered ? 0.4 : 1} />
                );
              })}
              <text x={groupX + groupW / 2} y={chartH + 15} textAnchor="middle" fontSize={10} fill="var(--chart-label)">
                {d[xKey] as string}
              </text>
            </g>
          );
        })}
      </g>
      {tip && <ChartTooltip tip={{ ...tip, x: tip.x, y: tip.y }} svgW={W} />}
    </svg>
  );
}

// ── Horizontal Grouped Bar Chart ───────────────────────────────────────────────
function AnimatedHBar({ y, h, w, fill, delay, inView, opacity }: {
  y: number; h: number; w: number; fill: string; delay: number; inView: boolean; opacity: number;
}) {
  const animW = useAnimatedValue(w, inView, delay);
  return <rect x={0} y={y} width={animW} height={h} fill={fill} rx={2} opacity={opacity} />;
}

export function HorizontalGroupedBarChart({ data, series, height = 210, yKey = "dept" }: {
  data: DataRow[]; series: Series[]; height?: number; yKey?: string;
}) {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const { ref, inView } = useInView();
  const W = 560; const H = height;
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const allVals = data.flatMap(d => series.map(s => d[s.key] as number));
  const maxVal = Math.max(...allVals, 1);
  const barH = Math.min(18, (chartH / data.length / series.length) - 3);
  const rowH = chartH / data.length;

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} style={{ display: "block" }}
      onMouseLeave={() => setTip(null)}>
      <g transform={`translate(${PAD.left},${PAD.top})`}>
        {[0, 25, 50, 75, 100].map((t, ti) => {
          const x = (t / 100) * chartW;
          return (
            <g key={`xt-${ti}`}>
              <line x1={x} y1={0} x2={x} y2={chartH} stroke="var(--chart-grid)" strokeWidth={1} />
              <text x={x} y={chartH + 14} textAnchor="middle" fontSize={9} fill="var(--chart-label)">{t}%</text>
            </g>
          );
        })}
        {data.map((d, di) => {
          const rowY = di * rowH;
          const barsH = series.length * (barH + 2);
          const offsetY = (rowH - barsH) / 2;
          const cx = PAD.left + chartW / 2;
          const cy = PAD.top + rowY + rowH / 2;
          return (
            <g key={`row-${di}`}
              onMouseEnter={() => setTip({
                x: cx, y: cy, label: d[yKey] as string,
                values: series.map(s => ({ name: s.label, value: `${d[s.key]}%`, color: s.color })),
              })}
              style={{ cursor: "crosshair" }}>
              <rect x={0} y={rowY} width={chartW} height={rowH} fill="transparent" />
              <text x={-4} y={rowY + rowH / 2 + 4} textAnchor="end" fontSize={9} fill="var(--chart-label)">
                {d[yKey] as string}
              </text>
              {series.map((s, si) => {
                const val = d[s.key] as number;
                const bw = (val / maxVal) * chartW;
                const isHovered = tip?.label === (d[yKey] as string);
                return (
                  <AnimatedHBar key={`b-${di}-${si}`}
                    y={rowY + offsetY + si * (barH + 2)} h={barH} w={Math.max(bw, 2)}
                    fill={s.color} delay={di * 80 + si * 40} inView={inView}
                    opacity={tip && !isHovered ? 0.4 : 1} />
                );
              })}
            </g>
          );
        })}
      </g>
      {tip && <ChartTooltip tip={tip} svgW={W} />}
    </svg>
  );
}

// ── Area Chart ─────────────────────────────────────────────────────────────────
export function AreaChart({ data, series, height = 210, xKey = "m" }: {
  data: DataRow[]; series: Series[]; height?: number; xKey?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const { ref, inView } = useInView();

  useEffect(() => {
    if (!inView) return;
    const start = performance.now();
    const dur = 900;
    const step = (now: number) => {
      const p = Math.min(Math.max((now - start) / dur, 0), 1);
      setProgress(1 - Math.pow(1 - p, 3));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [inView]);

  const W = 560; const H = height;
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const allVals = data.flatMap(d => series.map(s => d[s.key] as number));
  const maxVal = Math.max(...allVals, 1);
  const ticks = yTicks(maxVal);

  const px = (i: number) => PAD.left + (i / Math.max(data.length - 1, 1)) * chartW;
  const py = (v: number) => PAD.top + chartH - (v / maxVal) * chartH * progress;

  const tip: TooltipState | null = hoverIdx !== null ? {
    x: px(hoverIdx), y: PAD.top + chartH / 2,
    label: data[hoverIdx][xKey] as string,
    values: series.map(s => ({ name: s.label, value: data[hoverIdx][s.key] as number, color: s.color })),
  } : null;

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} style={{ display: "block" }}
      onMouseLeave={() => setHoverIdx(null)}>
      <defs>
        {series.map(s => (
          <linearGradient key={`grad-${s.key}`} id={`areagrad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={s.color} stopOpacity={0.18} />
            <stop offset="95%" stopColor={s.color} stopOpacity={0} />
          </linearGradient>
        ))}
      </defs>
      <g>
        {ticks.map((t, ti) => {
          const y = PAD.top + chartH - (t / maxVal) * chartH;
          return (
            <g key={`yt-${ti}`}>
              <line x1={PAD.left} y1={y} x2={PAD.left + chartW} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
              <text x={PAD.left - 4} y={y + 4} textAnchor="end" fontSize={10} fill="var(--chart-label)">{t}</text>
            </g>
          );
        })}
        {series.map(s => {
          const pts = data.map((d, i) => ({ x: px(i), y: py(d[s.key] as number) }));
          const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
          const area = `${line} L${pts[pts.length - 1].x},${PAD.top + chartH} L${pts[0].x},${PAD.top + chartH} Z`;
          return (
            <g key={`s-${s.key}`}>
              <path d={area} fill={`url(#areagrad-${s.key})`} />
              <path d={line} fill="none" stroke={s.color} strokeWidth={2} />
            </g>
          );
        })}
        {data.map((_, i) => (
          <rect key={`hz-${i}`}
            x={px(i) - (chartW / Math.max(data.length - 1, 1)) / 2} y={PAD.top}
            width={chartW / Math.max(data.length - 1, 1)} height={chartH}
            fill="transparent" style={{ cursor: "crosshair" }}
            onMouseEnter={() => setHoverIdx(i)} />
        ))}
        {hoverIdx !== null && (
          <line x1={px(hoverIdx)} y1={PAD.top} x2={px(hoverIdx)} y2={PAD.top + chartH}
            stroke="var(--chart-grid)" strokeWidth={1} strokeDasharray="3 3" />
        )}
        {series.map(s => data.map((d, i) => (
          <circle key={`dot-${s.key}-${i}`} cx={px(i)} cy={py(d[s.key] as number)}
            r={hoverIdx === i ? 5 : 3} fill={s.color} stroke="var(--chart-dot-stroke)" strokeWidth={1.5}
            style={{ transition: "r 0.15s" }} />
        )))}
        {data.map((d, i) => (
          <text key={`lbl-${i}`} x={px(i)} y={PAD.top + chartH + 15} textAnchor="middle" fontSize={10} fill="var(--chart-label)">
            {d[xKey] as string}
          </text>
        ))}
      </g>
      {tip && <ChartTooltip tip={tip} svgW={W} />}
    </svg>
  );
}

// ── Line Chart ─────────────────────────────────────────────────────────────────
export function LineChart({ data, series, height = 200, xKey = "m", yMin, yMax, yUnit = "" }: {
  data: DataRow[]; series: Series[]; height?: number; xKey?: string; yMin?: number; yMax?: number; yUnit?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [clipW, setClipW] = useState(0);
  const { ref, inView } = useInView();
  const clipId = useRef(`lc-clip-${Math.random().toString(36).slice(2)}`).current;

  useEffect(() => {
    if (!inView) return;
    const start = performance.now();
    const dur = 900;
    const W = 480;
    const chartW = W - PAD.left - PAD.right;
    const step = (now: number) => {
      const p = Math.min(Math.max((now - start) / dur, 0), 1);
      const ease = 1 - Math.pow(1 - p, 3);
      setClipW(ease * (chartW + 4));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [inView]);

  const W = 560; const H = height;
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const allVals = data.flatMap(d => series.map(s => d[s.key] as number));
  const dataMin = yMin ?? Math.min(...allVals);
  const dataMax = yMax ?? Math.max(...allVals, dataMin + 1);
  const range = dataMax - dataMin || 1;
  const ticks = Array.from({ length: 5 }, (_, i) => Math.round(dataMin + (range * i) / 4));

  const px = (i: number) => PAD.left + (i / Math.max(data.length - 1, 1)) * chartW;
  const py = (v: number) => PAD.top + chartH - ((v - dataMin) / range) * chartH;

  const tip: TooltipState | null = hoverIdx !== null ? {
    x: px(hoverIdx), y: PAD.top + chartH / 2,
    label: data[hoverIdx][xKey] as string,
    values: series.map(s => ({ name: s.label, value: `${data[hoverIdx][s.key]}${yUnit}`, color: s.color })),
  } : null;

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} style={{ display: "block" }}
      onMouseLeave={() => setHoverIdx(null)}>
      <defs>
        <clipPath id={clipId}>
          <rect x={PAD.left} y={0} width={clipW} height={H} />
        </clipPath>
      </defs>
      <g>
        {ticks.map((t, ti) => {
          const y = py(t);
          return (
            <g key={`yt-${ti}`}>
              <line x1={PAD.left} y1={y} x2={PAD.left + chartW} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
              <text x={PAD.left - 4} y={y + 4} textAnchor="end" fontSize={10} fill="var(--chart-label)">{t}{yUnit}</text>
            </g>
          );
        })}
        <g clipPath={`url(#${clipId})`}>
          {series.map(s => {
            const path = data.map((d, i) => `${i === 0 ? "M" : "L"}${px(i)},${py(d[s.key] as number)}`).join(" ");
            return (
              <g key={`s-${s.key}`}>
                <path d={path} fill="none" stroke={s.color} strokeWidth={2} />
                {data.map((d, i) => (
                  <circle key={`dot-${i}`} cx={px(i)} cy={py(d[s.key] as number)}
                    r={hoverIdx === i ? 5 : 3} fill={s.color} stroke="var(--chart-dot-stroke)" strokeWidth={1.5} />
                ))}
              </g>
            );
          })}
        </g>
        {data.map((_, i) => (
          <rect key={`hz-${i}`}
            x={px(i) - (i === 0 ? 0 : chartW / (data.length - 1) / 2)}
            y={PAD.top} width={chartW / (data.length - 1)} height={chartH}
            fill="transparent" style={{ cursor: "crosshair" }}
            onMouseEnter={() => setHoverIdx(i)} />
        ))}
        {hoverIdx !== null && (
          <line x1={px(hoverIdx)} y1={PAD.top} x2={px(hoverIdx)} y2={PAD.top + chartH}
            stroke="var(--chart-grid)" strokeWidth={1} strokeDasharray="3 3" />
        )}
        {data.map((d, i) => (
          <text key={`lbl-${i}`} x={px(i)} y={PAD.top + chartH + 15} textAnchor="middle" fontSize={10} fill="var(--chart-label)">
            {d[xKey] as string}
          </text>
        ))}
      </g>
      {tip && <ChartTooltip tip={tip} svgW={W} />}
    </svg>
  );
}
