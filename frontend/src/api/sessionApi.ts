import type { ForkEval, PlaybookInfo, RouteGraph } from "../types/routeGraph";

export type AnalyzePayload = {
  git_url: string;
  ref?: string;
  username?: string;
  password?: string;
};

export async function analyzeRepository(payload: AnalyzePayload): Promise<{
  session_id: string;
  playbooks: PlaybookInfo[];
}> {
  const r = await fetch("/sessions/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new Error((j as { detail?: string }).detail || r.statusText);
  }
  return r.json();
}

export async function fetchRouteGraph(sessionId: string, playbook: string): Promise<RouteGraph> {
  const r = await fetch(`/sessions/${sessionId}/graph?playbook=${encodeURIComponent(playbook)}`);
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function simulateRouteGraph(
  sessionId: string,
  playbook: string,
  env: Record<string, string>,
  extra_vars: Record<string, unknown>,
): Promise<{ forks: ForkEval[] }> {
  const r = await fetch(`/sessions/${sessionId}/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playbook, env, extra_vars }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
