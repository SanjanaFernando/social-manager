"use client";

import { useEffect, useRef, useState } from "react";

type Bucket = { day: number; count: number };

const H = 264;
const M = { top: 12, right: 8, bottom: 26, left: 32 };

function niceMax(max: number) {
  if (max <= 4) return 4;
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((s) => s * mag).find((s) => s >= raw)!;
  return step * 4;
}

function columnPath(x: number, y: number, w: number, h: number) {
  // 4px rounded data-end, square at the baseline.
  const r = Math.min(4, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

const fmtDay = (t: number, long = false) =>
  new Date(t).toLocaleDateString(undefined, long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });

export function ActivityChart({ buckets, label, dim }: { buckets: Bucket[]; label: string; dim?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = buckets.length;
  const max = Math.max(0, ...buckets.map((b) => b.count));
  const yMax = niceMax(max);
  const ticks = [0, 1, 2, 3, 4].map((i) => (yMax / 4) * i);
  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = H - M.top - M.bottom;
  const slot = n ? innerW / n : 0;
  const barW = Math.max(2, Math.min(24, slot - 2, slot * 0.7));
  const y = (v: number) => M.top + innerH - (v / yMax) * innerH;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 72))));

  const a = active !== null ? buckets[active] : null;
  const tipX = active !== null ? M.left + slot * active + slot / 2 : 0;

  return (
    <div
      ref={wrap}
      className={`relative outline-none transition-opacity duration-200 ${dim ? "opacity-50" : ""}`}
      tabIndex={0}
      role="group"
      aria-label={`${label}. Use the left and right arrow keys to read each day.`}
      onFocus={() => setActive((v) => v ?? n - 1)}
      onBlur={() => setActive(null)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") setActive((v) => Math.max(0, (v ?? n) - 1));
        else if (e.key === "ArrowRight") setActive((v) => Math.min(n - 1, (v ?? -1) + 1));
        else if (e.key === "Home") setActive(0);
        else if (e.key === "End") setActive(n - 1);
        else return;
        e.preventDefault();
      }}
      onPointerLeave={() => setActive(null)}
    >
      {width > 0 && (
        <svg width={width} height={H} className="block" aria-hidden>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--border-strong)" : "var(--border)"} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-text-3 text-[11px] tabular-nums">
                {t.toLocaleString()}
              </text>
            </g>
          ))}
          {buckets.map((b, i) => {
            const x = M.left + slot * i + (slot - barW) / 2;
            const h = innerH - (y(b.count) - M.top);
            return (
              <g key={b.day}>
                {b.count > 0 && <path d={columnPath(x, y(b.count), barW, h)} fill={active === i ? "#f39a45" : "var(--primary)"} />}
                {/* Hit target: the whole slot, not just the painted bar. */}
                <rect x={M.left + slot * i} y={M.top} width={slot} height={innerH} fill="transparent" onPointerEnter={() => setActive(i)} />
                {(i % labelEvery === 0 || i === n - 1) && (n - 1 - i >= labelEvery / 2 || i === n - 1) && (
                  <text
                    x={i === n - 1 ? width - M.right : i === 0 ? M.left : M.left + slot * i + slot / 2}
                    y={H - 8}
                    textAnchor={i === n - 1 ? "end" : i === 0 ? "start" : "middle"}
                    className="fill-text-3 text-[11px]"
                  >
                    {fmtDay(b.day)}
                  </text>
                )}
              </g>
            );
          })}
          {active !== null && (
            <line x1={tipX} x2={tipX} y1={M.top} y2={M.top + innerH} stroke="var(--border-strong)" strokeWidth={1} strokeDasharray="0" opacity={0.6} pointerEvents="none" />
          )}
        </svg>
      )}

      {a && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-28 -translate-x-1/2 rounded-md border border-border bg-surface px-3 py-2 shadow-md"
          style={{ left: Math.min(Math.max(tipX, 64), width - 64) }}
        >
          <p className="text-sm font-semibold tabular-nums">
            {a.count} post{a.count === 1 ? "" : "s"}
          </p>
          <p className="text-xs text-text-3">{fmtDay(a.day, true)}</p>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {a ? `${fmtDay(a.day, true)}: ${a.count} posts` : ""}
      </p>

      {max === 0 && width > 0 && (
        <div className="absolute inset-0 grid place-items-center pb-6">
          <p className="rounded-md bg-surface px-3 py-1.5 text-[13px] text-text-3">No posts in this period</p>
        </div>
      )}
    </div>
  );
}

export function ActivityTable({ buckets }: { buckets: Bucket[] }) {
  const rows = buckets.slice().reverse();
  return (
    <div className="max-h-[264px] overflow-y-auto rounded-md border border-border">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col" className="text-right">
              Posts
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.day}>
              <td>{fmtDay(b.day, true)}</td>
              <td className="text-right tabular-nums">{b.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
