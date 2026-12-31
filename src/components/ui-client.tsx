"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/* ---------- Modal (native <dialog>: focus trapping, Esc and top layer come for free) ---------- */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = "32rem",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="modal"
      style={{ "--modal-w": width } as React.CSSProperties}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="text-base font-semibold">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-[13px] text-text-3">{description}</p>}
          </div>
          <button type="button" className="icon-btn -mt-1 -mr-2" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{open && children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-subtle px-5 py-3">{footer}</div>}
      </div>
    </dialog>
  );
}

/* ---------- Popover / dropdown ---------- */

const PopoverCtx = createContext<() => void>(() => {});
export const useClosePopover = () => useContext(PopoverCtx);

export function Popover({
  button,
  label,
  buttonClassName = "btn-secondary",
  align = "end",
  panelClassName = "w-56",
  children,
  role = "dialog",
  onOpenChange,
}: {
  button: ReactNode;
  label: string;
  buttonClassName?: string;
  align?: "start" | "end";
  panelClassName?: string;
  children: ReactNode;
  role?: "menu" | "dialog";
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpenState] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  const onChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onChangeRef.current = onOpenChange;
  });
  const setOpen = useCallback((v: boolean) => {
    setOpenState(v);
    onChangeRef.current?.(v);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    btn.current?.focus({ preventScroll: true });
  }, [setOpen]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    // Fixed positioning escapes scroll containers (e.g. row menus inside a scrollable table);
    // the panel closes if the page scrolls or resizes underneath it.
    const onMove = (e: Event) => {
      if (e.type === "scroll" && panel.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    // Move focus into menus so arrow keys work straight away.
    if (role === "menu") panel.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, close, setOpen, role]);

  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  useLayoutEffect(() => {
    if (!open || !btn.current || !panel.current) return;
    const r = btn.current.getBoundingClientRect();
    const h = panel.current.offsetHeight;
    const gap = 6;
    const below = r.bottom + gap + h <= window.innerHeight - 8 || r.top < h + gap + 8;
    const style: React.CSSProperties = below ? { top: r.bottom + gap } : { top: r.top - gap - h };
    if (align === "end") style.right = Math.max(8, window.innerWidth - r.right);
    else style.left = Math.max(8, r.left);
    setPos(style);
  }, [open, align]);

  function onPanelKey(e: React.KeyboardEvent) {
    if (role !== "menu" || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not([aria-disabled=true])") ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus({ preventScroll: true });
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={btn}
        type="button"
        className={buttonClassName}
        aria-label={label}
        aria-haspopup={role === "menu" ? "menu" : "dialog"}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
      >
        {button}
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          role={role}
          aria-label={label}
          onKeyDown={onPanelKey}
          onClick={(e) => e.stopPropagation()}
          style={pos ?? { opacity: 0, top: 0, left: 0 }}
          className={`fixed z-[70] overflow-hidden rounded-lg border border-border bg-surface shadow-md ${pos ? "pop-in" : ""} ${panelClassName}`}
        >
          <PopoverCtx.Provider value={close}>{children}</PopoverCtx.Provider>
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  icon,
  children,
  onSelect,
  href,
  external,
  danger,
  disabled,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onSelect?: () => void;
  href?: string;
  external?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  const close = useClosePopover();
  const cls = `flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] outline-none transition-colors duration-150 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 ${
    disabled ? "cursor-not-allowed text-text-3" : danger ? "text-danger hover:bg-danger-bg focus:bg-danger-bg" : "text-text hover:bg-primary-tint focus:bg-primary-tint"
  }`;
  if (href && !disabled) {
    // API routes (e.g. OAuth starts) need a full page load, not client-side navigation.
    if (!external && href.startsWith("/api/"))
      return (
        <a role="menuitem" tabIndex={-1} href={href} className={cls}>
          {icon}
          {children}
        </a>
      );
    return external ? (
      <a role="menuitem" tabIndex={-1} href={href} target="_blank" rel="noreferrer" className={cls} onClick={close}>
        {icon}
        {children}
      </a>
    ) : (
      <Link role="menuitem" tabIndex={-1} href={href} className={cls} onClick={close}>
        {icon}
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      aria-disabled={disabled}
      className={cls}
      onClick={() => {
        if (disabled) return;
        close();
        onSelect?.();
      }}
    >
      {icon}
      {children}
    </button>
  );
}

export function MenuSeparator() {
  return <div role="separator" className="my-1 h-px bg-border" />;
}

/* ---------- Segmented control ---------- */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-9 items-center rounded-md border border-border bg-surface p-0.5 shadow-sm">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`h-full rounded-[5px] px-3 text-[13px] font-medium transition-colors duration-150 ${
              on ? "bg-primary-tint-2 text-primary-ink" : "text-text-2 hover:bg-subtle hover:text-text"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Pagination ---------- */

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  disabled,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  onPageSize?: (n: number) => void;
  disabled?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-[13px] text-text-2">
      <p>
        {total === 0 ? (
          "No results"
        ) : (
          <>
            Showing <span className="font-medium text-text tabular-nums">{from}</span>–<span className="font-medium text-text tabular-nums">{to}</span> of{" "}
            <span className="font-medium text-text tabular-nums">{total}</span>
          </>
        )}
      </p>
      <div className="flex items-center gap-3">
        {onPageSize && (
          <label className="flex items-center gap-2">
            <span className="hidden sm:inline">Rows per page</span>
            <select className="select h-8 w-[4.5rem] text-[13px]" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} aria-label="Rows per page">
              {[10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="tabular-nums">
          Page {page} of {pages}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" className="btn-secondary btn-sm w-8 px-0" onClick={() => onPage(page - 1)} disabled={disabled || page <= 1} aria-label="Previous page">
            <ChevronLeft />
          </button>
          <button type="button" className="btn-secondary btn-sm w-8 px-0" onClick={() => onPage(page + 1)} disabled={disabled || page >= pages} aria-label="Next page">
            <ChevronRight />
          </button>
        </div>
      </div>
    </div>
  );
}
