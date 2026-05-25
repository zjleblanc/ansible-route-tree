import type { GraphNode } from "../types/routeGraph";

export function formatHosts(hosts: unknown): string {
  if (hosts == null) return "";
  if (typeof hosts === "string") return hosts;
  if (Array.isArray(hosts)) return hosts.map(String).join(", ");
  try {
    return JSON.stringify(hosts);
  } catch {
    return String(hosts);
  }
}

/** Label for play scope group frame (includes hosts). */
export function formatPlayGroupLabel(play: GraphNode): string {
  const hosts = formatHosts(play.metadata?.hosts ?? play.data?.hosts);
  const name = play.label || "play";
  return hosts ? `${name} · hosts: ${hosts}` : name;
}

/** One-line subtitle for graph nodes from API metadata. */
export function nodeMetadataSubtitle(n: GraphNode): string | undefined {
  const m = n.metadata;
  if (!m) return undefined;
  if (n.kind === "Play" && m.hosts != null) {
    const hosts = formatHosts(m.hosts);
    return hosts ? `hosts: ${hosts}` : undefined;
  }
  if (n.kind === "Task" && m.module != null && String(m.module).length > 0) {
    return String(m.module);
  }
  if (n.kind === "Include" || n.kind === "Role") {
    const tasksFile = n.data?.tasks_file;
    if (typeof tasksFile === "string" && tasksFile.length > 0) {
      return tasksFile;
    }
  }
  return undefined;
}
