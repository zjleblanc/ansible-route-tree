/**
 * Scope group frame chrome from Red Hat brand palette.
 * @see https://www.redhat.com/en/about/brand/standards/color
 * Play purple matches nodeChrome Play.outline (#5e40be).
 * Include red matches nodeChrome Playbook.outline (#ee0000).
 */
export type ScopeFrameKind = "play" | "include" | "block" | "role";

export function scopeFrameClass(kind: ScopeFrameKind, includeDepth?: number): string {
  const base = "art-scope-group-node";
  if (kind === "play") return `${base} art-scope-group-node--play`;
  if (kind === "include") {
    const depth = Math.min(Math.max(includeDepth ?? 0, 0), 3);
    return `${base} art-scope-group-node--include art-scope-group-node--include-depth-${depth}`;
  }
  return base;
}

export function scopeFrameLabelColor(kind: ScopeFrameKind): string {
  if (kind === "play") return "#5e40be";
  if (kind === "include") return "#ee0000";
  return "#4d4d4d";
}
