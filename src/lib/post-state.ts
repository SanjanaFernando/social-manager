// Shared (client + server): one overall state for a post, derived from its per-platform targets.

export type TargetStatusLike = { status: "scheduled" | "pending" | "processing" | "success" | "failed" | "skipped" };

export type PostState = "scheduled" | "publishing" | "published" | "partial" | "failed" | "skipped";

export function postState(targets: TargetStatusLike[]): PostState {
  const s = targets.map((t) => t.status);
  if (s.includes("scheduled")) return "scheduled";
  if (s.includes("pending") || s.includes("processing")) return "publishing";
  const ok = s.filter((x) => x === "success").length;
  const bad = s.filter((x) => x === "failed").length;
  if (bad && ok) return "partial";
  if (bad) return "failed";
  if (ok) return "published";
  return "skipped";
}

/** Filter values offered in the post history table. */
export const STATE_FILTERS = ["published", "failed", "publishing", "scheduled"] as const;
export type StateFilter = (typeof STATE_FILTERS)[number];

export function matchesStateFilter(state: PostState, filter: StateFilter) {
  if (filter === "failed") return state === "failed" || state === "partial";
  return state === filter;
}
