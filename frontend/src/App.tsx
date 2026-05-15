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

const COL_GAP = 260;
const ROW_GAP = 90;

function layoutNodes(g: RouteGraph): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  g.nodes.forEach((n, i) => {
    const col = i % 5;
    const row = Math.floor(i / 5);
    pos.set(n.id, { x: col * COL_GAP, y: row * ROW_GAP });
  });
  return pos;
}

function ForkNode({ data }: NodeProps) {
  const active = (data.activeBranch as string) || "on_true";
  const onPick = data.onPick as (k: string) => void;
  return (
    <div className="pf-v5-c-card" style={{ minWidth: 220, padding: 8 }}>
      <Handle type="target" position={Position.Top} />
      <p style={{ marginBottom: 8, fontSize: 12, color: "#4f5255" }}>{String(data.whenExpr || "")}</p>
      <div style={{ display: "flex", gap: 8 }}>
        <Button
          size="sm"
          variant={active === "on_true" ? "primary" : "secondary"}
          onClick={() => onPick("on_true")}
        >
          Run
        </Button>
        <Button
          size="sm"
          variant={active === "on_false" ? "primary" : "secondary"}
          onClick={() => onPick("on_false")}
        >
          Skip
        </Button>
      </div>
      <Handle type="source" position={Position.Bottom} id="on_true" style={{ left: "30%" }} />
      <Handle type="source" position={Position.Bottom} id="on_false" style={{ left: "70%" }} />
    </div>
  );
}

function ArtDefault({ data }: NodeProps) {
  return (
    <div
      style={{
        padding: 10,
        borderRadius: 4,
        border: "1px solid #c6c6c6",
        minWidth: 140,
        background: "#fff",
      }}
    >
      <Handle type="target" position={Position.Top} />
      <small>{String(data.label)}</small>
      <Handle type="source" position={Position.Bottom} />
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
    const base = {
      id: n.id,
      position: pos.get(n.id) || { x: 0, y: 0 },
      data: {
        label: `${n.kind}: ${n.label}`,
        kind: n.kind,
        raw: n.data,
        whenExpr: n.kind === "Fork" ? n.data.when : undefined,
        activeBranch: branchChoices[n.id] || "on_true",
        onPick: (k: string) => setBranchChoice(n.id, k as "on_true" | "on_false"),
      },
    };
    if (n.kind === "Fork") {
      return { ...base, type: "fork" };
    }
    return {
      ...base,
      type: "art",
    };
  });

  const edges: Edge[] = g.edges.map((e) => {
    const isForkOut = e.kind === "on_true" || e.kind === "on_false";
    const forkId = isForkOut ? e.source : null;
    const chosen = forkId ? branchChoices[forkId] || "on_true" : null;
    const inactive = isForkOut && chosen && e.kind !== chosen;
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label || e.kind,
      animated: !inactive,
      style: {
        stroke: inactive ? "#d2d2d2" : "#0066cc",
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
  const [loading, setLoading] = useState(false);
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
    setLoading(true);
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
      setLoading(false);
    }
  };

  const loadGraph = async () => {
    if (!sessionId || !playbook) return;
    setLoading(true);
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
      setLoading(false);
    }
  };

  const runSimulate = async () => {
    if (!sessionId || !playbook) return;
    setLoading(true);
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
      setLoading(false);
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
                onNodeClick={(_, n) => {
                  const gn = graph.nodes.find((x) => x.id === n.id);
                  if (gn) {
                    setSelected(gn);
                    setDrawerOpen(true);
                  }
                }}
              >
                <MiniMap />
                <Controls />
                <Background />
              </ReactFlow>
            ) : (
              <div style={{ padding: 24 }}>
                <Title headingLevel="h4">Choose a playbook to see its route tree</Title>
                <p style={{ marginTop: 8 }}>Run analyze, then load route graph.</p>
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
