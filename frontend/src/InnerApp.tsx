import {
  Alert,
  AlertActionCloseButton,
  AlertGroup,
  AlertVariant,
  Page,
  PageSection,
} from "@patternfly/react-core";
import type { Edge, Node } from "@xyflow/react";
import { useCallback, useMemo, useState } from "react";
import { analyzeRepository, fetchRouteGraph, simulateRouteGraph } from "./api/sessionApi";
import { Masthead } from "./components/Masthead";
import { NodeDetailDrawer } from "./components/NodeDetailDrawer";
import { RepoFormCard } from "./components/RepoFormCard";
import { RouteGraphPanel } from "./components/RouteGraphPanel";
import { SimulationCard } from "./components/SimulationCard";
import { buildFlowElements } from "./graph/flowElements";
import type { BranchChoice, ForkEval, GraphNode, PlaybookInfo, RouteGraph } from "./types/routeGraph";

export function InnerApp() {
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
  const [branchChoices, setBranchChoices] = useState<Record<string, BranchChoice>>({});
  const [envJson, setEnvJson] = useState("{}");
  const [extraJson, setExtraJson] = useState("{}");
  const [forkHints, setForkHints] = useState<ForkEval[] | null>(null);

  const pushAlert = useCallback((title: string, variant: AlertVariant = AlertVariant.danger) => {
    setAlerts((a) => [...a, { title, variant }]);
  }, []);

  const setBranchChoice = useCallback((id: string, k: BranchChoice) => {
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
      const data = await analyzeRepository({
        git_url: gitUrl,
        ref: gitRef || undefined,
        username: username || undefined,
        password: password || undefined,
      });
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
      const g = await fetchRouteGraph(sessionId, playbook);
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
      const data = await simulateRouteGraph(sessionId, playbook, env, extra);
      setForkHints(data.forks);
    } catch (e) {
      pushAlert(String(e));
    } finally {
      setLoadingPhase(null);
    }
  };

  const onNodeClick = useCallback((gn: GraphNode) => {
    setSelected(gn);
    setDrawerOpen(true);
  }, []);

  return (
    <Page sidebar={null} isContentFilled className="art-app-page">
      <PageSection style={{ background: "#151515", color: "#fff" }} stickyOnBreakpoint={{ default: "top" }}>
        <Masthead />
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

        <RepoFormCard
          gitUrl={gitUrl}
          setGitUrl={setGitUrl}
          gitRef={gitRef}
          setGitRef={setGitRef}
          username={username}
          setUsername={setUsername}
          password={password}
          setPassword={setPassword}
          playbooks={playbooks}
          playbook={playbook}
          setPlaybook={setPlaybook}
          loading={loading}
          loadingPhase={loadingPhase}
          sessionId={sessionId}
          onAnalyze={analyze}
          onLoadGraph={loadGraph}
        />
      </PageSection>

      <PageSection isFilled isWidthLimited={false} className="art-app-section-grow">
        <div className="art-main-grid">
          <RouteGraphPanel
            graph={graph}
            nodes={nodes}
            edges={edges}
            loadingPhase={loadingPhase}
            onNodeClick={onNodeClick}
          />
          <SimulationCard
            envJson={envJson}
            setEnvJson={setEnvJson}
            extraJson={extraJson}
            setExtraJson={setExtraJson}
            loading={loading}
            sessionId={sessionId}
            playbook={playbook}
            forkHints={forkHints}
            graph={graph}
            onEvaluateForks={runSimulate}
          />
        </div>
      </PageSection>

      <NodeDetailDrawer isExpanded={drawerOpen} selected={selected} onClose={() => setDrawerOpen(false)} />
    </Page>
  );
}
