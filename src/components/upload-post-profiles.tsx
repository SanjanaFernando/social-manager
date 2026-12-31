"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, Plus, RefreshCw, TriangleAlert, UserPlus } from "lucide-react";
import { PLATFORMS } from "@/lib/platforms";
import { accountLabel, connectedAccount, useProfiles } from "@/components/use-profiles";
import { CONNECTIONS_URL } from "./activity";
import { useApi } from "./use-api";
import type { ConnectionsInfo } from "./use-connections";
import { Alert, Badge, Card, CardHeader, EmptyState, PlatformDot, Skeleton } from "./ui";
import { Modal } from "./ui-client";

export function UploadPostProfiles() {
  const { profiles, error, loading, reload, meta } = useProfiles();
  const { data: conns } = useApi<ConnectionsInfo>(CONNECTIONS_URL);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy("create");
    setFormError(null);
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
      setCreating(false);
      setMsg({ type: "ok", text: "Profile created. Now connect its social accounts." });
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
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

  const atLimit = !!meta.limit && profiles.length >= meta.limit;

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Upload-Post profiles"
        description="Used for platforms that aren’t posted directly. Each profile groups one brand’s social accounts."
        actions={
          <>
            {meta.plan && (
              <Badge tone="primary">
                {meta.plan} plan{meta.limit ? ` · ${profiles.length}/${meta.limit} profiles` : ""}
              </Badge>
            )}
            <button type="button" className="icon-btn" onClick={reload} disabled={loading} aria-label="Refresh profiles">
              <RefreshCw className={loading && profiles.length > 0 ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setFormError(null);
                setCreating(true);
              }}
              disabled={atLimit || !!error}
              title={atLimit ? "Your plan's profile limit is reached" : undefined}
            >
              <Plus />
              New profile
            </button>
          </>
        }
      />

      {(error || msg) && (
        <div className="border-b border-border px-5 py-4">
          {error ? (
            <Alert tone="danger" title="Couldn’t load profiles">
              {error}
            </Alert>
          ) : (
            msg && (
              <Alert tone={msg.type === "ok" ? "success" : "danger"} title={msg.type === "ok" ? undefined : "Couldn’t open Upload-Post"}>
                {msg.text}
              </Alert>
            )
          )}
        </div>
      )}

      {loading && profiles.length === 0 ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-3/4" />
        </div>
      ) : profiles.length === 0 ? (
        !error && (
          <EmptyState
            icon={<UserPlus />}
            title="No profiles yet"
            description="Create a profile, then link its TikTok, YouTube, Pinterest and other accounts on Upload-Post."
            action={
              <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
                <Plus />
                New profile
              </button>
            }
          />
        )
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[960px]">
            <thead>
              <tr>
                <th scope="col">Profile</th>
                {PLATFORMS.map((p) => (
                  <th key={p.id} scope="col">
                    <span className="flex items-center gap-1.5">
                      <PlatformDot id={p.id} />
                      {p.label}
                    </span>
                    {conns?.routing[p.id] === "direct" && <span className="block text-[11px] font-normal text-text-3">Posted directly</span>}
                  </th>
                ))}
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => (
                <tr key={p.username}>
                  <td>
                    <span className="block font-medium">{p.display_name || p.username}</span>
                    <span className="block text-xs text-text-3">@{p.username}</span>
                  </td>
                  {PLATFORMS.map((pl) => {
                    const acc = connectedAccount(p, pl.id);
                    const reauth = typeof acc === "object" && acc?.reauth_required;
                    return (
                      <td key={pl.id} className="max-w-36">
                        {reauth ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
                            <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            Reconnect
                          </span>
                        ) : acc ? (
                          <span className="flex min-w-0 items-center gap-1 text-xs" title={accountLabel(acc) ?? undefined}>
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-label="Connected" />
                            <span className="truncate text-text-2">{accountLabel(acc)}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-text-3">Not linked</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="text-right">
                    <button type="button" className="btn-secondary btn-sm" onClick={() => connect(p.username)} disabled={busy !== null}>
                      {busy === p.username ? "Opening…" : "Manage"}
                      <ExternalLink />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={creating}
        onClose={() => busy !== "create" && setCreating(false)}
        title="New Upload-Post profile"
        description="You’ll link its social accounts on Upload-Post’s secure page afterwards."
        width="28rem"
      >
        <form onSubmit={create} className="space-y-4" id="new-profile-form">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <div>
            <label className="label" htmlFor="new-username">
              Username
            </label>
            <input
              id="new-username"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="acme-coffee"
              autoComplete="off"
              autoFocus
              required
              aria-invalid={!!formError || undefined}
            />
            <p className="hint">Lowercase letters, numbers and dashes. Used to identify the profile.</p>
          </div>
          <div>
            <label className="label" htmlFor="new-display">
              Display name <span className="font-normal text-text-3">(optional)</span>
            </label>
            <input id="new-display" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Acme Coffee" />
          </div>
          <div className="-mx-5 -mb-4 flex justify-end gap-2 border-t border-border bg-subtle px-5 py-3">
            <button type="button" className="btn-secondary" onClick={() => setCreating(false)} disabled={busy === "create"}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy !== null || !username.trim()}>
              {busy === "create" ? "Creating…" : "Create profile"}
            </button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
