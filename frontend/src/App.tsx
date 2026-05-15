import {
  Alert,
  AlertActionCloseButton,
  AlertGroup,
  AlertVariant,
  Button,
  Card,
  CardBody,
  Drawer,
  DrawerActions,
  DrawerCloseButton,
  DrawerContent,
  DrawerContentBody,
  DrawerHead,
  DrawerPanelBody,
  DrawerPanelContent,
  Form,
  FormGroup,
  FormSelect,
  FormSelectOption,
  Page,
  PageSection,
  Spinner,
  TextArea,
  TextInput,
  Title,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
} from "@patternfly/react-core";
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useMemo, useState } from "react";
import logoImage from "./assets/ansible_route_tree_helmet.png";

type PlaybookInfo = { path: string; name: string };

type GraphNode = {
  id: string;
  kind: string;
  label: string;
  data: Record<string, unknown>;
};

type GraphEdge = {
  id: string;
  source: string;
  target: string;
  kind: string;
  label?: string | null;
};

type RouteGraph = {
  schema_version: number;
  playbook_path: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  warnings: string[];
  collections: Array<{
    fqcn_prefix: string;
    namespace: string;
    name: string;
    source: string;
    path?: string | null;
    warning?: string | null;
  }>;
};

type ForkEval = {
  fork_node_id: string;
  when_expression: string | null;
  result: boolean | null;
  reason: string | null;
};

/** Horizontal step between execution layers (playbook order, left → right). */
const LAYER_GAP_X = 320;
/** Vertical space between play lanes (preamble + one band per `Play` in YAML order). */
const PLAY_ROW_GAP = 300;
/** Vertical offset when multiple nodes share the same layer within one play lane. */
const WITHIN_PLAY_STACK_Y = 80;
/** Default node bounds for React Flow / MiniMap before DOM measure. */
const NODE_DIM = { fork: { width: 260, height: 168 }, art: { width: 200, height: 72 } } as const;

/** Active edge / primary accent for React Flow (matches app primary teal). */
const PRIMARY_ACCENT = "#37a3a3";

/**
 * Node chrome from Red Hat brand palette (core, secondary, information).
 * @see https://www.redhat.com/en/about/brand/standards/color
 */
function nodeChromeForKind(kind: string): { outline: string; minimap: string } {
  const t: Record<string, { outline: string; minimap: string }> = {
    Playbook: { outline: "#ee0000", minimap: "#fbc5c5" }, // red-50 / red-20
    Play: { outline: "#5e40be", minimap: "#d0c5f4" }, // purple-50 / purple-20
    Task: { outline: "#0066cc", minimap: "#e0f0ff" }, // interaction-blue-50 / -10
    Fork: { outline: "#b98412", minimap: "#fff4cc" }, // yellow-50 / yellow-10 (branch / warning)
    Block: { outline: "#37a3a3", minimap: "#daf2f2" }, // teal-50 / teal-10
    Rescue: { outline: "#f0561d", minimap: "#ffe3d9" }, // danger-orange-50 / -10
    Always: { outline: "#f5921b", minimap: "#ffe8cc" }, // orange-40 / orange-10
    Role: { outline: "#63993d", minimap: "#e9f7df" }, // success-green-50 / -10
    Include: { outline: "#4394e5", minimap: "#b9dafc" }, // interaction-blue-40 / -20
    ImportPlaybook: { outline: "#876fd4", minimap: "#ece6ff" }, // purple-40 / purple-10
    TasksFile: { outline: "#147878", minimap: "#b9e5e5" }, // teal-60 / teal-20
    Unknown: { outline: "#707070", minimap: "#e0e0e0" }, // gray-50 / gray-20
  };
  return t[kind] ?? t.Unknown!;
}

/**
 * Longest-path horizontal layers from the Playbook root, plus one vertical lane per play:
 * band 0 = preamble (playbook / imports before the first hosts play); band n matches the
 * n-th `Play` in YAML order. Handles are left/right so straight edges read as a timeline.
 */
function layoutNodes(g: RouteGraph): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  if (g.nodes.length === 0) return pos;

  const ids = new Set(g.nodes.map((n) => n.id));
  const outgoing = new Map<string, GraphEdge[]>();
  const incoming = new Map<string, GraphEdge[]>();
  for (const n of g.nodes) {
    outgoing.set(n.id, []);
    incoming.set(n.id, []);
  }
  for (const e of g.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) continue;
    outgoing.get(e.source)!.push(e);
    incoming.get(e.target)!.push(e);
  }

  const root =
    g.nodes.find((n) => n.kind === "Playbook")?.id ??
    g.nodes.find((n) => (incoming.get(n.id) ?? []).length === 0)?.id ??
    g.nodes[0]!.id;

  const reachable = new Set<string>();
  const stack = [root];
  while (stack.length) {
    const id = stack.pop()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const e of outgoing.get(id) ?? []) stack.push(e.target);
  }

  const layer = new Map<string, number>();
  for (const id of reachable) layer.set(id, 0);
  layer.set(root, 0);

  const indeg = new Map<string, number>();
  for (const id of reachable) {
    let c = 0;
    for (const e of incoming.get(id) ?? []) if (reachable.has(e.source)) c += 1;
    indeg.set(id, c);
  }

  const queue: string[] = [];
  for (const id of reachable) if ((indeg.get(id) ?? 0) === 0) queue.push(id);
  const topo: string[] = [];
  while (queue.length) {
    const v = queue.shift()!;
    topo.push(v);
    for (const e of outgoing.get(v) ?? []) {
      if (!reachable.has(e.target)) continue;
      const next = (indeg.get(e.target) ?? 0) - 1;
      indeg.set(e.target, next);
      if (next === 0) queue.push(e.target);
    }
  }

  for (const v of topo) {
    let L = 0;
    for (const e of incoming.get(v) ?? []) {
      if (!reachable.has(e.source)) continue;
      L = Math.max(L, (layer.get(e.source) ?? 0) + 1);
    }
    layer.set(v, L);
  }

  let maxL = 0;
  for (const v of topo) maxL = Math.max(maxL, layer.get(v) ?? 0);

  const seenTopo = new Set(topo);
  let extra = 0;
  for (const id of reachable) {
    if (!seenTopo.has(id)) {
      extra += 1;
      layer.set(id, maxL + extra);
    }
  }
  for (const id of reachable) maxL = Math.max(maxL, layer.get(id) ?? 0);

  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const orderedPlayIds = g.nodes.filter((n) => n.kind === "Play").map((n) => n.id);
  const playOrdinal = new Map(orderedPlayIds.map((id, i) => [id, i]));

  const playBand = new Map<string, number>();
  for (const id of reachable) playBand.set(id, 0);

  for (const v of topo) {
    const n = nodeById.get(v);
    if (n?.kind === "Play") {
      playBand.set(v, playOrdinal.get(v) ?? 0);
    } else {
      let b = 0;
      for (const e of incoming.get(v) ?? []) {
        if (!reachable.has(e.source)) continue;
        b = Math.max(b, playBand.get(e.source) ?? 0);
      }
      playBand.set(v, b);
    }
  }

  for (const id of reachable) {
    if (seenTopo.has(id)) continue;
    let b = 0;
    for (const e of incoming.get(id) ?? []) {
      if (!reachable.has(e.source)) continue;
      b = Math.max(b, playBand.get(e.source) ?? 0);
    }
    playBand.set(id, b);
  }

  const orderIndex = new Map<string, number>();
  g.nodes.forEach((n, i) => orderIndex.set(n.id, i));

  const byBandLayer = new Map<string, string[]>();
  for (const id of reachable) {
    const B = playBand.get(id) ?? 0;
    const L = layer.get(id) ?? 0;
    const key = `${B},${L}`;
    const arr = byBandLayer.get(key) ?? [];
    arr.push(id);
    byBandLayer.set(key, arr);
  }
  for (const [, arr] of byBandLayer) {
    arr.sort((a, b) => (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0));
  }

  for (const [key, arr] of byBandLayer) {
    const [bStr, lStr] = key.split(",");
    const B = Number(bStr);
    const L = Number(lStr);
    arr.forEach((id, slot) => {
      pos.set(id, {
        x: L * LAYER_GAP_X,
        y: B * PLAY_ROW_GAP + slot * WITHIN_PLAY_STACK_Y,
      });
    });
  }

  const orphans = g.nodes.filter((n) => !reachable.has(n.id));
  orphans.forEach((n, i) => {
    pos.set(n.id, { x: (maxL + 1) * LAYER_GAP_X + i * 40, y: i * WITHIN_PLAY_STACK_Y });
  });

  return pos;
}

const handleCenter = { top: "50%" } as const;

function ForkNode({ data }: NodeProps) {
  const active = (data.activeBranch as string) || "on_true";
  const onPick = data.onPick as (k: string) => void;
  const outline = String(data.outlineColor ?? "#b98412");
  return (
    <div
      className="art-fork-node"
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minWidth: 220,
        padding: 10,
        borderRadius: 4,
        border: `2px solid ${outline}`,
        background: "#fff",
        boxSizing: "border-box",
      }}
    >
      <Handle type="target" position={Position.Left} style={handleCenter} />
      <div
        style={{
          marginBottom: 10,
          padding: "8px 10px",
          borderRadius: 4,
          border: "1px solid #4d4d4d",
          background: "#f2f2f2",
          fontSize: 12,
          color: "#1f1f1f",
          lineHeight: 1.35,
          wordBreak: "break-word",
        }}
      >
        <span style={{ display: "block", fontSize: 10, fontWeight: 600, color: "#4d4d4d", marginBottom: 4 }}>
          when
        </span>
        {String(data.whenExpr || "—")}
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "stretch" }}>
        <Button
          size="sm"
          variant={active === "on_true" ? "primary" : "secondary"}
          onClick={() => onPick("on_true")}
          style={{ flex: 1 }}
        >
          True
        </Button>
        <Button
          size="sm"
          variant={active === "on_false" ? "primary" : "secondary"}
          onClick={() => onPick("on_false")}
          style={{ flex: 1 }}
        >
          False
        </Button>
      </div>
      <Handle type="source" position={Position.Right} id="on_true" style={handleCenter} />
      <Handle type="source" position={Position.Right} id="on_false" style={handleCenter} />
    </div>
  );
}

function ArtDefault({ data }: NodeProps) {
  const outline = String(data.outlineColor ?? "#707070");
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        padding: 10,
        borderRadius: 4,
        border: `2px solid ${outline}`,
        minWidth: 140,
        background: "#fff",
        boxSizing: "border-box",
      }}
    >
      <Handle type="target" position={Position.Left} style={handleCenter} />
      <small style={{ flex: 1, lineHeight: 1.3 }}>{String(data.label)}</small>
      <Handle type="source" position={Position.Right} style={handleCenter} />
    </div>
  );
}

const nodeTypes = { fork: ForkNode, art: ArtDefault };

function buildFlowElements(
  g: RouteGraph,
  branchChoices: Record<string, "on_true" | "on_false">,
  setBranchChoice: (id: string, k: "on_true" | "on_false") => void,
): { nodes: Node[]; edges: Edge[] } {
  const pos = layoutNodes(g);
  const nodes: Node[] = g.nodes.map((n) => {
    const chrome = nodeChromeForKind(n.kind);
    const base = {
      id: n.id,
      position: pos.get(n.id) || { x: 0, y: 0 },
      data: {
        label: `${n.kind}: ${n.label}`,
        kind: n.kind,
        raw: n.data,
        outlineColor: chrome.outline,
        minimapFill: chrome.minimap,
        whenExpr: n.kind === "Fork" ? n.data.when : undefined,
        activeBranch: branchChoices[n.id] || "on_true",
        onPick: (k: string) => setBranchChoice(n.id, k as "on_true" | "on_false"),
      },
    };
    if (n.kind === "Fork") {
      return {
        ...base,
        type: "fork",
        ...NODE_DIM.fork,
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      };
    }
    return {
      ...base,
      type: "art",
      ...NODE_DIM.art,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    };
  });

  const edges: Edge[] = g.edges.map((e) => {
    const isForkOut = e.kind === "on_true" || e.kind === "on_false";
    const forkId = isForkOut ? e.source : null;
    const chosen = forkId ? branchChoices[forkId] || "on_true" : null;
    const inactive = isForkOut && chosen && e.kind !== chosen;
    return {
      id: e.id,
      type: "straight",
      source: e.source,
      target: e.target,
      label: e.label || e.kind,
      animated: !inactive,
      style: {
        stroke: inactive ? "#c7c7c7" : PRIMARY_ACCENT,
        strokeWidth: inactive ? 1 : 2,
        opacity: inactive ? 0.35 : 1,
      },
      sourceHandle: e.kind === "on_true" || e.kind === "on_false" ? e.kind : undefined,
    };
  });

  return { nodes, edges };
}

function InnerApp() {
  const [gitUrl, setGitUrl] = useState("");
  const [gitRef, setGitRef] = useState("main");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [playbooks, setPlaybooks] = useState<PlaybookInfo[]>([]);
  const [playbook, setPlaybook] = useState("");
  const [graph, setGraph] = useState<RouteGraph | null>(null);
  const [alerts, setAlerts] = useState<{ title: string; variant: AlertVariant }[]>([]);
  const [loadingPhase, setLoadingPhase] = useState<null | "analyze" | "graph" | "simulate">(null);
  const loading = loadingPhase !== null;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [branchChoices, setBranchChoices] = useState<Record<string, "on_true" | "on_false">>({});
  const [envJson, setEnvJson] = useState("{}");
  const [extraJson, setExtraJson] = useState("{}");
  const [forkHints, setForkHints] = useState<ForkEval[] | null>(null);

  const pushAlert = useCallback((title: string, variant: AlertVariant = AlertVariant.danger) => {
    setAlerts((a) => [...a, { title, variant }]);
  }, []);

  const setBranchChoice = useCallback((id: string, k: "on_true" | "on_false") => {
    setBranchChoices((prev) => ({ ...prev, [id]: k }));
  }, []);

  const { nodes, edges } = useMemo(() => {
    if (!graph) return { nodes: [] as Node[], edges: [] as Edge[] };
    return buildFlowElements(graph, branchChoices, setBranchChoice);
  }, [graph, branchChoices, setBranchChoice]);

  const analyze = async () => {
    setLoadingPhase("analyze");
    setForkHints(null);
    try {
      const r = await fetch("/sessions/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          git_url: gitUrl,
          ref: gitRef || undefined,
          username: username || undefined,
          password: password || undefined,
        }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error((j as { detail?: string }).detail || r.statusText);
      }
      const data = (await r.json()) as { session_id: string; playbooks: PlaybookInfo[] };
      setSessionId(data.session_id);
      setPlaybooks(data.playbooks);
      setPlaybook(data.playbooks[0]?.path || "");
      setGraph(null);
      pushAlert("Repository analyzed — choose a playbook and load the route graph.", AlertVariant.success);
    } catch (e) {
      pushAlert(String(e));
    } finally {
      setLoadingPhase(null);
    }
  };

  const loadGraph = async () => {
    if (!sessionId || !playbook) return;
    setLoadingPhase("graph");
    setForkHints(null);
    try {
      const r = await fetch(`/sessions/${sessionId}/graph?playbook=${encodeURIComponent(playbook)}`);
      if (!r.ok) throw new Error(await r.text());
      const g = (await r.json()) as RouteGraph;
      setGraph(g);
      setBranchChoices({});
    } catch (e) {
      pushAlert(String(e));
    } finally {
      setLoadingPhase(null);
    }
  };

  const runSimulate = async () => {
    if (!sessionId || !playbook) return;
    setLoadingPhase("simulate");
    try {
      let env: Record<string, string> = {};
      let extra: Record<string, unknown> = {};
      try {
        env = JSON.parse(envJson || "{}") as Record<string, string>;
        extra = JSON.parse(extraJson || "{}") as Record<string, unknown>;
      } catch {
        throw new Error("Invalid JSON in environment or extra vars");
      }
      const r = await fetch(`/sessions/${sessionId}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playbook, env, extra_vars: extra }),
      });
      if (!r.ok) throw new Error(await r.text());
      const data = (await r.json()) as { forks: ForkEval[] };
      setForkHints(data.forks);
    } catch (e) {
      pushAlert(String(e));
    } finally {
      setLoadingPhase(null);
    }
  };

  return (
    <Page sidebar={null} isContentFilled className="art-app-page">
      <PageSection style={{ background: "#151515", color: "#fff" }} stickyOnBreakpoint={{ default: "top" }}>
        <Toolbar id="masthead-toolbar" ouiaId="masthead-toolbar" className="art-masthead-toolbar">
          <ToolbarContent>
            <ToolbarItem>
              <div className="art-masthead">
                <img src={logoImage} alt="" className="art-masthead-logo" />
                <Title headingLevel="h1" className="art-masthead-title">
                  Ansible Route Tree
                </Title>
              </div>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>
      </PageSection>

      <PageSection isWidthLimited={false}>
        <AlertGroup isToast isLiveRegion>
          {alerts.map((a, i) => (
            <Alert
              key={i}
              variant={a.variant}
              title={a.title}
              isLiveRegion
              actionClose={<AlertActionCloseButton onClose={() => setAlerts((x) => x.filter((_, j) => j !== i))} />}
            />
          ))}
        </AlertGroup>

        <Card>
          <CardBody>
            <Form>
              <FormGroup label="Git URL" fieldId="git-url" isRequired>
                <TextInput
                  id="git-url"
                  value={gitUrl}
                  onChange={(_e, v) => setGitUrl(v)}
                  placeholder="https://github.com/org/ansible-repo.git"
                />
              </FormGroup>
              <FormGroup label="Ref (branch / tag)" fieldId="ref">
                <TextInput id="ref" value={gitRef} onChange={(_e, v) => setGitRef(v)} />
              </FormGroup>
              <FormGroup label="Username (optional)" fieldId="user">
                <TextInput id="user" value={username} onChange={(_e, v) => setUsername(v)} />
              </FormGroup>
              <FormGroup label="Password / token (optional)" fieldId="pass">
                <TextInput
                  id="pass"
                  type="password"
                  value={password}
                  onChange={(_e, v) => setPassword(v)}
                />
              </FormGroup>
              <Toolbar>
                <ToolbarContent>
                  <ToolbarItem>
                    <Button variant="primary" onClick={analyze} isDisabled={loading || !gitUrl}>
                      Analyze repository
                    </Button>
                  </ToolbarItem>
                  <ToolbarItem>
                    {playbooks.length > 0 ? (
                      <FormSelect
                        id="playbook-select"
                        className="art-playbook-select"
                        value={playbook}
                        onChange={(_e, value) => setPlaybook(value)}
                        aria-label="Playbook path"
                      >
                        {playbooks.map((p) => (
                          <FormSelectOption key={p.path} value={p.path} label={p.path} />
                        ))}
                      </FormSelect>
                    ) : (
                      <TextInput
                        type="text"
                        value={playbook}
                        onChange={(_e, v) => setPlaybook(v)}
                        placeholder="playbook path"
                        aria-label="Playbook path"
                      />
                    )}
                  </ToolbarItem>
                  <ToolbarItem>
                    <Button onClick={loadGraph} isDisabled={loading || !sessionId || !playbook}>
                      Load route graph
                    </Button>
                  </ToolbarItem>
                </ToolbarContent>
              </Toolbar>
              {(loadingPhase === "analyze" || loadingPhase === "simulate") && (
                <div className="art-form-loading" role="status" aria-live="polite">
                  <Spinner size="md" aria-label="Loading" />
                  <span>
                    {loadingPhase === "analyze"
                      ? "Analyzing repository…"
                      : "Evaluating fork expressions…"}
                  </span>
                </div>
              )}
              {playbooks.length > 0 && (
                <p style={{ marginTop: 8, fontSize: 12 }}>
                  {playbooks.length} playbook{playbooks.length === 1 ? "" : "s"} discovered — choose one above.
                </p>
              )}
            </Form>
          </CardBody>
        </Card>
      </PageSection>

      <PageSection isFilled isWidthLimited={false} className="art-app-section-grow">
        <div className="art-main-grid">
          <div className="art-graph-host" style={{ border: "1px solid #d2d2d2", borderRadius: 4 }}>
            {graph ? (
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                fitView
                fitViewOptions={{ padding: 0.12, minZoom: 0.04, maxZoom: 1.25 }}
                minZoom={0.02}
                maxZoom={1.5}
                defaultEdgeOptions={{ type: "straight", style: { stroke: PRIMARY_ACCENT, strokeWidth: 2 } }}
                onNodeClick={(_, n) => {
                  const gn = graph.nodes.find((x) => x.id === n.id);
                  if (gn) {
                    setSelected(gn);
                    setDrawerOpen(true);
                  }
                }}
              >
                <MiniMap
                  pannable
                  zoomable
                  style={{ backgroundColor: "#dedede" }}
                  nodeColor={(node) =>
                    String((node.data as { minimapFill?: string } | undefined)?.minimapFill ?? "#e0e0e0")
                  }
                  nodeStrokeColor={(node) =>
                    String((node.data as { outlineColor?: string } | undefined)?.outlineColor ?? "#707070")
                  }
                  nodeStrokeWidth={2}
                  maskColor="rgba(120, 120, 120, 0.28)"
                />
                <Controls />
                <Background />
              </ReactFlow>
            ) : (
              <div style={{ padding: 24 }}>
                <Title headingLevel="h4">Choose a playbook to see its route tree</Title>
                <p style={{ marginTop: 8 }}>Run analyze, then load route graph.</p>
              </div>
            )}
            {loadingPhase === "graph" && (
              <div className="art-graph-loading-overlay" role="status" aria-live="polite">
                <Spinner size="lg" aria-label="Loading route graph" />
                <span>Loading route graph…</span>
              </div>
            )}
          </div>
          <Card>
            <CardBody>
              <Title headingLevel="h4" size="md">
                Likely path (simulation)
              </Title>
              <p style={{ marginBottom: 8, fontSize: 12 }}>
                Provide JSON for process environment and extra vars to evaluate simple{" "}
                <code>when</code> expressions.
              </p>
              <FormGroup label="env (JSON object of strings)" fieldId="env-json">
                <TextArea id="env-json" value={envJson} onChange={(_e, v) => setEnvJson(v)} rows={4} />
              </FormGroup>
              <FormGroup label="extra_vars (JSON)" fieldId="extra-json">
                <TextArea id="extra-json" value={extraJson} onChange={(_e, v) => setExtraJson(v)} rows={4} />
              </FormGroup>
              <Button variant="secondary" onClick={runSimulate} isDisabled={loading || !sessionId || !playbook}>
                Evaluate forks
              </Button>
              {forkHints && (
                <ul style={{ marginTop: 12, paddingLeft: 16, fontSize: 12 }}>
                  {forkHints.map((f) => (
                    <li key={f.fork_node_id}>
                      <strong>{f.fork_node_id}</strong>:{" "}
                      {f.result === null ? `unknown (${f.reason || ""})` : String(f.result)}
                    </li>
                  ))}
                </ul>
              )}
              {graph?.warnings?.length ? (
                <Alert variant="warning" isInline title="Warnings" style={{ marginTop: 12 }}>
                  <ul>
                    {graph.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </Alert>
              ) : null}
              {graph?.collections?.length ? (
                <div style={{ marginTop: 12 }}>
                  <Title headingLevel="h5" size="md">
                    Collections
                  </Title>
                  <ul style={{ fontSize: 12, paddingLeft: 16 }}>
                    {graph.collections.map((c) => (
                      <li key={c.fqcn_prefix}>
                        {c.fqcn_prefix} — {c.source}
                        {c.warning ? ` (${c.warning})` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardBody>
          </Card>
        </div>
      </PageSection>

      <Drawer isExpanded={drawerOpen} position="end">
        <DrawerContent
          panelContent={
            <DrawerPanelContent>
              <DrawerHead>
                <span tabIndex={0} id="drawer-title">
                  {selected?.label}
                </span>
                <DrawerActions>
                  <DrawerCloseButton onClick={() => setDrawerOpen(false)} />
                </DrawerActions>
              </DrawerHead>
              <DrawerPanelBody>
                <DrawerContentBody>
                  {selected && (
                    <>
                      <p style={{ fontSize: 12 }}>
                        <small>Kind: {selected.kind}</small>
                      </p>
                      <pre
                        style={{
                          marginTop: 12,
                          fontSize: 11,
                          overflow: "auto",
                          maxHeight: 400,
                          background: "#f5f5f5",
                          padding: 8,
                        }}
                      >
                        {JSON.stringify(selected.data, null, 2)}
                      </pre>
                    </>
                  )}
                </DrawerContentBody>
              </DrawerPanelBody>
            </DrawerPanelContent>
          }
        >
          <DrawerContentBody />
        </DrawerContent>
      </Drawer>
    </Page>
  );
}

export function App() {
  return (
    <ReactFlowProvider>
      <InnerApp />
    </ReactFlowProvider>
  );
}
