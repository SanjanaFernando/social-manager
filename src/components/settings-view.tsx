"use client";

import { CheckCircle2, CircleDashed, Info, RefreshCw, XCircle } from "lucide-react";
import { PLATFORMS } from "@/lib/platforms";
import { CONNECTIONS_URL } from "./activity";
import { useApi } from "./use-api";
import type { ConnectionsInfo } from "./use-connections";
import { Alert, Badge, Card, CardHeader, PageHeader, PlatformDot, Skeleton } from "./ui";

type Me = { user: string | null; protected: boolean };
type Status = "ok" | "missing" | "unused";

function StatusCell({ s, okText = "Configured", missingText = "Missing" }: { s: Status | null; okText?: string; missingText?: string }) {
  if (s === null) return <Skeleton className="h-5 w-20" />;
  if (s === "ok")
    return (
      <Badge tone="success" icon={<CheckCircle2 aria-hidden />}>
        {okText}
      </Badge>
    );
  if (s === "missing")
    return (
      <Badge tone="danger" icon={<XCircle aria-hidden />}>
        {missingText}
      </Badge>
    );
  return (
    <Badge tone="neutral" icon={<CircleDashed aria-hidden />}>
      Not used
    </Badge>
  );
}

const Env = ({ children }: { children: React.ReactNode }) => <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-xs text-text-2 ring-1 ring-border">{children}</code>;

export function SettingsView() {
  const conns = useApi<ConnectionsInfo>(CONNECTIONS_URL);
  const me = useApi<Me>("/api/me", { maxAgeMs: 300_000 });
  const health = useApi<{ ok: boolean }>("/api/health", { maxAgeMs: 0 });
  const info = conns.data;

  const direct = (p: string) => info?.routing[p as keyof ConnectionsInfo["routing"]] === "direct";
  const anyUpload = info ? Object.values(info.routing).includes("upload-post") : false;
  const metaUsed = direct("facebook") || direct("instagram");
  const igDirect = direct("instagram");
  const pick = (used: boolean, ok: boolean): Status | null => (!info ? null : !used ? "unused" : ok ? "ok" : "missing");

  const rows: { name: string; env: React.ReactNode; status: Status | null; note: string }[] = [
    {
      name: "Upload-Post API key",
      env: <Env>UPLOAD_POST_API_KEY</Env>,
      status: pick(anyUpload, !!info?.configured.uploadPost),
      note: "Required for every platform that isn’t posted directly.",
    },
    {
      name: "Meta app",
      env: (
        <span className="flex flex-wrap gap-1">
          <Env>META_APP_ID</Env>
          <Env>META_APP_SECRET</Env>
        </span>
      ),
      status: pick(metaUsed, !!info?.configured.meta),
      note: "Posts to Facebook Pages and Instagram business accounts directly.",
    },
    {
      name: "LinkedIn app",
      env: (
        <span className="flex flex-wrap gap-1">
          <Env>LINKEDIN_CLIENT_ID</Env>
          <Env>LINKEDIN_CLIENT_SECRET</Env>
        </span>
      ),
      status: pick(direct("linkedin"), !!info?.configured.linkedin),
      note: "Posts to your LinkedIn profile directly. Logins last 60 days.",
    },
    {
      name: "Token encryption key",
      env: <Env>TOKEN_ENCRYPTION_KEY</Env>,
      status: pick(metaUsed || direct("linkedin"), !!info?.configured.tokenKey),
      note: "Encrypts stored access tokens. Changing it disconnects every direct account.",
    },
    {
      name: "Public base URL",
      env: <Env>PUBLIC_BASE_URL</Env>,
      status: pick(igDirect, !!info?.publicBaseUrl),
      note: "Lets Instagram download files you upload. Not needed if you post media by URL.",
    },
  ];

  const missing = rows.filter((r) => r.status === "missing").length;

  return (
    <>
      <PageHeader
        title="Settings"
        description="Configuration this dashboard is running with. Values come from environment variables and are read-only here."
        actions={
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              conns.reload();
              me.reload();
              health.reload();
            }}
            disabled={conns.loading}
          >
            <RefreshCw className={conns.loading && info ? "animate-spin" : ""} />
            Recheck
          </button>
        }
      />

      <div className="space-y-6">
        {conns.error && <Alert tone="danger" title="Couldn’t read configuration">{conns.error}</Alert>}
        {info && missing > 0 && (
          <Alert tone="warning" title={`${missing} setting${missing === 1 ? "" : "s"} need${missing === 1 ? "s" : ""} attention`}>
            Add the missing values to <Env>.env.local</Env> or your hosting provider’s variables, then restart or redeploy.
          </Alert>
        )}

        <Card className="overflow-hidden">
          <CardHeader title="Integrations" description="Credentials for each publishing route." />
          <div className="overflow-x-auto">
            <table className="data-table min-w-[760px]">
              <thead>
                <tr>
                  <th scope="col">Setting</th>
                  <th scope="col">Environment variable</th>
                  <th scope="col">Status</th>
                  <th scope="col">Purpose</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <td className="font-medium whitespace-nowrap">{r.name}</td>
                    <td>{r.env}</td>
                    <td>
                      <StatusCell s={r.status} />
                    </td>
                    <td className="text-text-2">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <CardHeader title="Publishing routes" description={<>Set with <Env>DIRECT_PLATFORMS</Env>. Everything else uses Upload-Post.</>} />
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Platform</th>
                  <th scope="col">Route</th>
                  <th scope="col" className="text-right">
                    Direct accounts
                  </th>
                </tr>
              </thead>
              <tbody>
                {PLATFORMS.map((p) => {
                  const route = info?.routing[p.id];
                  const count = info?.connections.filter((c) => c.platform === p.id).length ?? 0;
                  return (
                    <tr key={p.id}>
                      <td>
                        <span className="flex items-center gap-2 font-medium">
                          <PlatformDot id={p.id} />
                          {p.label}
                        </span>
                      </td>
                      <td>{!info ? <Skeleton className="h-5 w-20" /> : route === "direct" ? <Badge tone="primary">Direct</Badge> : <Badge>Upload-Post</Badge>}</td>
                      <td className="text-right text-text-2 tabular-nums">{route === "direct" ? count : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader id="access" title="Dashboard access" />
              <dl className="divide-y divide-border text-[13px]">
                <div className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="text-text-2">Password protection</dt>
                  <dd>
                    {!me.data ? (
                      <Skeleton className="h-5 w-20" />
                    ) : me.data.protected ? (
                      <Badge tone="success">On</Badge>
                    ) : (
                      <Badge tone="warning">Off</Badge>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="text-text-2">Signed in as</dt>
                  <dd className="font-medium">{me.data ? (me.data.user ?? "No sign-in required") : "…"}</dd>
                </div>
              </dl>
              {me.data && !me.data.protected && (
                <div className="border-t border-border px-5 py-4">
                  <p className="flex gap-2 text-[13px] text-text-2">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-text-3" aria-hidden />
                    <span>
                      Anyone who can reach this URL can publish and spend your Upload-Post quota. Set <Env>DASHBOARD_PASSWORD</Env> (and optionally{" "}
                      <Env>DASHBOARD_USER</Env>) before deploying.
                    </span>
                  </p>
                </div>
              )}
            </Card>

            <Card>
              <CardHeader title="System" />
              <dl className="divide-y divide-border text-[13px]">
                <div className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="text-text-2">Data storage</dt>
                  <dd>
                    {health.loading && !health.data && !health.error ? (
                      <Skeleton className="h-5 w-20" />
                    ) : health.data?.ok ? (
                      <Badge tone="success" icon={<CheckCircle2 aria-hidden />}>
                        Writable
                      </Badge>
                    ) : (
                      <Badge tone="danger" icon={<XCircle aria-hidden />}>
                        Not writable
                      </Badge>
                    )}
                  </dd>
                </div>
                {health.error && <p className="px-5 py-3 text-xs text-danger">{health.error}</p>}
              </dl>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
