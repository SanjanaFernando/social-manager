"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bell, CheckCircle2, ChevronRight, History, Menu, Plus, Search, Settings, ShieldAlert, ShieldCheck, TriangleAlert, Users, XCircle } from "lucide-react";
import { currentNav } from "@/lib/nav";
import { CONNECTIONS_URL, STATS_URL, buildNotices, type StatsResponse } from "../activity";
import { useApi } from "../use-api";
import type { ConnectionsInfo } from "../use-connections";
import { MenuItem, MenuSeparator, Popover, useClosePopover } from "../ui-client";
import { formatRelative } from "../ui";
import { Avatar } from "./sidebar";
import { TopbarClock } from "./live-clock";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const path = usePathname();
  const nav = currentNav(path);
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-surface px-4 sm:gap-3 sm:px-6 lg:px-8">
      <button type="button" className="icon-btn -ml-2 lg:hidden" onClick={onMenu} aria-label="Open navigation" aria-controls="sidebar">
        <Menu />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex items-center gap-1.5 text-sm">
          <li className="hidden text-text-3 sm:block">Workspace</li>
          <li className="hidden text-border-strong sm:block" aria-hidden>
            <ChevronRight className="h-4 w-4" />
          </li>
          <li className="truncate font-medium text-text" aria-current="page">
            {nav?.label ?? "Dashboard"}
          </li>
        </ol>
      </nav>

      <div className="flex-1" />

      <TopbarClock className="lg:hidden" />
      <GlobalSearch />
      {path !== "/compose" && (
        <Link href="/compose" className="btn-primary btn-sm hidden sm:inline-flex">
          <Plus />
          New post
        </Link>
      )}
      <Notifications />
      <UserMenu />
    </header>
  );
}

/* ---------- Search: finds posts by caption or account, opens Post history ---------- */

function GlobalSearch() {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      e.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <form
      role="search"
      className="relative hidden md:block"
      onSubmit={(e) => {
        e.preventDefault();
        const v = q.trim();
        router.push(v ? `/history?q=${encodeURIComponent(v)}` : "/history");
        ref.current?.blur();
      }}
    >
      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-3" aria-hidden />
      <input
        ref={ref}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search posts…"
        aria-label="Search posts"
        className="input h-8 w-56 bg-subtle pr-8 pl-8 text-[13px] shadow-none focus:bg-surface lg:w-72"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-border bg-surface px-1.5 font-sans text-[11px] text-text-3">/</kbd>
    </form>
  );
}

/* ---------- Notifications ---------- */

const SEEN_KEY = "smm.seenNotices";
const SEEN_EVENT = "smm:seen";
function readSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
}
function subscribeSeen(cb: () => void) {
  window.addEventListener(SEEN_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(SEEN_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function Notifications() {
  const { data: stats } = useApi<StatsResponse>(STATS_URL, { maxAgeMs: 30_000 });
  const { data: conns } = useApi<ConnectionsInfo>(CONNECTIONS_URL, { maxAgeMs: 60_000 });
  const notices = useMemo(() => buildNotices(stats, conns), [stats, conns]);
  const seenRaw = useSyncExternalStore(subscribeSeen, readSeen, () => "");
  const seen = useMemo(() => new Set(seenRaw.split("\n").filter(Boolean)), [seenRaw]);
  const unread = notices.filter((n) => !seen.has(n.id)).length;

  function markAllSeen() {
    try {
      localStorage.setItem(SEEN_KEY, notices.map((n) => n.id).join("\n"));
    } catch {}
    window.dispatchEvent(new Event(SEEN_EVENT));
  }

  return (
    <Popover
      label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      buttonClassName="icon-btn relative"
      panelClassName="w-[min(22rem,calc(100vw-2rem))]"
      button={
        <>
          <Bell />
          {unread > 0 && (
            <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-text ring-2 ring-surface">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </>
      }
      onOpenChange={(o) => !o && markAllSeen()}
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <p className="text-sm font-semibold">Notifications</p>
        {notices.length > 0 && <span className="text-xs text-text-3">{notices.length} open</span>}
      </div>
      <NoticeList notices={notices} seen={seen} />
      <div className="border-t border-border bg-subtle px-4 py-2.5">
        <CloseLink href="/history?state=failed" className="link text-[13px]">
          View failed posts
        </CloseLink>
      </div>
    </Popover>
  );
}

function NoticeList({ notices, seen }: { notices: ReturnType<typeof buildNotices>; seen: Set<string> }) {
  if (notices.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
        <CheckCircle2 className="h-5 w-5 text-success" aria-hidden />
        <p className="text-[13px] font-medium">You’re all caught up</p>
        <p className="text-xs text-text-3">Failed posts and account problems show up here.</p>
      </div>
    );
  return (
    <ul className="max-h-80 divide-y divide-border overflow-y-auto">
      {notices.slice(0, 20).map((n) => (
        <li key={n.id}>
          <CloseLink href={n.href} className="flex gap-3 px-4 py-3 transition-colors duration-150 hover:bg-primary-tint">
            {n.tone === "danger" ? (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
            ) : (
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
            )}
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-[13px] font-medium">{n.title}</span>
                {!seen.has(n.id) && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
              </span>
              {n.detail && <span className="mt-0.5 line-clamp-2 block text-xs text-text-3">{n.detail}</span>}
              {n.at > 1 && <span className="mt-1 block text-[11px] text-text-3">{formatRelative(new Date(n.at).toISOString())}</span>}
            </span>
          </CloseLink>
        </li>
      ))}
    </ul>
  );
}

function CloseLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const close = useClosePopover();
  return (
    <Link href={href} className={className} onClick={close}>
      {children}
    </Link>
  );
}

/* ---------- User menu ---------- */

function UserMenu() {
  const { data: me } = useApi<{ user: string | null; protected: boolean }>("/api/me", { maxAgeMs: 300_000 });
  return (
    <Popover label="Account menu" role="menu" buttonClassName="rounded-full transition-shadow duration-150 hover:ring-4 hover:ring-primary-tint" button={<Avatar name={me?.user ?? null} />}>
      <div className="flex items-center gap-3 border-b border-border px-3 py-3">
        <Avatar name={me?.user ?? null} size="md" />
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium">{me?.user ?? "Local access"}</p>
          <p className={`flex items-center gap-1 text-xs ${me && !me.protected ? "text-warning" : "text-text-3"}`}>
            {me?.protected ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> : <ShieldAlert className="h-3.5 w-3.5" aria-hidden />}
            {me?.protected ? "Password protected" : "No dashboard password"}
          </p>
        </div>
      </div>
      <div className="py-1">
        <MenuItem href="/settings" icon={<Settings />}>
          Settings
        </MenuItem>
        <MenuItem href="/accounts" icon={<Users />}>
          Connected accounts
        </MenuItem>
        <MenuSeparator />
        <MenuItem href="/history" icon={<History />}>
          Post history
        </MenuItem>
      </div>
    </Popover>
  );
}
