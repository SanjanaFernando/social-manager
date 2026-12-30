"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { platformInfo } from "@/lib/platforms";
import { useConnections, type DirectConnection } from "./use-connections";

export function DirectConnections() {
  const { info, error, reload } = useConnections();
  const sp = useSearchParams();
  const [busy, setBusy] = useState<string | null>(null);
  const flashError = sp.get("error");
  const flashOk = sp.get("connected");

  async function disconnect(c: DirectConnection) {
    if (!confirm(`Disconnect ${c.name} (${platformInfo(c.platform).label})?`)) return;
    setBusy(c.id);
    await fetch(`/api/connections?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
    await reload();
    setBusy(null);
  }

  const directOn = info ? info.directCapable.filter((p) => info.routing[p] === "direct") : [];
  const metaOn = directOn.includes("facebook") || directOn.includes("instagram");
  const liOn = directOn.includes("linkedin");

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Direct accounts</h2>
        <p className="text-sm text-muted">
          Facebook, Instagram and LinkedIn post straight through your own developer apps. No third party is involved.
        </p>
      </div>

      {flashOk && <p className="text-sm text-green-600">Connected: {flashOk}</p>}
      {(flashError || error) && <p className="text-sm text-red-600">{flashError || error}</p>}
      {info && !info.configured.tokenKey && (
        <p className="text-sm text-amber-600">Set TOKEN_ENCRYPTION_KEY in .env.local before connecting accounts.</p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {metaOn && (
          <ProviderCard
            title="Facebook Pages & Instagram"
            description="Log in with Facebook and choose the Pages to manage. Instagram Business/Creator accounts linked to those Pages are added automatically."
            configured={info?.configured.meta}
            envHint="META_APP_ID / META_APP_SECRET"
            href="/api/oauth/meta/start"
            connections={info?.connections.filter((c) => c.platform === "facebook" || c.platform === "instagram") ?? []}
            onDisconnect={disconnect}
            busy={busy}
          />
        )}
        {liOn && (
          <ProviderCard
            title="LinkedIn"
            description="Posts to your personal LinkedIn profile. LinkedIn logins last 60 days, then you reconnect."
            configured={info?.configured.linkedin}
            envHint="LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET"
            href="/api/oauth/linkedin/start"
            connections={info?.connections.filter((c) => c.platform === "linkedin") ?? []}
            onDisconnect={disconnect}
            busy={busy}
          />
        )}
        {info && !metaOn && !liOn && (
          <p className="text-sm text-muted">DIRECT_PLATFORMS is empty, so everything is sent through Upload-Post.</p>
        )}
      </div>
    </section>
  );
}

function ProviderCard(props: {
  title: string;
  description: string;
  configured?: boolean;
  envHint: string;
  href: string;
  connections: DirectConnection[];
  onDisconnect: (c: DirectConnection) => void;
  busy: string | null;
}) {
  return (
    <div className="card flex flex-col gap-4">
      <div>
        <h3 className="font-medium">{props.title}</h3>
        <p className="text-sm text-muted">{props.description}</p>
      </div>

      {props.connections.length > 0 ? (
        <ul className="space-y-2">
          {props.connections.map((c) => {
            const days = c.expiresInDays;
            return (
              <li key={c.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm">
                {c.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.picture} alt="" className="h-7 w-7 rounded-full object-cover" />
                ) : (
                  <span className="h-7 w-7 rounded-full" style={{ background: platformInfo(c.platform).color }} />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate">{c.name}</p>
                  <p className="text-xs text-muted">
                    {platformInfo(c.platform).label}
                    {c.meta.pageName && ` · via ${c.meta.pageName}`}
                    {c.needsReconnect ? (
                      <span className="text-red-600"> · reconnect needed</span>
                    ) : (
                      days !== null && <span className={days < 7 ? "text-amber-600" : ""}> · expires in {days} days</span>
                    )}
                  </p>
                </div>
                <button className="text-xs text-muted hover:text-red-600" onClick={() => props.onDisconnect(c)} disabled={props.busy === c.id}>
                  Disconnect
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nothing connected yet.</p>
      )}

      <div className="mt-auto">
        {props.configured === false ? (
          <p className="text-xs text-amber-600">Add {props.envHint} to .env.local first (see README).</p>
        ) : (
          <a href={props.href} className="btn-primary">
            {props.connections.length ? "Reconnect / add more" : "Connect"}
          </a>
        )}
      </div>
    </div>
  );
}
