"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Link2, MoreHorizontal, Plug, RefreshCw, Unplug } from "lucide-react";
import { platformInfo } from "@/lib/platforms";
import { revalidatePrefix } from "./use-api";
import { useConnections, type DirectConnection } from "./use-connections";
import { Alert, Badge, Card, CardHeader, EmptyState, PlatformDot, Skeleton, formatDateTime } from "./ui";
import { MenuItem, MenuSeparator, Modal, Popover } from "./ui-client";

const PROVIDERS = {
  meta: { label: "Facebook & Instagram", href: "/api/oauth/meta/start", env: "META_APP_ID and META_APP_SECRET" },
  linkedin: { label: "LinkedIn", href: "/api/oauth/linkedin/start", env: "LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET" },
} as const;
const providerOf = (c: DirectConnection) => (c.platform === "linkedin" ? "linkedin" : "meta");

export function DirectConnections() {
  const { info, error, reload } = useConnections();
  const sp = useSearchParams();
  const [confirming, setConfirming] = useState<DirectConnection | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const flashError = sp.get("error");
  const flashOk = sp.get("connected");

  async function disconnect(c: DirectConnection) {
    setBusy(true);
    await fetch(`/api/connections?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
    await reload();
    revalidatePrefix("/api/connections");
    setBusy(false);
    setConfirming(null);
  }

  async function refresh() {
    setRefreshing(true);
    await reload();
    revalidatePrefix("/api/connections");
    setRefreshing(false);
  }

  const directOn = info ? info.directCapable.filter((p) => info.routing[p] === "direct") : [];
  const metaOn = directOn.includes("facebook") || directOn.includes("instagram");
  const liOn = directOn.includes("linkedin");
  const enabled = [metaOn && ("meta" as const), liOn && ("linkedin" as const)].filter(Boolean) as (keyof typeof PROVIDERS)[];
  const configured = (p: keyof typeof PROVIDERS) => (p === "meta" ? info?.configured.meta : info?.configured.linkedin);
  const rows = info?.connections ?? [];

  const connectButtons = enabled.map((p) =>
    configured(p) ? (
      <a key={p} href={PROVIDERS[p].href} className="btn-secondary">
        <Plug />
        {PROVIDERS[p].label}
      </a>
    ) : (
      <button key={p} type="button" className="btn-secondary" disabled title={`Set ${PROVIDERS[p].env} first`}>
        <Plug />
        {PROVIDERS[p].label}
      </button>
    ),
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Direct connections"
        description="Facebook, Instagram and LinkedIn post through your own developer apps. Nothing passes through a third party."
        actions={
          <>
            <button type="button" className="icon-btn" onClick={refresh} disabled={refreshing} aria-label="Refresh connections">
              <RefreshCw className={refreshing ? "animate-spin" : ""} />
            </button>
            {connectButtons}
          </>
        }
      />

      {(flashOk || flashError || error || (info && (!info.configured.tokenKey || enabled.some((p) => !configured(p))))) && (
        <div className="space-y-2 border-b border-border px-5 py-4">
          {flashOk && <Alert tone="success" title="Account connected">{flashOk}</Alert>}
          {(flashError || error) && <Alert tone="danger" title="Connection problem">{flashError || error}</Alert>}
          {info && !info.configured.tokenKey && (
            <Alert tone="warning" title="Token encryption key missing">
              Set <code className="font-mono text-xs">TOKEN_ENCRYPTION_KEY</code> (16+ characters) before connecting accounts.
            </Alert>
          )}
          {enabled
            .filter((p) => !configured(p))
            .map((p) => (
              <Alert key={p} tone="warning" title={`${PROVIDERS[p].label} app not configured`}>
                Add <code className="font-mono text-xs">{PROVIDERS[p].env}</code> to your environment, then redeploy.
              </Alert>
            ))}
        </div>
      )}

      {!info && !error ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-4/5" />
        </div>
      ) : info && enabled.length === 0 ? (
        <div className="p-5">
          <Alert tone="info">
            <code className="font-mono text-xs">DIRECT_PLATFORMS</code> is empty, so every platform is posted through Upload-Post.
          </Alert>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Link2 />}
          title="No direct accounts connected"
          description="Connect a Facebook Page, Instagram business account or LinkedIn profile to post without Upload-Post."
          action={connectButtons.length ? <div className="flex flex-wrap justify-center gap-2">{connectButtons}</div> : undefined}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[720px]">
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col">Platform</th>
                <th scope="col">Linked via</th>
                <th scope="col">Status</th>
                <th scope="col">Connected</th>
                <th scope="col" className="w-12">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="flex items-center gap-2.5">
                      {c.picture ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.picture} alt="" className="h-7 w-7 rounded-full object-cover ring-1 ring-border" loading="lazy" />
                      ) : (
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-warm text-xs font-semibold text-primary-ink" aria-hidden>
                          {c.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className="font-medium">{c.name}</span>
                    </span>
                  </td>
                  <td>
                    <span className="flex items-center gap-2">
                      <PlatformDot id={c.platform} />
                      {platformInfo(c.platform).label}
                    </span>
                  </td>
                  <td className="text-text-2">{c.meta.pageName ?? "—"}</td>
                  <td>
                    <ConnectionStatus c={c} />
                  </td>
                  <td className="whitespace-nowrap text-text-2">{formatDateTime(c.connectedAt)}</td>
                  <td>
                    <Popover label={`Actions for ${c.name}`} role="menu" buttonClassName="icon-btn h-8 w-8" button={<MoreHorizontal />} panelClassName="w-48">
                      <div className="py-1">
                        <MenuItem icon={<RefreshCw />} href={PROVIDERS[providerOf(c)].href} external={false} disabled={!configured(providerOf(c))}>
                          Reconnect
                        </MenuItem>
                        <MenuSeparator />
                        <MenuItem icon={<Unplug />} danger onSelect={() => setConfirming(c)}>
                          Disconnect
                        </MenuItem>
                      </div>
                    </Popover>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={!!confirming}
        onClose={() => !busy && setConfirming(null)}
        title="Disconnect account?"
        width="28rem"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setConfirming(null)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="btn-danger" onClick={() => confirming && disconnect(confirming)} disabled={busy}>
              {busy ? "Disconnecting…" : "Disconnect"}
            </button>
          </>
        }
      >
        {confirming && (
          <p className="text-sm text-text-2">
            New posts to <span className="font-medium text-text">{confirming.name}</span> on {platformInfo(confirming.platform).label} will stop until you connect it
            again. Posts already published are not affected.
          </p>
        )}
      </Modal>
    </Card>
  );
}

function ConnectionStatus({ c }: { c: DirectConnection }) {
  if (c.needsReconnect) return <Badge tone="danger">Reconnect needed</Badge>;
  const d = c.expiresInDays;
  if (d !== null && d < 7) return <Badge tone="warning">Expires in {d} day{d === 1 ? "" : "s"}</Badge>;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Badge tone="success">Active</Badge>
      {d !== null && <span className="text-xs text-text-3">{d} days left</span>}
    </span>
  );
}
