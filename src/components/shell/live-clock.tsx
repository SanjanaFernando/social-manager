"use client";

import { useSyncExternalStore } from "react";
import { Clock } from "lucide-react";

/* One shared 1s ticker for every clock on the page, aligned to the second boundary. */
let now = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function tick() {
  now = Date.now();
  listeners.forEach((l) => l());
  timer = setTimeout(tick, 1000 - (now % 1000));
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (listeners.size === 1) tick();
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) clearTimeout(timer);
  };
}

/** Current time in ms, or 0 during SSR/hydration (so server and client markup match). */
function useNow() {
  return useSyncExternalStore(subscribe, () => now, () => 0);
}

const pad = (n: number) => String(n).padStart(2, "0");

function parts(t: number) {
  const d = new Date(t);
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const abs = Math.abs(off);
  return {
    d,
    hm: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    s: pad(d.getSeconds()),
    date: d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    offset: `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`,
  };
}

/** Sidebar clock: full card when expanded, compact HH:MM when the sidebar is collapsed. */
export function SidebarClock() {
  const t = useNow();
  const p = t ? parts(t) : null;
  const label = p ? `Local time ${p.hm}:${p.s}, ${p.date}, ${p.zone} (${p.offset})` : "Local time";

  return (
    <div className="shrink-0 px-3 pb-3 lg:collapsed:px-2">
      {/* Expanded */}
      <div
        role="timer"
        aria-live="off"
        aria-label={label}
        className="rounded-lg border border-border bg-subtle px-3 py-2.5 lg:collapsed:hidden"
      >
        <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-text-3 uppercase">
          <Clock className="h-3.5 w-3.5" aria-hidden />
          Your local time
        </p>
        <p className="mt-1 font-mono text-2xl leading-none font-semibold tracking-tight text-text tabular-nums">
          {p ? p.hm : "--:--"}
          <span className="text-base text-text-3">:{p ? p.s : "--"}</span>
        </p>
        <p className="mt-1.5 truncate text-xs text-text-2">{p?.date ?? " "}</p>
        <p className="truncate text-[11px] text-text-3" title={p ? `${p.zone} (${p.offset})` : undefined}>
          {p ? `${p.zone} · ${p.offset}` : " "}
        </p>
      </div>

      {/* Collapsed */}
      <div
        aria-label={label}
        className="group relative hidden flex-col items-center rounded-md py-1.5 lg:collapsed:flex"
        tabIndex={0}
      >
        <Clock className="h-4 w-4 text-text-3" aria-hidden />
        <span className="mt-1 font-mono text-[11px] font-semibold text-text tabular-nums">{p ? p.hm : "--:--"}</span>
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-y-1/2 rounded-md bg-text px-2 py-1 text-xs font-medium whitespace-nowrap text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {p ? `${p.hm}:${p.s} · ${p.zone} (${p.offset})` : "Local time"}
        </span>
      </div>
    </div>
  );
}

/** Compact clock for the top bar on small screens, where the sidebar is a hidden drawer. */
export function TopbarClock({ className = "" }: { className?: string }) {
  const t = useNow();
  const p = t ? parts(t) : null;
  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={p ? `Local time ${p.hm}:${p.s}, ${p.zone} (${p.offset})` : "Local time"}
      title={p ? `${p.date} · ${p.zone} (${p.offset})` : undefined}
      className={`flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border bg-subtle px-2 text-text ${className}`}
    >
      <Clock className="h-3.5 w-3.5 text-text-3" aria-hidden />
      <span className="font-mono text-[13px] font-semibold tabular-nums">
        {p ? p.hm : "--:--"}
        <span className="hidden text-text-3 min-[400px]:inline">:{p ? p.s : "--"}</span>
      </span>
      <span className="hidden text-[11px] text-text-3 sm:inline">{p?.offset}</span>
    </div>
  );
}
