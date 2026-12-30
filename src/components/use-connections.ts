"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlatformId } from "@/lib/platforms";

export type DirectConnection = {
  id: string;
  platform: "facebook" | "instagram" | "linkedin";
  name: string;
  picture?: string;
  expiresAt: number | null;
  expiresInDays: number | null;
  needsReconnect: boolean;
  meta: Record<string, string>;
  connectedAt: string;
};

export type ConnectionsInfo = {
  routing: Record<PlatformId, "direct" | "upload-post">;
  directCapable: PlatformId[];
  configured: { meta: boolean; linkedin: boolean; uploadPost: boolean; tokenKey: boolean };
  publicBaseUrl: boolean;
  connections: DirectConnection[];
};

async function fetchInfo(): Promise<ConnectionsInfo> {
  const res = await fetch("/api/connections");
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not load connections");
  return data;
}

export function useConnections() {
  const [info, setInfo] = useState<ConnectionsInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchInfo()
      .then((d) => !cancelled && setInfo(d))
      .catch((e) => !cancelled && setError(String(e.message ?? e)));
    return () => {
      cancelled = true;
    };
  }, []);

  const reload = useCallback(async () => {
    try {
      setInfo(await fetchInfo());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  return { info, error, reload };
}
