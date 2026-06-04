import type { PathViewMode } from "../graph/activePath";
import type { GraphLayoutDensity } from "../graph/layoutSpacing";
import type { BranchChoice, ForkEval, RouteGraph } from "../types/routeGraph";

const REPO_KEY = "ansible-route-tree.repo.v1";
const SNAPSHOTS_KEY = "ansible-route-tree.snapshots.v1";
const LAYOUT_DENSITY_KEY = "ansible-route-tree.layout-density.v1";

export type PersistedRepoConfig = {
  v: 1;
  gitUrl: string;
  gitRef: string;
  username: string;
};

export type SavedRouteSnapshot = {
  id: string;
  name: string;
  savedAt: string;
  gitUrl: string;
  gitRef: string;
  playbookPath: string;
  graph: RouteGraph;
  branchChoices: Record<string, BranchChoice>;
  pathViewMode?: PathViewMode;
  envJson: string;
  extraJson: string;
  forkHints: ForkEval[] | null;
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (raw == null || raw === "") return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadPersistedRepo(): PersistedRepoConfig | null {
  const parsed = safeParse<unknown>(localStorage.getItem(REPO_KEY), null);
  if (!parsed || typeof parsed !== "object") return null;
  const o = parsed as Record<string, unknown>;
  if (o.v !== 1) return null;
  return {
    v: 1,
    gitUrl: typeof o.gitUrl === "string" ? o.gitUrl : "",
    gitRef: typeof o.gitRef === "string" ? o.gitRef : "main",
    username: typeof o.username === "string" ? o.username : "",
  };
}

export function persistRepo(config: Omit<PersistedRepoConfig, "v">): void {
  const payload: PersistedRepoConfig = { v: 1, ...config };
  localStorage.setItem(REPO_KEY, JSON.stringify(payload));
}

export function clearPersistedRepo(): void {
  localStorage.removeItem(REPO_KEY);
}

export function loadGraphLayoutDensity(): GraphLayoutDensity {
  const raw = localStorage.getItem(LAYOUT_DENSITY_KEY);
  return raw === "compact" ? "compact" : "comfortable";
}

export function persistGraphLayoutDensity(density: GraphLayoutDensity): void {
  localStorage.setItem(LAYOUT_DENSITY_KEY, density);
}

export function listSavedRouteSnapshots(): SavedRouteSnapshot[] {
  const parsed = safeParse<unknown>(localStorage.getItem(SNAPSHOTS_KEY), null);
  if (!Array.isArray(parsed)) return [];
  const out: SavedRouteSnapshot[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    if (typeof s.id !== "string" || typeof s.name !== "string") continue;
    if (typeof s.graph !== "object" || s.graph === null) continue;
    out.push({
      id: s.id,
      name: s.name,
      savedAt: typeof s.savedAt === "string" ? s.savedAt : "",
      gitUrl: typeof s.gitUrl === "string" ? s.gitUrl : "",
      gitRef: typeof s.gitRef === "string" ? s.gitRef : "main",
      playbookPath: typeof s.playbookPath === "string" ? s.playbookPath : "",
      graph: s.graph as RouteGraph,
      branchChoices:
        s.branchChoices && typeof s.branchChoices === "object" && !Array.isArray(s.branchChoices)
          ? (s.branchChoices as Record<string, BranchChoice>)
          : {},
      pathViewMode: s.pathViewMode === "active" ? "active" : "all",
      envJson: typeof s.envJson === "string" ? s.envJson : "{}",
      extraJson: typeof s.extraJson === "string" ? s.extraJson : "{}",
      forkHints: Array.isArray(s.forkHints) ? (s.forkHints as ForkEval[]) : null,
    });
  }
  return out;
}

function writeSnapshots(snapshots: SavedRouteSnapshot[]): void {
  localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(snapshots));
}

export type NewRouteSnapshotInput = {
  name: string;
  gitUrl: string;
  gitRef: string;
  playbookPath: string;
  graph: RouteGraph;
  branchChoices: Record<string, BranchChoice>;
  pathViewMode: PathViewMode;
  envJson: string;
  extraJson: string;
  forkHints: ForkEval[] | null;
};

export function saveRouteSnapshot(input: NewRouteSnapshotInput): SavedRouteSnapshot {
  const id = globalThis.crypto?.randomUUID?.() ?? `snap-${Date.now()}`;
  const savedAt = new Date().toISOString();
  const full: SavedRouteSnapshot = {
    ...input,
    id,
    savedAt,
  };
  const list = listSavedRouteSnapshots();
  writeSnapshots([...list, full]);
  return full;
}

export function deleteRouteSnapshot(id: string): void {
  writeSnapshots(listSavedRouteSnapshots().filter((s) => s.id !== id));
}
