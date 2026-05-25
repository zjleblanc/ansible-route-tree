import type { BranchChoice, GraphNode } from "../types/routeGraph";
import { conditionalBranchForkId, isConditionalIncludeNode } from "./displayGraph";

/** Include ids whose conditional branch is on_false, plus nested child includes. */
export function skippedIncludeIds(
  nodes: GraphNode[],
  choices: Record<string, BranchChoice>,
): Set<string> {
  const skipped = new Set<string>();

  for (const n of nodes) {
    if (!isConditionalIncludeNode(n)) continue;
    const forkId = conditionalBranchForkId(n);
    const branch = forkId ? (choices[forkId] ?? "on_true") : "on_true";
    if (branch === "on_false") skipped.add(n.id);
  }

  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const n of nodes) {
      if (n.kind !== "Include") continue;
      const parent = n.metadata?.parent_include_id;
      if (typeof parent === "string" && skipped.has(parent) && !skipped.has(n.id)) {
        skipped.add(n.id);
        expanded = true;
      }
    }
  }

  return skipped;
}

export function nodeUnderSkippedInclude(n: GraphNode, skipped: Set<string>): boolean {
  if (n.kind === "Include" && skipped.has(n.id)) return true;
  const gid = n.metadata?.group_id;
  return typeof gid === "string" && skipped.has(gid);
}
