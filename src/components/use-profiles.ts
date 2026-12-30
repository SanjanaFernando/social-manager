"use client";

import { useCallback, useEffect, useState } from "react";

export type SocialAccount = { handle?: string; display_name?: string; reauth_required?: boolean } | string | null;
export type Profile = { username: string; display_name?: string; social_accounts?: Record<string, SocialAccount> };

type ProfilesResponse = { profiles: Profile[]; plan?: string; limit?: number; defaultProfile: string | null };

const STORAGE_KEY = "smm.profile";

async function fetchProfiles(): Promise<ProfilesResponse> {
  const res = await fetch("/api/profiles");
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not load profiles");
  return data;
}

export function useProfiles() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selected, setSelectedState] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<{ plan?: string; limit?: number }>({});

  const apply = useCallback((data: ProfilesResponse) => {
    const list = data.profiles;
    setProfiles(list);
    setMeta({ plan: data.plan, limit: data.limit });
    setError(null);
    setSelectedState((cur) => {
      if (cur && list.some((p) => p.username === cur)) return cur;
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(STORAGE_KEY);
      } catch {}
      const pick = [stored, data.defaultProfile, list[0]?.username].find((u) => u && list.some((p) => p.username === u));
      return pick ?? "";
    });
  }, []);

  const fail = useCallback((e: unknown) => setError(e instanceof Error ? e.message : String(e)), []);

  useEffect(() => {
    let cancelled = false;
    fetchProfiles()
      .then((d) => !cancelled && apply(d))
      .catch((e) => !cancelled && fail(e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [apply, fail]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      apply(await fetchProfiles());
    } catch (e) {
      fail(e);
    } finally {
      setLoading(false);
    }
  }, [apply, fail]);

  const setSelected = (u: string) => {
    setSelectedState(u);
    try {
      localStorage.setItem(STORAGE_KEY, u);
    } catch {}
  };

  const current = profiles.find((p) => p.username === selected) ?? null;
  return { profiles, selected, setSelected, current, error, loading, reload, meta };
}

export function connectedAccount(profile: Profile | null, platform: string): SocialAccount | undefined {
  const acc = profile?.social_accounts?.[platform];
  return acc ? acc : undefined;
}

export function accountLabel(acc: SocialAccount | undefined) {
  if (!acc) return null;
  if (typeof acc === "string") return acc;
  return acc.handle || acc.display_name || "connected";
}
