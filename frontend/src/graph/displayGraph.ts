import type { GraphEdge, GraphNode, RouteGraph } from "../types/routeGraph";

export const CONDITIONAL_TASK_ROLE = "conditionalTask";
export const CONDITIONAL_INCLUDE_ROLE = "conditionalInclude";

export function isConditionalTaskNode(n: GraphNode): boolean {
  return n.data?.displayRole === CONDITIONAL_TASK_ROLE;
}

export function isConditionalIncludeNode(n: GraphNode): boolean {
  return n.data?.displayRole === CONDITIONAL_INCLUDE_ROLE;
}

export function isConditionalBranchNode(n: GraphNode): boolean {
  return isConditionalTaskNode(n) || isConditionalIncludeNode(n);
}

export function conditionalTaskForkId(n: GraphNode): string | null {
  if (!isConditionalTaskNode(n)) return null;
  const id = n.data?.forkId;
  return typeof id === "string" ? id : null;
}

export function conditionalIncludeForkId(n: GraphNode): string | null {
  if (!isConditionalIncludeNode(n)) return null;
  const id = n.data?.forkId;
  return typeof id === "string" ? id : null;
}

export function conditionalBranchForkId(n: GraphNode): string | null {
  if (isConditionalTaskNode(n) || isConditionalIncludeNode(n)) {
    const id = n.data?.forkId;
    return typeof id === "string" ? id : null;
  }
  return null;
}

function outgoingMap(g: RouteGraph): Map<string, GraphEdge[]> {
  const outgoing = new Map<string, GraphEdge[]>();
  for (const n of g.nodes) outgoing.set(n.id, []);
  for (const e of g.edges) {
    if (!outgoing.has(e.source)) outgoing.set(e.source, []);
    outgoing.get(e.source)!.push(e);
  }
  return outgoing;
}

/**
 * Merges Fork → on_true → Task into one conditional task display node (task id retained).
 */
export function collapseConditionalForks(g: RouteGraph): RouteGraph {
  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const outgoing = outgoingMap(g);

  const forkToTask = new Map<string, string>();
  for (const fork of g.nodes) {
    if (fork.kind !== "Fork") continue;
    const trueEdge = (outgoing.get(fork.id) ?? []).find((e) => e.kind === "on_true");
    if (!trueEdge) continue;
    const task = nodeById.get(trueEdge.target);
    if (!task || task.kind !== "Task") continue;
    forkToTask.set(fork.id, task.id);
  }

  if (forkToTask.size === 0) return g;

  const removeForkIds = new Set(forkToTask.keys());
  const combinedIds = new Set(forkToTask.values());

  const newNodes: GraphNode[] = g.nodes
    .filter((n) => !removeForkIds.has(n.id))
    .map((n) => {
      if (!combinedIds.has(n.id)) return n;
      const forkId = [...forkToTask.entries()].find(([, tid]) => tid === n.id)?.[0];
      const fork = forkId ? nodeById.get(forkId) : undefined;
      return {
        ...n,
        data: {
          ...n.data,
          displayRole: CONDITIONAL_TASK_ROLE,
          forkId: fork?.id,
          when: fork?.data?.when ?? n.data?.when,
        },
      };
    });

  const seen = new Set<string>();
  const newEdges: GraphEdge[] = [];

  for (const e of g.edges) {
    if (removeForkIds.has(e.source) && removeForkIds.has(e.target)) continue;

    let source = e.source;
    let target = e.target;
    let kind = e.kind;
    let label = e.label;

    if (removeForkIds.has(e.source)) {
      const taskId = forkToTask.get(e.source)!;
      if (e.kind === "on_true") continue;
      if (e.kind === "on_false") continue;
      source = taskId;
      kind = "next";
      label = null;
    }

    if (removeForkIds.has(e.target)) {
      const taskId = forkToTask.get(e.target)!;
      if (e.kind === "next") {
        target = taskId;
      } else {
        continue;
      }
    }

    const key = `${source}\0${target}\0${kind}\0${label ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    newEdges.push({ ...e, source, target, kind, label });
  }

  return { ...g, nodes: newNodes, edges: newEdges };
}

/**
 * Merges Fork → on_true → Include into one conditional include display node (include id retained).
 */
export function collapseConditionalIncludes(g: RouteGraph): RouteGraph {
  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const outgoing = outgoingMap(g);

  const forkToInclude = new Map<string, string>();
  for (const fork of g.nodes) {
    if (fork.kind !== "Fork") continue;
    const trueEdge = (outgoing.get(fork.id) ?? []).find((e) => e.kind === "on_true");
    if (!trueEdge) continue;
    const inc = nodeById.get(trueEdge.target);
    if (!inc || inc.kind !== "Include") continue;
    forkToInclude.set(fork.id, inc.id);
  }

  if (forkToInclude.size === 0) return g;

  const removeForkIds = new Set(forkToInclude.keys());
  const combinedIds = new Set(forkToInclude.values());

  const newNodes: GraphNode[] = g.nodes
    .filter((n) => !removeForkIds.has(n.id))
    .map((n) => {
      if (!combinedIds.has(n.id)) return n;
      const forkId = [...forkToInclude.entries()].find(([, iid]) => iid === n.id)?.[0];
      const fork = forkId ? nodeById.get(forkId) : undefined;
      return {
        ...n,
        data: {
          ...n.data,
          displayRole: CONDITIONAL_INCLUDE_ROLE,
          forkId: fork?.id,
          when: fork?.data?.when ?? n.data?.when,
        },
      };
    });

  const seen = new Set<string>();
  const newEdges: GraphEdge[] = [];

  for (const e of g.edges) {
    if (removeForkIds.has(e.source) && removeForkIds.has(e.target)) continue;

    let source = e.source;
    let target = e.target;
    let kind = e.kind;
    let label = e.label;

    if (removeForkIds.has(e.source)) {
      const includeId = forkToInclude.get(e.source)!;
      if (e.kind === "on_true") continue;
      source = includeId;
      if (e.kind !== "on_false") {
        kind = "next";
        label = null;
      }
    }

    if (removeForkIds.has(e.target)) {
      const includeId = forkToInclude.get(e.target)!;
      if (e.kind === "next") {
        target = includeId;
      } else {
        continue;
      }
    }

    const key = `${source}\0${target}\0${kind}\0${label ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    newEdges.push({ ...e, source, target, kind, label });
  }

  return { ...g, nodes: newNodes, edges: newEdges };
}

/** Removes Playbook nodes and edges into/out of Play (disconnects plays). */
export function stripPlaybookAndInterPlayEdges(g: RouteGraph): RouteGraph {
  const playbookIds = new Set(g.nodes.filter((n) => n.kind === "Playbook").map((n) => n.id));
  const playIds = new Set(g.nodes.filter((n) => n.kind === "Play").map((n) => n.id));

  const newEdges = g.edges.filter((e) => {
    if (playbookIds.has(e.source) || playbookIds.has(e.target)) return false;
    if (playIds.has(e.target)) return false;
    if (playIds.has(e.source)) return false;
    return true;
  });

  return {
    ...g,
    nodes: g.nodes.filter((n) => n.kind !== "Playbook"),
    edges: newEdges,
  };
}

export type FilterDisplayOptions = {
  showGroupFrames: boolean;
};

/** Hides Playbook always; hides Play when group frames are shown. */
export function filterDisplayNodes(g: RouteGraph, { showGroupFrames }: FilterDisplayOptions): RouteGraph {
  return {
    ...g,
    nodes: g.nodes.filter((n) => {
      if (n.kind === "Playbook") return false;
      if (showGroupFrames && n.kind === "Play") return false;
      return true;
    }),
  };
}

/** Full display pipeline after synthetic merge collapse. */
export function prepareDisplayGraph(g: RouteGraph, options: FilterDisplayOptions): RouteGraph {
  let out = collapseConditionalForks(g);
  out = collapseConditionalIncludes(out);
  out = stripPlaybookAndInterPlayEdges(out);
  out = filterDisplayNodes(out, options);
  return out;
}
