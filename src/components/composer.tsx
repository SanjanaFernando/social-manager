"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { PLATFORMS, detectMediaKind, platformInfo, unsupportedReason, type PlatformId } from "@/lib/platforms";
import { accountLabel, connectedAccount, useProfiles } from "./use-profiles";
import { useConnections } from "./use-connections";
import { TargetList, type PostView } from "./post-status";
import { revalidatePrefix } from "./use-api";
import { Alert, Badge, Card, CardHeader, PlatformDot, PlatformTag } from "./ui";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  Send,
  UploadCloud,
  Video,
  X,
} from "lucide-react";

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
      revalidatePrefix("/api/stats");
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

  const [dragging, setDragging] = useState(false);
  const addFiles = (list: FileList | null) => {
    const added = Array.from(list ?? []).filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/"));
    if (added.length) setFiles((f) => [...f, ...added]);
  };

  return (
    <form onSubmit={submit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        {/* Content */}
        <Card>
          <CardHeader title="Content" description="The main text and media. You can adjust the caption per platform below." />
          <div className="space-y-5 p-5">
            <div>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <label className="label mb-0" htmlFor="caption">
                  Post text
                </label>
                <span className="text-xs text-text-3 tabular-nums">{caption.length.toLocaleString()} characters</span>
              </div>
              <textarea
                id="caption"
                className="textarea min-h-40 resize-y"
                placeholder="Write your post…"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
              />
            </div>

            <div>
              <span className="label">Media</span>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  addFiles(e.dataTransfer.files);
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center transition-colors duration-150 focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/20 ${
                  dragging ? "border-primary bg-primary-tint" : "border-border-strong bg-subtle hover:border-primary hover:bg-primary-tint"
                }`}
              >
                <UploadCloud className="mb-1 h-5 w-5 text-text-3" aria-hidden />
                <span className="text-[13px]">
                  <span className="font-medium text-primary-ink">Click to upload</span> or drag and drop
                </span>
                <span className="text-xs text-text-3">Up to 10 images, or one video</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  className="sr-only"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>

              {previews.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {previews.map((p, i) => (
                    <li key={p.src} className="group relative h-20 w-20 overflow-hidden rounded-lg border border-border bg-subtle" title={p.file.name}>
                      {p.file.type.startsWith("video/") ? (
                        <video src={p.src} className="h-full w-full object-cover" muted />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.src} alt={p.file.name} className="h-full w-full object-cover" />
                      )}
                      {p.file.type.startsWith("video/") && (
                        <span className="absolute bottom-1 left-1 rounded bg-text/70 px-1 text-[10px] font-medium text-white">Video</span>
                      )}
                      <button
                        type="button"
                        onClick={() => setFiles((f) => f.filter((_, j) => j !== i))}
                        className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-md bg-surface/90 text-text-2 shadow-sm transition-colors duration-150 hover:bg-surface hover:text-danger"
                        aria-label={`Remove ${p.file.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <details className="group mt-3">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[13px] text-text-2 hover:text-text [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="h-4 w-4 transition-transform duration-150 group-open:rotate-90" aria-hidden />
                  Use public media URLs instead (better for large videos)
                </summary>
                <label htmlFor="media-urls" className="sr-only">
                  Media URLs
                </label>
                <textarea
                  id="media-urls"
                  className="textarea mt-2 min-h-16 font-mono text-xs"
                  placeholder="https://cdn.example.com/video.mp4 (one per line)"
                  value={urlText}
                  onChange={(e) => setUrlText(e.target.value)}
                />
              </details>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4 text-[13px] text-text-2">
              <span>Post type</span>
              <Badge tone="primary" icon={kind === "video" ? <Video aria-hidden /> : kind === "photo" ? <ImageIcon aria-hidden /> : <FileText aria-hidden />}>
                {kind === "photo" ? "Image" : kind === "video" ? "Video" : "Text only"}
              </Badge>
              <span className="text-xs text-text-3">
                {kind === "text" && "Only LinkedIn and Facebook accept text-only posts."}
                {kind === "photo" && "YouTube needs a video."}
              </span>
            </div>
          </div>
        </Card>

        {/* Platforms */}
        <Card>
          <CardHeader
            title="Platforms"
            description="Choose where this post goes."
            actions={
              <Link href="/accounts" className="btn-ghost btn-sm">
                Manage accounts
              </Link>
            }
          />
          <div className="p-5">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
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
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => togglePlatform(p.id)}
                    className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 ${
                      on ? "border-primary bg-primary-tint" : "border-border bg-surface hover:border-border-strong hover:bg-subtle"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors duration-150 ${
                        on ? "border-primary bg-primary text-text" : "border-border-strong bg-surface"
                      }`}
                    >
                      {on && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[13px] font-medium">
                        <PlatformDot id={p.id} />
                        {p.label}
                        <span className="ml-auto text-[11px] font-normal text-text-3">{route === "direct" ? "Direct" : "Upload-Post"}</span>
                      </span>
                      <span className={`mt-0.5 block truncate text-xs ${label ? "text-text-3" : "text-warning"}`}>{label ?? "Not connected"}</span>
                      {on && reason && <span className="mt-0.5 block text-xs text-danger">Skipped: {reason}</span>}
                    </span>
                  </button>
                );
              })}
            </div>

            {needsProfile && (
              <div className="mt-5 grid gap-3 border-t border-border pt-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-start">
                <div>
                  <label className="label" htmlFor="profile">
                    Upload-Post profile
                  </label>
                  <select id="profile" className="select" value={selected} onChange={(e) => setSelected(e.target.value)} disabled={loading}>
                    {profiles.length === 0 && <option value="">{loading ? "Loading…" : "No profiles yet"}</option>}
                    {profiles.map((p) => (
                      <option key={p.username} value={p.username}>
                        {p.display_name || p.username}
                      </option>
                    ))}
                  </select>
                  {profileError && <p className="field-error">{profileError}</p>}
                </div>
                <p className="text-xs text-text-3 sm:pt-7">
                  Used for {willPost.filter((p) => routeOf(p.id) === "upload-post").map((p) => p.label).join(", ")}.
                </p>
              </div>
            )}
          </div>
        </Card>

        {/* Per-platform */}
        {selectedList.length > 0 && (
          <Card>
            <CardHeader title="Platform settings" description="Options and caption overrides for each selected platform." />
            <div role="tablist" aria-label="Platform settings" className="flex gap-1 overflow-x-auto border-b border-border px-3">
              {selectedList.map((p) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === p.id}
                  key={p.id}
                  onClick={() => setActiveTab(p.id)}
                  className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] transition-colors duration-150 ${
                    tab === p.id ? "border-primary font-medium text-text" : "border-transparent text-text-2 hover:text-text"
                  }`}
                >
                  <PlatformDot id={p.id} />
                  {p.label}
                </button>
              ))}
            </div>
            {tab && (
              <div key={tab} role="tabpanel" aria-label={`${platformInfo(tab).label} settings`} className="fade-in p-5">
                <PlatformPanel
                  id={tab}
                  caption={caption}
                  override={overrides[tab] ?? ""}
                  setOverride={(v) => setOverrides((o) => ({ ...o, [tab]: v }))}
                >
                  {routeOf(tab) === "direct" && (
                    <div>
                      <label className="label" htmlFor="post-as">
                        Post as
                      </label>
                      {directConns(tab).length === 0 ? (
                        <p className="text-[13px] text-warning">
                          No {platformInfo(tab).label} account connected.{" "}
                          <Link href="/accounts" className="link">
                            Connect one
                          </Link>
                        </p>
                      ) : (
                        <select
                          id="post-as"
                          className="select"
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
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="label" htmlFor="yt-title">
                          Video title <span className="text-danger">*</span>
                        </label>
                        <input id="yt-title" className="input" maxLength={100} value={opts.youtube_title} onChange={setOpt("youtube_title")} aria-required />
                      </div>
                      <div>
                        <label className="label" htmlFor="yt-privacy">
                          Visibility
                        </label>
                        <select id="yt-privacy" className="select" value={opts.youtube_privacy} onChange={setOpt("youtube_privacy")}>
                          <option value="public">Public</option>
                          <option value="unlisted">Unlisted</option>
                          <option value="private">Private</option>
                        </select>
                      </div>
                    </div>
                  )}
                  {tab === "tiktok" && (
                    <div className="sm:max-w-xs">
                      <label className="label" htmlFor="tt-privacy">
                        Who can view
                      </label>
                      <select id="tt-privacy" className="select" value={opts.tiktok_privacy} onChange={setOpt("tiktok_privacy")}>
                        <option value="PUBLIC_TO_EVERYONE">Everyone</option>
                        <option value="FOLLOWER_OF_CREATOR">Followers</option>
                        <option value="MUTUAL_FOLLOW_FRIENDS">Friends</option>
                        <option value="SELF_ONLY">Only me</option>
                      </select>
                    </div>
                  )}
                  {tab === "pinterest" && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="label" htmlFor="pin-board">
                          Board <span className="text-danger">*</span>
                        </label>
                        <select id="pin-board" className="select" value={opts.pinterest_board_id} onChange={setOpt("pinterest_board_id")} aria-required>
                          {!selected && <option value="">Choose an Upload-Post profile first</option>}
                          {selected && boards === null && <option value="">Loading boards…</option>}
                          {boards?.length === 0 && <option value="">No boards found</option>}
                          {boards?.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="label" htmlFor="pin-title">
                          Pin title
                        </label>
                        <input
                          id="pin-title"
                          className="input"
                          maxLength={100}
                          value={opts.pinterest_title}
                          onChange={setOpt("pinterest_title")}
                          placeholder="Defaults to start of caption"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="label" htmlFor="pin-link">
                          Destination link
                        </label>
                        <input id="pin-link" className="input" type="url" value={opts.pinterest_link} onChange={setOpt("pinterest_link")} placeholder="https://" />
                      </div>
                    </div>
                  )}
                  {tab === "facebook" && routeOf("facebook") === "upload-post" && (
                    <div className="sm:max-w-xs">
                      <label className="label" htmlFor="fb-page">
                        Page
                      </label>
                      <select id="fb-page" className="select" value={opts.facebook_page_id} onChange={setOpt("facebook_page_id")}>
                        <option value="">Default page</option>
                        {pages?.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {tab === "linkedin" && (
                    <div className="sm:max-w-xs">
                      <label className="label" htmlFor="li-visibility">
                        Visibility
                      </label>
                      <select id="li-visibility" className="select" value={opts.linkedin_visibility} onChange={setOpt("linkedin_visibility")}>
                        <option value="PUBLIC">Public</option>
                        <option value="CONNECTIONS">Connections only</option>
                      </select>
                    </div>
                  )}
                  {tab === "instagram" && (
                    <div className="sm:max-w-xs">
                      <label className="label" htmlFor="ig-format">
                        Format
                      </label>
                      <select id="ig-format" className="select" value={opts.instagram_media_type} onChange={setOpt("instagram_media_type")}>
                        <option value="">{kind === "video" ? "Reel" : files.length + urls.length > 1 ? "Carousel" : "Feed post"}</option>
                        <option value="STORIES">Story</option>
                      </select>
                    </div>
                  )}
                </PlatformPanel>
              </div>
            )}
          </Card>
        )}
      </div>

      {/* Sidebar */}
      <aside className="space-y-6 lg:sticky lg:top-20">
        <Card>
          <CardHeader title="Publish" />
          <div className="space-y-4 p-5">
            <div>
              <p className="text-xs font-medium text-text-3">Destinations</p>
              {willPost.length ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {willPost.map((p) => (
                    <li key={p.id}>
                      <PlatformTag id={p.id} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[13px] text-text-3">No platforms selected</p>
              )}
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <Switch checked={scheduleOn} onChange={setScheduleOn} label="Schedule for later" />
              {scheduleOn && (
                <div className="fade-in">
                  <label htmlFor="scheduled-at" className="sr-only">
                    Publish at
                  </label>
                  <input id="scheduled-at" type="datetime-local" className="input" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
                  <p className="hint">Time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
                </div>
              )}
            </div>

            {needsProfile && (
              <div className="border-t border-border pt-4">
                <label className="label" htmlFor="first-comment">
                  First comment <span className="font-normal text-text-3">(optional)</span>
                </label>
                <input id="first-comment" className="input" value={opts.first_comment} onChange={setOpt("first_comment")} />
                <p className="hint">Added on Upload-Post platforms.</p>
              </div>
            )}

            <div className="border-t border-border pt-4">
              {problems.length > 0 ? (
                <>
                  <p className="text-xs font-medium text-text-3">Before you can publish</p>
                  <ul className="mt-2 space-y-1.5">
                    {problems.map((p) => (
                      <li key={p} className="flex gap-2 text-[13px] text-text-2">
                        <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                        {p}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="flex items-center gap-2 text-[13px] font-medium text-success">
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  Ready to {scheduleOn ? "schedule" : "publish"}
                </p>
              )}
            </div>

            <button type="submit" className="btn-primary w-full" disabled={submitting || problems.length > 0}>
              {submitting ? <Loader2 className="animate-spin" /> : scheduleOn ? <CalendarClock /> : <Send />}
              {submitting ? "Sending…" : scheduleOn ? "Schedule post" : "Publish now"}
            </button>
            {submitError && <Alert tone="danger">{submitError}</Alert>}
          </div>
        </Card>

        {post && (
          <Card className="fade-in">
            <CardHeader
              title={post.scheduledAt ? "Scheduled" : "Publishing status"}
              description={post.scheduledAt ? new Date(post.scheduledAt).toLocaleString() : "Updates every few seconds"}
              actions={
                <button type="button" className="btn-ghost btn-sm" onClick={reset}>
                  <Plus />
                  New post
                </button>
              }
            />
            <div className="space-y-3 p-5" aria-live="polite">
              {skipped.length > 0 && (
                <p className="text-xs text-text-3">Skipped: {skipped.map((s) => `${platformInfo(s.platform).label} (${s.reason})`).join(", ")}</p>
              )}
              <TargetList post={post} />
              {post.targets.some((t) => t.via === "direct" && t.status === "failed") && (
                <button type="button" className="btn-secondary w-full" onClick={retry}>
                  <RotateCcw />
                  Retry failed
                </button>
              )}
              <Link href={`/history?post=${post.id}`} className="link inline-block text-[13px]">
                View in post history
              </Link>
            </div>
          </Card>
        )}
      </aside>
    </form>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 text-[13px] font-medium">
      {label}
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-5 w-9 rounded-full bg-border-strong transition-colors duration-150 peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary" />
        <span className="pointer-events-none absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 peer-checked:translate-x-4" />
      </span>
    </label>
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
  const ratio = text.length / info.captionLimit;
  const over = ratio > 1;
  return (
    <div className="space-y-5">
      {children}
      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <label htmlFor={`caption-${id}`} className="label mb-0">
            {info.label} caption
          </label>
          <span className={`text-xs tabular-nums ${over ? "font-medium text-danger" : "text-text-3"}`}>
            {text.length.toLocaleString()} / {info.captionLimit.toLocaleString()}
          </span>
        </div>
        <textarea
          id={`caption-${id}`}
          className="textarea min-h-24 resize-y"
          placeholder={caption || "Uses the main post text"}
          value={override}
          onChange={(e) => setOverride(e.target.value)}
          aria-invalid={over || undefined}
        />
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-subtle ring-1 ring-border ring-inset" aria-hidden>
          <div
            className="h-full rounded-full transition-[width,background-color] duration-200"
            style={{ width: `${Math.min(100, ratio * 100)}%`, background: over ? "var(--danger)" : ratio > 0.9 ? "var(--bronze)" : "var(--primary)" }}
          />
        </div>
        <p className={over ? "field-error" : "hint"}>{over ? `${(text.length - info.captionLimit).toLocaleString()} characters over the ${info.label} limit.` : "Leave empty to use the main post text."}</p>
      </div>
    </div>
  );
}
