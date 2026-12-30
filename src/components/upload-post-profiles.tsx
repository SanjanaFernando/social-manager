"use client";

import { useState } from "react";
import { PLATFORMS } from "@/lib/platforms";
import { accountLabel, connectedAccount, useProfiles } from "@/components/use-profiles";

export function UploadPostProfiles() {
  const { profiles, error, loading, reload, meta } = useProfiles();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "error" | "ok"; text: string } | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy("create");
    setMsg(null);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), display_name: displayName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setUsername("");
      setDisplayName("");
      setMsg({ type: "ok", text: "Profile created. Now connect its social accounts." });
      await reload();
    } catch (err) {
      setMsg({ type: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(null);
    }
  }

  async function connect(u: string) {
    setBusy(u);
    setMsg(null);
    try {
      const res = await fetch("/api/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: u }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      window.location.assign(data.url);
    } catch (err) {
      setMsg({ type: "error", text: err instanceof Error ? err.message : String(err) });
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Upload-Post accounts</h2>
          <p className="text-sm text-muted">
            Used for platforms not posted directly (TikTok, YouTube, Pinterest). A profile groups one brand&apos;s accounts; you connect them on Upload-Post&apos;s secure page.
            {meta.plan && ` Plan: ${meta.plan}${meta.limit ? `, up to ${meta.limit} profiles` : ""}.`}
          </p>
        </div>
        <button className="btn-ghost" onClick={reload} disabled={loading}>Refresh</button>
      </div>

      {(error || msg) && (
        <p className={`text-sm ${msg?.type === "ok" && !error ? "text-green-600" : "text-red-600"}`}>{error || msg?.text}</p>
      )}

      <div className="grid gap-4">
        {loading && profiles.length === 0 && <p className="text-sm text-muted">Loading…</p>}
        {!loading && profiles.length === 0 && !error && <p className="text-sm text-muted">No profiles yet. Create one below.</p>}
        {profiles.map((p) => (
          <section key={p.username} className="card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-medium">{p.display_name || p.username}</h3>
                <p className="text-xs text-muted">@{p.username}</p>
              </div>
              <button className="btn-primary" onClick={() => connect(p.username)} disabled={busy !== null}>
                {busy === p.username ? "Opening…" : "Connect / manage accounts"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PLATFORMS.map((pl) => {
                const acc = connectedAccount(p, pl.id);
                const reauth = typeof acc === "object" && acc?.reauth_required;
                return (
                  <div key={pl.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: pl.color }} />
                    <span className="flex-1">{pl.label}</span>
                    <span className={`truncate text-xs ${reauth ? "text-red-600" : acc ? "text-green-600" : "text-muted"}`}>
                      {reauth ? "reconnect" : acc ? accountLabel(acc) : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <form onSubmit={create} className="card grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label className="label">New profile username</label>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="my-brand" required />
        </div>
        <div>
          <label className="label">Display name</label>
          <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="My Brand" />
        </div>
        <button className="btn-primary" disabled={busy !== null || !username.trim()}>
          {busy === "create" ? "Creating…" : "Create profile"}
        </button>
      </form>
    </div>
  );
}
