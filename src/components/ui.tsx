import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Clock, Info, Loader2, MinusCircle, XCircle } from "lucide-react";
import { platformInfo, type PlatformId } from "@/lib/platforms";
import type { PostState } from "@/lib/post-state";

/* ---------- Page header ---------- */

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-text">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-text-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- Card ---------- */

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function CardHeader({ title, description, actions, id }: { title: string; description?: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border px-5 py-4">
      <div className="min-w-0">
        <h2 id={id} className="text-[15px] font-semibold text-text">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-[13px] text-text-3">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- Badges ---------- */

type Tone = "success" | "warning" | "danger" | "info" | "primary" | "neutral";

const TONE: Record<Tone, string> = {
  success: "bg-success-bg text-success ring-success/15",
  warning: "bg-warning-bg text-warning ring-bronze/30",
  danger: "bg-danger-bg text-danger ring-rose/40",
  info: "bg-info-bg text-info ring-border-strong/60",
  primary: "bg-primary-tint text-primary-ink ring-primary/25",
  neutral: "bg-subtle text-text-2 ring-border",
};

export function Badge({ tone = "neutral", icon, children }: { tone?: Tone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${TONE[tone]} [&_svg]:h-3.5 [&_svg]:w-3.5`}>
      {icon}
      {children}
    </span>
  );
}

const STATE_BADGE: Record<PostState, { tone: Tone; label: string; icon: ReactNode }> = {
  published: { tone: "success", label: "Published", icon: <CheckCircle2 aria-hidden /> },
  partial: { tone: "warning", label: "Partially failed", icon: <AlertTriangle aria-hidden /> },
  failed: { tone: "danger", label: "Failed", icon: <XCircle aria-hidden /> },
  publishing: { tone: "primary", label: "Publishing", icon: <Loader2 className="animate-spin" aria-hidden /> },
  scheduled: { tone: "info", label: "Scheduled", icon: <Clock aria-hidden /> },
  skipped: { tone: "neutral", label: "Skipped", icon: <MinusCircle aria-hidden /> },
};

export function StateBadge({ state }: { state: PostState }) {
  const b = STATE_BADGE[state];
  return (
    <Badge tone={b.tone} icon={b.icon}>
      {b.label}
    </Badge>
  );
}

export type TargetStatus = "scheduled" | "pending" | "processing" | "success" | "failed" | "skipped";

const TARGET_BADGE: Record<TargetStatus, { tone: Tone; label: string; icon: ReactNode }> = {
  success: { tone: "success", label: "Posted", icon: <CheckCircle2 aria-hidden /> },
  failed: { tone: "danger", label: "Failed", icon: <XCircle aria-hidden /> },
  processing: { tone: "primary", label: "Sending", icon: <Loader2 className="animate-spin" aria-hidden /> },
  pending: { tone: "neutral", label: "Queued", icon: <Clock aria-hidden /> },
  scheduled: { tone: "info", label: "Scheduled", icon: <Clock aria-hidden /> },
  skipped: { tone: "neutral", label: "Skipped", icon: <MinusCircle aria-hidden /> },
};

export function TargetBadge({ status }: { status: TargetStatus }) {
  const b = TARGET_BADGE[status];
  return (
    <Badge tone={b.tone} icon={b.icon}>
      {b.label}
    </Badge>
  );
}

/* ---------- Platform identity ---------- */

export function PlatformDot({ id, className = "" }: { id: PlatformId; className?: string }) {
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${className}`} style={{ background: platformInfo(id).color }} aria-hidden />;
}

export function PlatformTag({ id }: { id: PlatformId }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-0.5 text-xs text-text-2">
      <PlatformDot id={id} />
      {platformInfo(id).label}
    </span>
  );
}

/* ---------- Stat tile ---------- */

export function StatCard({
  label,
  value,
  icon,
  delta,
  footnote,
  loading,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  delta?: { text: string; good: boolean | null } | null;
  footnote?: ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-text-2">{label}</p>
        {icon && <span className="text-text-3 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-20" />
      ) : (
        <p className="mt-2 text-2xl font-semibold tracking-tight text-text">{value}</p>
      )}
      <div className="mt-1 flex min-h-5 flex-wrap items-center gap-x-1.5 text-xs text-text-3">
        {!loading && delta && (
          <span className={`font-medium ${delta.good === null ? "text-text-2" : delta.good ? "text-success" : "text-danger"}`}>{delta.text}</span>
        )}
        {!loading && footnote}
      </div>
    </div>
  );
}

/* ---------- Feedback ---------- */

export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={`block animate-pulse rounded-md bg-border/70 ${className}`} aria-hidden />;
}

const ALERT: Record<"info" | "success" | "warning" | "danger", { cls: string; icon: ReactNode }> = {
  info: { cls: "border-border bg-subtle text-text-2", icon: <Info aria-hidden /> },
  success: { cls: "border-success/20 bg-success-bg text-success", icon: <CheckCircle2 aria-hidden /> },
  warning: { cls: "border-bronze/40 bg-warning-bg text-warning", icon: <AlertTriangle aria-hidden /> },
  danger: { cls: "border-rose/50 bg-danger-bg text-danger", icon: <XCircle aria-hidden /> },
};

export function Alert({ tone = "info", title, children, action }: { tone?: keyof typeof ALERT; title?: string; children?: ReactNode; action?: ReactNode }) {
  const a = ALERT[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${a.cls}`}>
      <span className="mt-0.5 shrink-0 [&_svg]:h-4 [&_svg]:w-4">{a.icon}</span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? "mt-0.5 opacity-90" : ""}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <span className="mb-3 grid h-10 w-10 place-items-center rounded-lg bg-primary-tint text-primary-ink [&_svg]:h-5 [&_svg]:w-5">{icon}</span>}
      <p className="text-sm font-medium text-text">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-text-3">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------- Formatting ---------- */

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatRelative(iso: string, now = Date.now()) {
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (abs < 60_000) return "just now";
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), "minute");
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), "hour");
  if (abs < 30 * 86_400_000) return rtf.format(Math.round(diff / 86_400_000), "day");
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
