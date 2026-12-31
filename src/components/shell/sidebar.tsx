"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { History, LayoutDashboard, PanelLeftClose, PanelLeftOpen, Send, Settings, SquarePen, User, Users, X } from "lucide-react";
import { NAV_GROUPS, SETTINGS_ITEM, isActive, type NavItem } from "@/lib/nav";
import { useApi } from "../use-api";
import { SidebarClock } from "./live-clock";

const ICONS = {
  overview: LayoutDashboard,
  compose: SquarePen,
  history: History,
  accounts: Users,
  settings: Settings,
} as const;

export const SIDEBAR_KEY = "smm.sidebar";
const EVENT = "smm:sidebar";

/* Collapse state lives on <html data-sidebar>, set before paint by the script in layout.tsx. */
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
const getCollapsed = () => document.documentElement.dataset.sidebar === "collapsed";

function toggleCollapsed() {
  const next = !getCollapsed();
  if (next) document.documentElement.dataset.sidebar = "collapsed";
  else delete document.documentElement.dataset.sidebar;
  try {
    localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "expanded");
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

type Me = { user: string | null; protected: boolean };

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const path = usePathname();
  const collapsed = useSyncExternalStore(subscribe, getCollapsed, () => false);
  const { data: me } = useApi<Me>("/api/me", { maxAgeMs: 300_000 });

  return (
    <aside
      id="sidebar"
      aria-label="Sidebar"
      data-open={open}
      className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] -translate-x-full lg:w-[var(--sidebar-w)] flex-col border-r border-border bg-surface transition-[transform,width,visibility] duration-200 ease-out max-lg:data-[open=false]:invisible data-[open=true]:translate-x-0 data-[open=true]:shadow-lg lg:translate-x-0 lg:shadow-none lg:data-[open=true]:shadow-none lg:collapsed:w-[var(--sidebar-w-collapsed)]"
    >
      {/* Brand */}
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-4 lg:collapsed:justify-center lg:collapsed:px-0">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-text" aria-hidden>
          <Send className="h-4 w-4" strokeWidth={2.25} />
        </span>
        <div className="min-w-0 flex-1 leading-tight lg:collapsed:hidden">
          <p className="truncate text-sm font-semibold">Social Media Manager</p>
          <p className="truncate text-xs text-text-3">Publishing workspace</p>
        </div>
        <button type="button" className="icon-btn -mr-1 lg:hidden" onClick={onClose} aria-label="Close navigation">
          <X />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Main" className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 lg:collapsed:px-2">
        {NAV_GROUPS.map((g, i) => (
          <div key={g.label} className={i > 0 ? "mt-6" : ""}>
            <p className="mb-1.5 px-2.5 text-[11px] font-medium tracking-wide text-text-3 uppercase lg:collapsed:sr-only">{g.label}</p>
            {i > 0 && <div className="mx-auto mb-3 hidden h-px w-6 bg-border lg:collapsed:block" aria-hidden />}
            <ul className="space-y-0.5">
              {g.items.map((n) => (
                <li key={n.href}>
                  <NavLink item={n} active={isActive(n.href, path)} onNavigate={onClose} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <SidebarClock />

      {/* Footer: settings, user, collapse */}
      <div className="shrink-0 space-y-1 border-t border-border p-3 lg:collapsed:px-2">
        <NavLink item={SETTINGS_ITEM} active={isActive(SETTINGS_ITEM.href, path)} onNavigate={onClose} />
        <Link
          href="/settings#access"
          onClick={onClose}
          className="group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 transition-colors duration-150 hover:bg-subtle lg:collapsed:justify-center lg:collapsed:px-0"
        >
          <Avatar name={me?.user ?? null} />
          <span className="min-w-0 flex-1 leading-tight lg:collapsed:sr-only">
            <span className="block truncate text-[13px] font-medium">{me ? (me.user ?? "Local access") : "Loading…"}</span>
            <span className={`block truncate text-xs ${me && !me.protected ? "text-warning" : "text-text-3"}`}>
              {me ? (me.protected ? "Password protected" : "No dashboard password") : " "}
            </span>
          </span>
          <Tip>{me?.user ?? "Access settings"}</Tip>
        </Link>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-controls="sidebar"
          aria-expanded={!collapsed}
          className="group relative hidden w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-text-2 transition-colors duration-150 hover:bg-subtle hover:text-text lg:flex lg:collapsed:justify-center lg:collapsed:px-0"
        >
          {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px] shrink-0" aria-hidden /> : <PanelLeftClose className="h-[18px] w-[18px] shrink-0" aria-hidden />}
          <span className="lg:collapsed:sr-only">{collapsed ? "Expand sidebar" : "Collapse sidebar"}</span>
          <Tip>Expand sidebar</Tip>
        </button>
      </div>
    </aside>
  );
}

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate: () => void }) {
  const Icon = ICONS[item.icon];
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`group relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors duration-150 lg:collapsed:justify-center lg:collapsed:px-0 ${
        active ? "bg-primary-tint font-medium text-primary-ink" : "text-text-2 hover:bg-subtle hover:text-text"
      }`}
    >
      {active && <span className="absolute top-1.5 bottom-1.5 -left-3 w-[3px] rounded-r-full bg-primary lg:collapsed:-left-2" aria-hidden />}
      <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-primary" : "text-text-3 group-hover:text-text-2"}`} aria-hidden />
      <span className="truncate lg:collapsed:sr-only">{item.label}</span>
      <Tip>{item.label}</Tip>
    </Link>
  );
}

/** Label shown beside an icon when the sidebar is collapsed. */
function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 hidden -translate-y-1/2 rounded-md bg-text px-2 py-1 text-xs font-medium whitespace-nowrap text-white opacity-0 shadow-md transition-opacity duration-150 lg:collapsed:block lg:collapsed:group-hover:opacity-100 lg:collapsed:group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

export function Avatar({ name, size = "sm" }: { name: string | null; size?: "sm" | "md" }) {
  const initials = (name ?? "")
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("");
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-warm font-semibold text-primary-ink ${size === "sm" ? "h-8 w-8 text-xs" : "h-9 w-9 text-[13px]"}`}
      aria-hidden
    >
      {initials || <User className="h-4 w-4" />}
    </span>
  );
}
