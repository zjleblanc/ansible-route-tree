/**
 * Short label for git remotes (e.g. `org/ansible-repo` from a GitHub URL).
 * Used in loading copy; falls back to a trimmed raw string if parsing fails.
 */
export function repoDisplayLabel(gitUrl: string): string {
  const t = gitUrl.trim();
  if (!t) return "this repository";
  let normalized = t;
  const ssh = /^git@([^:]+):(.+)$/.exec(t);
  if (ssh) normalized = `https://${ssh[1]}/${ssh[2]}`;
  try {
    const u = new URL(normalized);
    const path = u.pathname.replace(/\/$/, "").replace(/\.git$/i, "");
    const parts = path.split("/").filter(Boolean);
    if (parts.length >= 2) return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
    if (parts.length === 1) return parts[0]!;
    return u.hostname || t;
  } catch {
    return t.length > 48 ? `${t.slice(0, 45)}…` : t;
  }
}

/** Playbook path for UI copy; truncates very long paths while keeping the basename. */
export function playbookDisplayLabel(playbookPath: string, maxLen = 56): string {
  const p = playbookPath.trim();
  if (!p) return "playbook";
  if (p.length <= maxLen) return p;
  const parts = p.split(/[/\\]/);
  const base = parts[parts.length - 1] || p;
  const prefix = `…/${base}`;
  if (prefix.length <= maxLen) return prefix;
  return `${p.slice(0, maxLen - 1)}…`;
}
