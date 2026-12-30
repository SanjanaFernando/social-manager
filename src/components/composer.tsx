"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { PLATFORMS, detectMediaKind, platformInfo, unsupportedReason, type PlatformId } from "@/lib/platforms";
import { accountLabel, connectedAccount, useProfiles } from "./use-profiles";
import { useConnections } from "./use-connections";
import { TargetList, type PostView } from "./post-status";

type Named = { id: string; name: string };

export function Composer() {
  const { profiles, selected, setSelected, current, error: profileError, loading } = useProfiles();
  const { info } = useConnections();

  const [caption, setCaption] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [urlText, setUrlText] = useState("");
  const [platforms, setPlatforms] = useState<Set<PlatformId>>(new Set());
  const [overrides, setOverrides] = useState<Partial<Record<PlatformId, string>>>({});
  const [accounts, setAccounts] = useState<Partial<Record<PlatformId, string>>>({});
  const [activeTab, setActiveTab] = useState<PlatformId | null>(null);
  const [opts, setOpts] = useState({
    youtube_title: "",
    youtube_privacy: "public",
    tiktok_privacy: "PUBLIC_TO_EVERYONE",
    pinterest_board_id: "",
    pinterest_title: "",
    pinterest_link: "",
    facebook_page_id: "",
    linkedin_visibility: "PUBLIC",
    instagram_media_type: "",
    first_comment: "",
  });
  const [scheduleOn, setScheduleOn] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");

  const [boardsState, setBoardsState] = useState<{ profile: string; list: Named[] } | null>(null);
  const [pagesState, setPagesState] = useState<{ profile: string; list: Named[] } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<{ platform: PlatformId; reason: string }[]>([]);
  const [post, setPost] = useState<PostView | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const urls = useMemo(() => urlText.split(/\s+/).map((u) => u.trim()).filter(Boolean), [urlText]);
  const kind = detectMediaKind(files, urls);
  const previews = useMemo(() => files.map((f) => ({ file: f, src: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.src)), [previews]);

  const routeOf = (p: PlatformId) => info?.routing[p] ?? "upload-post";
  const directConns = (p: PlatformId) => info?.connections.filter((c) => c.platform === p) ?? [];
  const accountFor = (p: PlatformId) => {
    const list = directConns(p);
    return list.find((c) => c.id === accounts[p]) ?? list[0];
  };

  // Pinterest boards (always Upload-Post) / Facebook pages (only when Facebook goes through Upload-Post).
  const needBoards = !!selected && platforms.has("pinterest");
  const needPages = !!selected && platforms.has("facebook") && routeOf("facebook") === "upload-post";

  useEffect(() => {
    if (!needBoards) return;
    let cancelled = false;
    fetch(`/api/pinterest/boards?profile=${encodeURIComponent(selected)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const list: Named[] = d.boards ?? [];
        setBoardsState({ profile: selected, list });
        setOpts((o) => (list.some((b) => b.id === o.pinterest_board_id) ? o : { ...o, pinterest_board_id: list[0]?.id ?? "" }));
      })
      .catch(() => !cancelled && setBoardsState({ profile: selected, list: [] }));
    return () => {
      cancelled = true;
    };
  }, [needBoards, selected]);

  useEffect(() => {
    if (!needPages) return;
    let cancelled = false;
    fetch(`/api/facebook/pages?profile=${encodeURIComponent(selected)}`)
      .then((r) => r.json())
      .then((d) => !cancelled && setPagesState({ profile: selected, list: d.pages ?? [] }))
      .catch(() => !cancelled && setPagesState({ profile: selected, list: [] }));
    return () => {
      cancelled = true;
    };
  }, [needPages, selected]);

  const boards = boardsState?.profile === selected ? boardsState.list : null;
  const pages = pagesState?.profile === selected ? pagesState.list : null;

  useEffect(
    () => () => {
      if (pollRef.current) clearTimeout(pollRef.current);
    },
    [],
  );

  const togglePlatform = (id: PlatformId) =>
    setPlatforms((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const selectedList = PLATFORMS.filter((p) => platforms.has(p.id));
  const willPost = selectedList.filter((p) => !unsupportedReason(p.id, kind));
  const needsProfile = willPost.some((p) => routeOf(p.id) === "upload-post");
  const tab = activeTab && platforms.has(activeTab) ? activeTab : (selectedList[0]?.id ?? null);

  const problems: string[] = [];
  if (willPost.length === 0) {
    problems.push(selectedList.length ? `No selected platform supports a ${kind} post` : "Choose at least one platform");
  }
  if (needsProfile && !selected) problems.push("Choose an Upload-Post profile");
  for (const p of willPost) {
    const text = overrides[p.id] || caption;
    if (!text.trim()) problems.push(`${p.label}: caption is empty`);
    if (text.length > p.captionLimit) problems.push(`${p.label}: caption over ${p.captionLimit} characters`);
    if (routeOf(p.id) === "direct") {
      const acc = accountFor(p.id);
      if (!acc) problems.push(`${p.label}: connect an account on the Accounts page`);
      else if (acc.needsReconnect) problems.push(`${p.label}: ${acc.name} needs reconnecting`);
    }
  }
  if (kind === "video" && files.length + urls.length > 1) problems.push("A video post can only contain one video");
  if (willPost.some((p) => p.id === "youtube") && !opts.youtube_title.trim()) problems.push("YouTube: add a title");
  if (willPost.some((p) => p.id === "pinterest") && !opts.pinterest_board_id) problems.push("Pinterest: pick a board");
  if (willPost.some((p) => p.id === "instagram") && routeOf("instagram") === "direct" && files.length > 0 && info && !info.publicBaseUrl) {
    problems.push("Instagram (direct): set PUBLIC_BASE_URL or use media URLs instead of file uploads");
  }
  if (scheduleOn && !scheduledAt) problems.push("Pick a schedule time");

  async function poll(id: string) {
    try {
      const res = await fetch(`/api/posts/${id}`);
      if (res.ok) {
        const data: PostView = await res.json();
        setPost(data);
        const open = data.targets.some((t) => ["pending", "processing"].includes(t.status));
        if (!open) return;
      }
    } catch {}
    pollRef.current = setTimeout(() => poll(id), 5000);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (problems.length) return;
    setSubmitting(true);
    setSubmitError(null);
    setPost(null);
    setSkipped([]);
    if (pollRef.current) clearTimeout(pollRef.current);

    const fd = new FormData();
    if (needsProfile) fd.append("profile", selected);
    fd.append("caption", caption);
    for (const p of willPost) {
      fd.append("platforms", p.id);
      const o = overrides[p.id];
      if (o) fd.append(`caption_${p.id}`, o);
      const acc = routeOf(p.id) === "direct" ? accountFor(p.id) : undefined;
      if (acc) fd.append(`account_${p.id}`, acc.id);
    }
    for (const f of files) fd.append("media", f, f.name);
    for (const u of urls) fd.append("mediaUrl", u);
    for (const [k, v] of Object.entries(opts)) if (v) fd.append(k, v);
    if (scheduleOn && scheduledAt) {
      fd.append("scheduledAt", new Date(scheduledAt).toISOString());
      fd.append("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    }

    try {
      const res = await fetch("/api/publish", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Publish failed (${res.status})`);
      setSkipped(data.skipped ?? []);
      poll(data.postId);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function retry() {
    if (!post) return;
    await fetch(`/api/posts/${post.id}/retry`, { method: "POST" });
    poll(post.id);
  }

  function reset() {
    setCaption("");
    setFiles([]);
    setUrlText("");
    setOverrides({});
    setOpts((o) => ({ ...o, youtube_title: "", pinterest_title: "", pinterest_link: "", first_comment: "" }));
    setScheduleOn(false);
    setScheduledAt("");
    setPost(null);
    setSkipped([]);
  }

  const setOpt = (k: keyof typeof opts) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setOpts((o) => ({ ...o, [k]: e.target.value }));

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        {/* Content */}
        <section className="card space-y-4">
          <div>
            <label className="label" htmlFor="caption">Post text</label>
            <textarea
              id="caption"
              className="input min-h-40 resize-y"
              placeholder="Write once. Adjust per platform below if needed."
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted">{caption.length} characters</p>
          </div>

          <div>
            <span className="label">Media</span>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted hover:border-accent">
              <span>Click to add images (up to 10) or one video</span>
              <input
                type="file"
                multiple
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const added = Array.from(e.target.files ?? []);
                  setFiles((f) => [...f, ...added]);
                  e.target.value = "";
                }}
              />
            </label>
            {previews.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-3">
                {previews.map((p, i) => (
                  <div key={p.src} className="relative h-24 w-24 overflow-hidden rounded-lg border border-border bg-background">
                    {p.file.type.startsWith("video/") ? (
                      <video src={p.src} className="h-full w-full object-cover" muted />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.src} alt="" className="h-full w-full object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => setFiles((f) => f.filter((_, j) => j !== i))}
                      className="absolute right-1 top-1 rounded bg-black/60 px-1.5 text-xs text-white"
                      aria-label="Remove"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-muted">Or use public media URLs (better for large videos)</summary>
              <textarea
                className="input mt-2 min-h-16"
                placeholder="https://cdn.example.com/video.mp4 (one per line)"
                value={urlText}
                onChange={(e) => setUrlText(e.target.value)}
              />
            </details>
            <p className="mt-2 text-xs text-muted">
              Post type: <strong className="text-foreground">{kind}</strong>
              {kind === "text" && ". Only LinkedIn and Facebook accept text-only posts."}
              {kind === "photo" && ". YouTube needs a video."}
            </p>
          </div>
        </section>

        {/* Platforms */}
        <section className="card space-y-4">
          <div className="flex items-center justify-between">
            <span className="label mb-0">Platforms</span>
            <Link href="/accounts" className="text-xs text-accent">Manage accounts</Link>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PLATFORMS.map((p) => {
              const on = platforms.has(p.id);
              const reason = unsupportedReason(p.id, kind);
              const route = routeOf(p.id);
              const direct = route === "direct" ? accountFor(p.id) : undefined;
              const upAcc = route === "upload-post" ? connectedAccount(current, p.id) : undefined;
              const label = direct ? direct.name : upAcc ? accountLabel(upAcc) : null;
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => togglePlatform(p.id)}
                  className={`flex flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left text-sm transition ${
                    on ? "border-accent ring-1 ring-accent" : "border-border hover:border-muted"
                  }`}
                >
                  <span className="flex w-full items-center gap-2 font-medium">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
                    {p.label}
                    <span className="ml-auto rounded bg-background px-1.5 py-0.5 text-[10px] font-normal uppercase tracking-wide text-muted">
                      {route === "direct" ? "Direct" : "Upload-Post"}
                    </span>
                  </span>
                  <span className={`truncate text-xs ${label ? "text-muted" : "text-amber-600"}`}>{label ?? "not connected"}</span>
                  {on && reason && <span className="text-xs text-red-600">Skipped: {reason}</span>}
                </button>
              );
            })}
          </div>

          {needsProfile && (
            <div className="border-t border-border pt-4">
              <label className="label" htmlFor="profile">Upload-Post profile</label>
              <select id="profile" className="input" value={selected} onChange={(e) => setSelected(e.target.value)} disabled={loading}>
                {profiles.length === 0 && <option value="">{loading ? "Loading…" : "No profiles yet"}</option>}
                {profiles.map((p) => (
                  <option key={p.username} value={p.username}>
                    {p.display_name || p.username}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-muted">
                Used for {willPost.filter((p) => routeOf(p.id) === "upload-post").map((p) => p.label).join(", ")}.
              </p>
              {profileError && <p className="mt-2 text-xs text-red-600">{profileError}</p>}
            </div>
          )}
        </section>

        {/* Per-platform */}
        {selectedList.length > 0 && (
          <section className="card">
            <div className="mb-4 flex flex-wrap gap-1 border-b border-border">
              {selectedList.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setActiveTab(p.id)}
                  className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === p.id ? "border-accent font-medium" : "border-transparent text-muted"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {tab && (
              <PlatformPanel
                id={tab}
                caption={caption}
                override={overrides[tab] ?? ""}
                setOverride={(v) => setOverrides((o) => ({ ...o, [tab]: v }))}
              >
                {routeOf(tab) === "direct" && (
                  <div>
                    <label className="label">Post as</label>
                    {directConns(tab).length === 0 ? (
                      <p className="text-sm text-amber-600">
                        No {platformInfo(tab).label} account connected. <Link href="/accounts" className="text-accent">Connect one</Link>.
                      </p>
                    ) : (
                      <select
                        className="input"
                        value={accountFor(tab)?.id ?? ""}
                        onChange={(e) => setAccounts((a) => ({ ...a, [tab]: e.target.value }))}
                      >
                        {directConns(tab).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {c.needsReconnect ? " (reconnect needed)" : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
                {tab === "youtube" && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="label">Video title (required)</label>
                      <input className="input" maxLength={100} value={opts.youtube_title} onChange={setOpt("youtube_title")} />
                    </div>
                    <div>
                      <label className="label">Visibility</label>
                      <select className="input" value={opts.youtube_privacy} onChange={setOpt("youtube_privacy")}>
                        <option value="public">Public</option>
                        <option value="unlisted">Unlisted</option>
                        <option value="private">Private</option>
                      </select>
                    </div>
                  </div>
                )}
                {tab === "tiktok" && (
                  <div>
                    <label className="label">Who can view</label>
                    <select className="input" value={opts.tiktok_privacy} onChange={setOpt("tiktok_privacy")}>
                      <option value="PUBLIC_TO_EVERYONE">Everyone</option>
                      <option value="FOLLOWER_OF_CREATOR">Followers</option>
                      <option value="MUTUAL_FOLLOW_FRIENDS">Friends</option>
                      <option value="SELF_ONLY">Only me</option>
                    </select>
                  </div>
                )}
                {tab === "pinterest" && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label">Board (required)</label>
                      <select className="input" value={opts.pinterest_board_id} onChange={setOpt("pinterest_board_id")}>
                        {!selected && <option value="">Choose an Upload-Post profile first</option>}
                        {selected && boards === null && <option value="">Loading boards…</option>}
                        {boards?.length === 0 && <option value="">No boards found</option>}
                        {boards?.map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label">Pin title</label>
                      <input className="input" maxLength={100} value={opts.pinterest_title} onChange={setOpt("pinterest_title")} placeholder="Defaults to start of caption" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="label">Destination link</label>
                      <input className="input" type="url" value={opts.pinterest_link} onChange={setOpt("pinterest_link")} placeholder="https://" />
                    </div>
                  </div>
                )}
                {tab === "facebook" && routeOf("facebook") === "upload-post" && (
                  <div>
                    <label className="label">Page</label>
                    <select className="input" value={opts.facebook_page_id} onChange={setOpt("facebook_page_id")}>
                      <option value="">Default page</option>
                      {pages?.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                {tab === "linkedin" && (
                  <div>
                    <label className="label">Visibility</label>
                    <select className="input" value={opts.linkedin_visibility} onChange={setOpt("linkedin_visibility")}>
                      <option value="PUBLIC">Public</option>
                      <option value="CONNECTIONS">Connections only</option>
                    </select>
                  </div>
                )}
                {tab === "instagram" && (
                  <div>
                    <label className="label">Format</label>
                    <select className="input" value={opts.instagram_media_type} onChange={setOpt("instagram_media_type")}>
                      <option value="">{kind === "video" ? "Reel" : files.length + urls.length > 1 ? "Carousel" : "Feed post"}</option>
                      <option value="STORIES">Story</option>
                    </select>
                  </div>
                )}
              </PlatformPanel>
            )}
          </section>
        )}
      </div>

      {/* Sidebar */}
      <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
        <section className="card space-y-4">
          <div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={scheduleOn} onChange={(e) => setScheduleOn(e.target.checked)} />
              Schedule for later
            </label>
            {scheduleOn && (
              <input type="datetime-local" className="input mt-2" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            )}
          </div>
          {needsProfile && (
            <div>
              <label className="label">First comment (Upload-Post platforms)</label>
              <input className="input" value={opts.first_comment} onChange={setOpt("first_comment")} />
            </div>
          )}

          <div className="text-sm">
            <p className="text-muted">Will post to {willPost.length ? willPost.map((p) => p.label).join(", ") : "nothing yet"}</p>
            {problems.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-amber-700 dark:text-amber-400">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
          </div>

          <button type="submit" className="btn-primary w-full" disabled={submitting || problems.length > 0}>
            {submitting ? "Sending…" : scheduleOn ? "Schedule post" : "Publish now"}
          </button>
          {submitError && <p className="text-sm text-red-600">{submitError}</p>}
        </section>

        {post && (
          <section className="card space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <strong>{post.scheduledAt ? `Scheduled for ${new Date(post.scheduledAt).toLocaleString()}` : "Publishing"}</strong>
              <button type="button" className="text-xs text-accent" onClick={reset}>New post</button>
            </div>
            {skipped.length > 0 && (
              <p className="text-xs text-muted">
                Skipped: {skipped.map((s) => `${platformInfo(s.platform).label} (${s.reason})`).join(", ")}
              </p>
            )}
            <TargetList post={post} />
            {post.targets.some((t) => t.via === "direct" && t.status === "failed") && (
              <button type="button" className="btn-ghost w-full" onClick={retry}>Retry failed</button>
            )}
          </section>
        )}
      </aside>
    </form>
  );
}

function PlatformPanel({
  id,
  caption,
  override,
  setOverride,
  children,
}: {
  id: PlatformId;
  caption: string;
  override: string;
  setOverride: (v: string) => void;
  children?: React.ReactNode;
}) {
  const info = platformInfo(id);
  const text = override || caption;
  const over = text.length > info.captionLimit;
  return (
    <div className="space-y-4">
      {children}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="label mb-0">{info.label} caption</span>
          <span className={`text-xs ${over ? "text-red-600" : "text-muted"}`}>
            {text.length}/{info.captionLimit}
          </span>
        </div>
        <textarea
          className="input min-h-24 resize-y"
          placeholder={caption || "Uses the main post text"}
          value={override}
          onChange={(e) => setOverride(e.target.value)}
        />
        <p className="mt-1 text-xs text-muted">Leave empty to use the main post text.</p>
      </div>
    </div>
  );
}
