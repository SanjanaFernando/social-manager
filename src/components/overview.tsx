"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, CalendarClock, CheckCircle2, CircleCheckBig, RefreshCw, Send, SquarePen, TriangleAlert, XCircle } from "lucide-react";
import { platformInfo } from "@/lib/platforms";
import { postState } from "@/lib/post-state";
import { ActivityChart, ActivityTable } from "./activity-chart";
import { CONNECTIONS_URL, STATS_URL, buildNotices, change, overview, type StatsResponse } from "./activity";
import { useApi } from "./use-api";
import type { ConnectionsInfo } from "./use-connections";
import { Alert, Card, CardHeader, EmptyState, PageHeader, PlatformDot, Skeleton, StatCard, StateBadge, formatDateTime, formatRelative } from "./ui";
import { Segmented } from "./ui-client";

const RANGES = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;
type Range = (typeof RANGES)[number]["value"];

const pct = (v: number) => `${Math.round(v * 100)}%`;
function signed(v: number, unit = "%") {
  const r = Math.round(v);
  if (r === 0) return "No change";
  return `${r > 0 ? "+" : "−"}${Math.abs(r)}${unit}`;
}

export function Overview() {
  const router = useRouter();
  const [range, setRange] = useState<Range>("30");
  const [view, setView] = useState<"chart" | "table">("chart");
  const { data, error, loading, reload } = useApi<StatsResponse>(STATS_URL);
  const { data: conns } = useApi<ConnectionsInfo>(CONNECTIONS_URL);

  const days = Number(range);
  const o = useMemo(() => (data ? overview(data.posts, days) : null), [data, days]);
  const notices = useMemo(() => buildNotices(data, conns), [data, conns]);
  const first = !data;

  const postsDelta = o ? change(o.current.posts, o.previous.posts) : null;
  const failDelta = o ? change(o.current.failed, o.previous.failed) : null;
  const rateDelta = o && o.current.successRate !== null && o.previous.successRate !== null ? (o.current.successRate - o.previous.successRate) * 100 : null;
  const next = o?.upcoming.slice().sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!))[0];
  const maxPlatform = o ? Math.max(1, ...o.byPlatform.map((p) => p.total)) : 1;
  const vs = `vs previous ${days} days`;

  return (
    <>
      <PageHeader
        title="Overview"
        description="Publishing activity across your connected platforms."
        actions={
          <>
            <Segmented label="Date range" value={range} onChange={setRange} options={[...RANGES]} />
            <button type="button" className="btn-secondary" onClick={() => reload()} disabled={loading}>
              <RefreshCw className={loading && !first ? "animate-spin" : ""} />
              Refresh
            </button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="danger" title="Couldn’t load activity">
            {error}
          </Alert>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Posts sent"
          icon={<Send />}
          loading={first}
          value={o?.current.posts.toLocaleString()}
          delta={postsDelta === null ? null : { text: signed(postsDelta * 100), good: Math.round(postsDelta * 100) === 0 ? null : postsDelta > 0 }}
          footnote={postsDelta === null ? <span>No posts in the previous {days} days</span> : <span>{vs}</span>}
        />
        <StatCard
          label="Delivery success rate"
          icon={<CheckCircle2 />}
          loading={first}
          value={o?.current.successRate === null ? "—" : pct(o?.current.successRate ?? 0)}
          delta={rateDelta === null ? null : { text: signed(rateDelta, " pts"), good: Math.round(rateDelta) === 0 ? null : rateDelta > 0 }}
          footnote={
            <span>
              {o?.current.delivered ?? 0} of {o?.current.finished ?? 0} deliveries
            </span>
          }
        />
        <StatCard
          label="Failed deliveries"
          icon={<XCircle />}
          loading={first}
          value={o?.current.failed.toLocaleString()}
          delta={failDelta === null ? null : { text: signed(failDelta * 100), good: Math.round(failDelta * 100) === 0 ? null : failDelta < 0 }}
          footnote={
            o && o.current.failed > 0 ? (
              <Link href="/history?state=failed" className="link">
                Review failures
              </Link>
            ) : (
              <span>{failDelta === null ? "None to review" : vs}</span>
            )
          }
        />
        <StatCard
          label="Scheduled"
          icon={<CalendarClock />}
          loading={first}
          value={o?.upcoming.length.toLocaleString()}
          footnote={<span>{next ? `Next: ${formatDateTime(next.scheduledAt!)}` : "Nothing queued"}</span>}
        />
      </div>

      {/* Activity + platforms */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Posts per day"
            description={`Posts sent or scheduled, last ${days} days`}
            actions={
              <Segmented
                label="Display as"
                value={view}
                onChange={setView}
                options={[
                  { value: "chart", label: "Chart" },
                  { value: "table", label: "Table" },
                ]}
              />
            }
          />
          <div className="p-5">
            {first ? (
              <Skeleton className="h-[264px] w-full" />
            ) : view === "chart" ? (
              <ActivityChart buckets={o!.buckets} label={`Posts per day, last ${days} days`} dim={loading} />
            ) : (
              <ActivityTable buckets={o!.buckets} />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Deliveries by platform" description={`Last ${days} days`} />
          <ul className="divide-y divide-border">
            {first
              ? [0, 1, 2, 3, 4, 5].map((i) => (
                  <li key={i} className="px-5 py-3">
                    <Skeleton className="h-4 w-full" />
                  </li>
                ))
              : o!.byPlatform.map((p) => {
                  const route = conns?.routing[p.platform];
                  return (
                    <li key={p.platform} className="px-5 py-2.5">
                      <div className="flex items-center gap-3 text-[13px]">
                        <span className="flex w-24 shrink-0 items-center gap-2">
                          <PlatformDot id={p.platform} />
                          <span className="truncate font-medium">{platformInfo(p.platform).label}</span>
                        </span>
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-subtle ring-1 ring-border ring-inset" aria-hidden>
                          <span className="block h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${(p.total / maxPlatform) * 100}%` }} />
                        </span>
                        <span className="w-8 shrink-0 text-right font-semibold tabular-nums">{p.total}</span>
                      </div>
                      <p className="mt-0.5 pl-4 text-xs text-text-3">
                        {route && <span>{route === "direct" ? "Direct" : "Upload-Post"} · </span>}
                        {p.total === 0 ? (
                          "No deliveries"
                        ) : (
                          <>
                            {p.delivered} posted
                            {p.failed > 0 && <span className="text-danger"> · {p.failed} failed</span>}
                            {p.other > 0 && ` · ${p.other} other`}
                          </>
                        )}
                      </p>
                    </li>
                  );
                })}
          </ul>
        </Card>
      </div>

      {/* Recent + attention */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader
            title="Recent posts"
            actions={
              <Link href="/history" className="btn-ghost btn-sm">
                View all
                <ArrowRight />
              </Link>
            }
          />
          {first ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-5 w-full" />
              ))}
            </div>
          ) : data!.posts.length === 0 ? (
            <EmptyState
              icon={<SquarePen />}
              title="No posts yet"
              description="Posts you publish or schedule from this dashboard will appear here."
              action={
                <Link href="/compose" className="btn-primary">
                  Create a post
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table min-w-[620px]">
                <thead>
                  <tr>
                    <th scope="col">Post</th>
                    <th scope="col">Platforms</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="text-right">
                      When
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data!.posts.slice(0, 6).map((p) => (
                    <tr key={p.id} data-clickable onClick={() => router.push(`/history?post=${p.id}`)}>
                      <td className="max-w-0 w-1/2">
                        <Link href={`/history?post=${p.id}`} className="block truncate font-medium text-text hover:underline" onClick={(e) => e.stopPropagation()}>
                          {p.caption || <span className="text-text-3 italic">No caption</span>}
                        </Link>
                      </td>
                      <td>
                        <span className="flex items-center gap-1">
                          {p.targets.map((t) => (
                            <span key={t.platform} title={`${platformInfo(t.platform).label}: ${t.status}`}>
                              <PlatformDot id={t.platform} className="h-2.5 w-2.5 ring-2 ring-surface" />
                            </span>
                          ))}
                          <span className="ml-1 text-xs text-text-3">{p.targets.length}</span>
                        </span>
                      </td>
                      <td>
                        <StateBadge state={postState(p.targets)} />
                      </td>
                      <td className="text-right whitespace-nowrap text-text-2" title={formatDateTime(p.scheduledAt ?? p.createdAt)}>
                        {formatRelative(p.scheduledAt ?? p.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Needs attention" description={notices.length ? `${notices.length} open item${notices.length === 1 ? "" : "s"}` : undefined} />
          {first ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : notices.length === 0 ? (
            <EmptyState icon={<CircleCheckBig />} title="All clear" description="No failed posts in the last 14 days and every account is connected." />
          ) : (
            <ul className="divide-y divide-border">
              {notices.slice(0, 6).map((n) => (
                <li key={n.id}>
                  <Link href={n.href} className="flex gap-3 px-5 py-3 transition-colors duration-150 hover:bg-primary-tint">
                    {n.tone === "danger" ? (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
                    ) : (
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium">{n.title}</span>
                      {n.detail && <span className="mt-0.5 line-clamp-2 block text-xs text-text-3">{n.detail}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
