// Tiny JSON-file database (.data/db.json) for direct connections and the post log.
// Good for a single self-hosted instance. For serverless hosting, swap this module for a real DB.
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { MediaKind, PlatformId } from "./platforms";
import type { DirectPlatform, Route } from "./config";
import { matchesStateFilter, postState, type StateFilter } from "./post-state";

export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(process.cwd(), ".data"));
const DB_FILE = path.join(DATA_DIR, "db.json");
const MAX_POSTS = 1000;

export type Connection = {
  id: string;
  platform: DirectPlatform;
  externalId: string; // FB page id / IG user id / LinkedIn member id
  name: string;
  picture?: string;
  token: string; // encrypted
  expiresAt?: number | null; // ms epoch
  needsReconnect?: boolean;
  meta?: Record<string, string>;
  connectedAt: string;
};

export type TargetStatus = "scheduled" | "pending" | "processing" | "success" | "failed" | "skipped";

export type Target = {
  platform: PlatformId;
  via: Route;
  connectionId?: string;
  accountName?: string;
  status: TargetStatus;
  url?: string;
  error?: string;
  updatedAt: string;
};

export type StoredMedia = { name: string; type: string; size: number; file?: string; url?: string };

export type PostRecord = {
  id: string;
  createdAt: string;
  scheduledAt: string | null;
  kind: MediaKind;
  caption: string;
  captions: Partial<Record<PlatformId, string>>;
  options: Record<string, string>;
  media: StoredMedia[];
  uploadPost?: { profile: string; request_id?: string | null; job_id?: string | null };
  targets: Target[];
};

type DB = { connections: Connection[]; posts: PostRecord[] };

const g = globalThis as unknown as { __smmDbLock?: Promise<unknown> };

async function load(): Promise<DB> {
  try {
    const d = JSON.parse(await fs.readFile(DB_FILE, "utf8"));
    return { connections: d.connections ?? [], posts: d.posts ?? [] };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { connections: [], posts: [] };
    throw e;
  }
}

async function save(db: DB) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DB_FILE}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2));
  await fs.rename(tmp, DB_FILE);
}

/** Serialises all DB access in this process. `write` persists any changes `fn` made. */
function withDb<T>(fn: (db: DB) => T | Promise<T>, write: boolean): Promise<T> {
  const run = async () => {
    const db = await load();
    const result = await fn(db);
    if (write) await save(db);
    return result;
  };
  const p = (g.__smmDbLock ?? Promise.resolve()).then(run, run);
  g.__smmDbLock = p.catch(() => {});
  return p;
}

const clone = <T>(v: T): T => structuredClone(v);
const now = () => new Date().toISOString();

// ---- Connections ----

export const listConnections = () => withDb((db) => clone(db.connections), false);

export const getConnection = (id: string) =>
  withDb((db) => clone(db.connections.find((c) => c.id === id) ?? null), false);

export function upsertConnection(input: Omit<Connection, "id" | "connectedAt">) {
  return withDb((db) => {
    const existing = db.connections.find((c) => c.platform === input.platform && c.externalId === input.externalId);
    if (existing) {
      Object.assign(existing, input, { needsReconnect: false, connectedAt: now() });
      return clone(existing);
    }
    const c: Connection = { ...input, id: randomUUID(), connectedAt: now() };
    db.connections.push(c);
    return clone(c);
  }, true);
}

export const deleteConnection = (id: string) =>
  withDb((db) => {
    const before = db.connections.length;
    db.connections = db.connections.filter((c) => c.id !== id);
    return db.connections.length !== before;
  }, true);

export const flagReconnect = (id: string) =>
  withDb((db) => {
    const c = db.connections.find((x) => x.id === id);
    if (c) c.needsReconnect = true;
  }, true);

// ---- Posts ----

export function createPost(input: Omit<PostRecord, "id" | "createdAt">) {
  return withDb((db) => {
    const post: PostRecord = { ...input, id: randomUUID(), createdAt: now() };
    db.posts.unshift(post);
    if (db.posts.length > MAX_POSTS) db.posts.length = MAX_POSTS;
    return clone(post);
  }, true);
}

export const getPost = (id: string) => withDb((db) => clone(db.posts.find((p) => p.id === id) ?? null), false);

export type PostFilter = {
  q?: string;
  state?: StateFilter;
  platform?: PlatformId;
  order?: "newest" | "oldest";
};

function matchesFilter(p: PostRecord, f: PostFilter) {
  if (f.platform && !p.targets.some((t) => t.platform === f.platform)) return false;
  if (f.state && !matchesStateFilter(postState(p.targets), f.state)) return false;
  if (f.q) {
    const needle = f.q.toLowerCase();
    const hay = [p.caption, ...Object.values(p.captions), ...p.targets.map((t) => t.accountName ?? "")].join("\n").toLowerCase();
    if (!hay.includes(needle)) return false;
  }
  return true;
}

export const listPosts = (offset: number, limit: number, filter: PostFilter = {}) =>
  withDb((db) => {
    let list = db.posts.filter((p) => matchesFilter(p, filter));
    if (filter.order === "oldest") list = list.slice().reverse();
    return { total: list.length, posts: clone(list.slice(offset, offset + limit)) };
  }, false);

export const allPosts = () => withDb((db) => clone(db.posts), false);

/** Mutate a post under the lock. Return value of fn is passed through. */
export function updatePost<T>(id: string, fn: (post: PostRecord) => T) {
  return withDb((db) => {
    const post = db.posts.find((p) => p.id === id);
    if (!post) throw new Error(`Post ${id} not found`);
    return clone(fn(post));
  }, true);
}

export function updateTarget(id: string, index: number, patch: Partial<Target>) {
  return updatePost(id, (post) => {
    Object.assign(post.targets[index], patch, { updatedAt: now() });
  });
}

/** Move due scheduled direct targets to pending; returns ids of affected posts. */
export function claimDuePosts() {
  return withDb((db) => {
    const t = Date.now();
    const ids: string[] = [];
    for (const p of db.posts) {
      if (!p.scheduledAt || new Date(p.scheduledAt).getTime() > t) continue;
      let hit = false;
      for (const target of p.targets) {
        if (target.via === "direct" && target.status === "scheduled") {
          target.status = "pending";
          target.updatedAt = now();
          hit = true;
        }
      }
      if (hit) ids.push(p.id);
    }
    return ids;
  }, true);
}
